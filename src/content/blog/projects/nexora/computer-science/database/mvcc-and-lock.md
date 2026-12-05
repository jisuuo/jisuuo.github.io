---
title: 'PostgreSQL의 MVCC와 Lock'
description: 'PostgreSQL의 MVCC와 Lock'
pubDate: 2026-12-05
tags: ['nexora', 'database', 'postgresql', 'mvcc', 'lock']
topic: 'projects/nexora/computer-science/database'
---

# PostgreSQL의 MVCC와 Lock

## 1. 상태를 변경하는 동안 다른 사용자는 조회할 수 있을까?

Nexora에서 사용자 A가 유지보수 상태를 변경하는 동안 사용자 B가 동일한 유지보수 요청을 조회한다고 가정해 보았다.
```css
사용자 A                 사용자 B
상태 변경 요청             조회 요청
    │                       │
    ▼                       ▼
트랜잭션 A               트랜잭션 B

UPDATE
대기 중 → 진행 중

                         SELECT

아직 COMMIT하지 않음
```

사용자 A의 상태 변경이 완료될 때까지 사용자 B의 조회 요청도 대기해야 할까?



PostgreSQL은 MVCC를 활용하여 데이터를 변경하는 동안에도 다른 트랜잭션이 일반 SELECT를 수행할 수 있도록 한다.

## 2. MVCC와 데이터 버전

MVCC(Multi-Version Concurrency Control)는 여러 데이터 버전을 활용하는 동시성 제어 방식이다.



PostgreSQL에서 유지보수 상태를 변경하면 기존 행 버전을 직접 덮어쓰는 대신 새로운 행 버전을 생성한다.
```less
UPDATE 이전

유지보수 요청
└── 행 버전 A: 대기 중


UPDATE 이후

유지보수 요청
├── 행 버전 A: 대기 중
└── 행 버전 B: 진행 중
```

사용자 A의 변경이 아직 커밋되지 않았다면 사용자 B의 일반 SELECT는 자신에게 보이는 기존 행 버전인 대기 중 상태를 반환할 수 있다.



스냅샷은 DB 전체를 복사해 놓은 것이 아니라 어떤 트랜잭션의 변경 내용을 볼 수 있는지 판단하는 기준이다.

## 3. PostgreSQL은 행 버전을 어떻게 관리할까?

PostgreSQL은 각 행 버전에 트랜잭션 관련 정보를 관리한다.



대표적으로 xmin과 xmax라는 시스템 컬럼이 있다.

| 시스템 컬럼 | 역할                          |
| ------ | --------------------------- |
| xmin   | 해당 행 버전을 생성한 트랜잭션 ID        |
| xmax   | 해당 행 버전의 삭제 또는 잠금 등에 관련된 정보 |

Nexora에서 트랜잭션 100이 유지보수 요청을 생성하고, 트랜잭션 101이 해당 요청의 상태를 변경했다고 가정해 보자.
```yaml
기존 행 버전
├── status: WAITING
├── xmin: 100
└── xmax: 101

새로운 행 버전
├── status: IN_PROGRESS
├── xmin: 101
└── xmax: 0
```

PostgreSQL은 이러한 정보와 각 트랜잭션의 상태, 스냅샷 등을 고려하여 어떤 행 버전이 조회 가능한지 판단한다.



더 이상 어떤 트랜잭션에도 필요하지 않은 이전 행 버전은 VACUUM을 통해 정리될 수 있다.



장시간 유지되는 트랜잭션은 이전 행 버전의 정리를 지연시킬 수 있다.

## 4. MVCC가 있는데 Lock은 왜 필요할까?

사용자 A가 유지보수 상태를 변경하는 동안 사용자 B도 동일한 요청의 상태를 변경하려고 한다고 가정해 보자.
```sql
사용자 A                 사용자 B

진행 중으로 변경           취소 요청
    │                       │
    ▼                       ▼

UPDATE
행 잠금 확보

                         UPDATE
                         잠금 대기

COMMIT
잠금 해제
                         처리 재개
```

MVCC를 통해 다른 트랜잭션이 변경 중인 데이터도 조회할 수 있지만, 동일한 행에 대한 충돌하는 쓰기 작업은 동시에 수행할 수 없다.



PostgreSQL은 UPDATE를 수행할 때 내부적으로 행 잠금을 사용한다.



다른 트랜잭션이 동일한 행을 변경하려고 하면 기존 잠금이 해제될 때까지 기다릴 수 있다.



이후 변경을 계속할 수 있는지는 트랜잭션 격리 수준과 UPDATE 조건에 따라 달라진다.

## 5. 읽을 수 있는 데이터와 변경할 수 있는 데이터

REPEATABLE READ를 사용하는 상태 변경 트랜잭션을 가정해 보자.
```css
트랜잭션 A              트랜잭션 B

현재 상태 조회
대기 중

                       상태 변경
                       대기 중 → 진행 중
                       COMMIT

현재 상태 재조회
대기 중

UPDATE → 취소 시도
```

트랜잭션 A는 기존 스냅샷을 유지하기 때문에 계속 대기 중이라는 데이터를 조회한다.



하지만 PostgreSQL이 진행 중이라는 새로운 행 버전의 존재를 모르는 것은 아니다.



SELECT에서는 스냅샷을 기준으로 조회 가능한 행을 반환하고, UPDATE에서는 실제로 해당 행을 변경할 수 있는지 추가로 확인한다.



REPEATABLE READ에서는 스냅샷 생성 이후 다른 트랜잭션이 해당 행을 변경하고 커밋했다면 변경을 거부한다.
```sql
SELECT
└── 스냅샷을 기준으로 조회 가능한 행 판단

UPDATE
├── 변경 대상 행 확인
├── 쓰기 충돌 확인
└── 격리 수준에 따른 처리
```

기존 스냅샷의 데이터를 읽을 수 있다는 것과 해당 데이터를 기준으로 수정할 수 있다는 것은 다른 문제다.

## 6. 비관적 락을 사용하면 일반 SELECT도 제한될까?

Nexora의 유지보수 요청을 SELECT FOR UPDATE로 조회한다고 가정해 보자.
```sql
SELECT *
FROM maintenance_history
WHERE id = 10
FOR UPDATE;
```

변경을 제한하는 행 잠금을 확보하지만 다른 사용자의 일반 조회까지 제한하는 것은 아니다.

| 다른 사용자의 요청        | DB 동작           |
| ----------------- | --------------- |
| 유지보수 요청 조회        | 일반 SELECT 가능    |
| 상태 변경             | 충돌하는 잠금 해제까지 대기 |
| 동일한 행 삭제          | 충돌하는 잠금 해제까지 대기 |
| SELECT FOR UPDATE | 충돌하는 잠금 해제까지 대기 |

MVCC는 데이터 버전과 가시성을 관리하고, Lock은 충돌하는 접근과 변경을 제어한다.

## 7. PostgreSQL의 행 버전과 Nexora의 version

Nexora에서 낙관적 락을 구현하기 위해 사용하는 version과 PostgreSQL 내부의 MVCC 행 버전은 목적이 다르다.

| 구분    | PostgreSQL MVCC | Nexora version    |
| ----- | --------------- | ----------------- |
| 관리 주체 | DB 엔진           | 애플리케이션            |
| 목적    | 데이터 가시성과 동시성 제어 | 조회 이후 변경 여부 검증    |
| 기준    | DB 트랜잭션의 스냅샷    | 브라우저가 전달한 version |

PostgreSQL은 DB 트랜잭션을 기준으로 데이터 버전을 관리한다.



Nexora에서는 조회 트랜잭션이 종료된 이후에도 브라우저가 조회 당시의 데이터를 유지하기 때문에 애플리케이션에서 별도의 version을 관리한다.

## 참고 자료

- [PostgreSQL — Introduction to MVCC](https://www.postgresql.org/docs/current/mvcc-intro.html)
- [PostgreSQL — Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL — System Columns](https://www.postgresql.org/docs/current/ddl-system-columns.html)
