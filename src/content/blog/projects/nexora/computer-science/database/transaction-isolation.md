---
title: '트랜잭션 격리 수준에 따라 UPDATE 동작도 달라질까?'
description: '트랜잭션 격리 수준에 따라 UPDATE 동작도 달라질까?'
pubDate: 2026-12-05
tags: ['nexora', 'database', 'postgresql', 'transaction']
topic: 'projects/nexora/computer-science/database'
---

# 트랜잭션 격리 수준에 따라 UPDATE 동작도 달라질까?

## 1. 트랜잭션 격리 수준

기존에는 READ COMMITTED와 REPEATABLE READ의 차이를 SELECT 시점에 어떤 데이터를 읽을 수 있는지에 대한 차이로 이해하고 있었다.

Nexora에서 낙관적 락을 적용하면서 격리 수준에 따라 UPDATE의 동시 변경 처리 방식도 달라진다는 점을 알게 되었다.

Nexora의 유지보수 상태 변경 기능을 예시로 PostgreSQL의 동작을 비교해 보았다.

## 2. READ COMMITTED

PostgreSQL의 기본 격리 수준은 READ COMMITTED다.

일반 SELECT를 실행할 때마다 해당 SQL 문 시작 시점의 스냅샷을 사용한다.

사용자 A의 트랜잭션에서 현재 상태를 두 번 조회하는 상황을 가정해 보자.

| 트랜잭션 A | 트랜잭션 B |
|---|---|
| BEGIN | |
| SELECT → 대기 중 | |
| | UPDATE → 진행 중 |
| | COMMIT |
| SELECT → 진행 중 | |
| COMMIT | |

같은 트랜잭션에서 데이터를 조회하더라도 다른 트랜잭션에서 중간에 변경하고 커밋했다면 조회 결과가 달라진다.

## 3. REPEATABLE READ

REPEATABLE READ에서는 첫 번째 실질적인 SQL 문에서 생성된 스냅샷을 트랜잭션이 종료될 때까지 유지한다.

동일한 상태 변경 시나리오에서 격리 수준만 변경해 보았다.

| 트랜잭션 A | 트랜잭션 B |
|---|---|
| BEGIN | |
| SELECT → 대기 중 | |
| | UPDATE → 진행 중 |
| | COMMIT |
| SELECT → 대기 중 | |
| COMMIT | |

트랜잭션 B가 상태를 변경하고 COMMIT했더라도 트랜잭션 A는 기존 스냅샷을 기준으로 대기 중 상태를 조회한다.

이는 다른 트랜잭션의 변경을 잠금으로 막는 것이 아니라 MVCC를 통해 이전 행 버전을 읽는 것이다.

단, 자신의 트랜잭션에서 직접 수행한 변경 내용은 조회할 수 있다.

## 4. 기존 스냅샷을 계속 읽는데 변경 사실을 어떻게 알 수 있을까?

REPEATABLE READ에서 기존 스냅샷을 유지한다는 것은 PostgreSQL이 새로운 데이터의 존재를 모른다는 의미가 아니다.

```text
PostgreSQL 내부

기존 행 버전             새로운 행 버전
상태: 대기 중            상태: 진행 중
    ↑                        ↑
A가 조회 가능한 행        B가 변경한 행
```

PostgreSQL은 두 행 버전과 관련된 트랜잭션 정보를 관리하고 있다.

일반 SELECT에서는 스냅샷을 기준으로 조회 가능한 데이터를 반환한다.

하지만 UPDATE를 수행할 때는 실제로 해당 행을 변경할 수 있는지도 확인한다.

따라서 REPEATABLE READ에서는 기존 스냅샷의 데이터를 계속 조회할 수 있더라도 스냅샷 생성 이후 다른 트랜잭션이 변경하고 커밋한 행을 수정하려고 하면 오류가 발생한다.

## 5. 낙관적 락 없이 상태를 변경한다면?

Nexora의 상태 변경 SQL에서 version 조건을 제거했다고 가정해 보자.

```sql
UPDATE maintenance_history
SET status = 'CANCELLED'
WHERE id = 10;
```

### READ COMMITTED

두 사용자가 각각 동일한 유지보수 요청의 상태를 변경한다.

```text
트랜잭션 A              트랜잭션 B

SELECT → 대기 중       SELECT → 대기 중

UPDATE → 진행 중
COMMIT

                       UPDATE → 취소
                       COMMIT

최종 상태: 취소
```

별도의 버전 검증이나 상태 전이 조건이 없다면 트랜잭션 B는 변경된 행을 기준으로 UPDATE를 수행할 수 있다.

트랜잭션 A에서 변경한 상태가 B에 의해 덮어쓰일 수 있다.

### REPEATABLE READ

동일한 상황에서 REPEATABLE READ를 사용한다면 결과가 달라진다.

```text
트랜잭션 A              트랜잭션 B

SELECT → 대기 중       SELECT → 대기 중

UPDATE → 진행 중
COMMIT

                       SELECT → 대기 중
                       SELECT → 대기 중

                       UPDATE → 취소 시도
                       오류 발생

최종 상태: 진행 중
```

트랜잭션 B는 기존 스냅샷을 기준으로 대기 중 상태를 계속 조회할 수 있다.

하지만 UPDATE를 시도하면 PostgreSQL은 기존 스냅샷 생성 이후 해당 행이 다른 트랜잭션에 의해 변경되고 커밋되었다는 사실을 감지한다.

```text
ERROR: could not serialize access
due to concurrent update

SQLSTATE: 40001
```

별도의 version 조건을 사용하지 않았음에도 DB 자체에서 쓰기 충돌을 감지한 것이다.

이 경우 트랜잭션을 롤백하고, 필요한 경우 새로운 트랜잭션에서 다시 실행해야 한다.

## 6. 낙관적 락을 함께 적용한다면?

Nexora에서 사용하는 조건부 UPDATE를 적용해 보자.

```sql
UPDATE maintenance_history
SET status = :status,
    version = version + 1
WHERE id = :id
  AND version = 3;
```

두 트랜잭션이 모두 version 3인 유지보수 요청을 조회한 상태에서 트랜잭션 A가 먼저 상태를 변경하고 커밋한다.

```text
대기 중 (v3)
    ↓
진행 중 (v4)
```

이후 트랜잭션 B가 version 3으로 UPDATE를 시도한다.

| 격리 수준 | 처리 결과 |
|---|---|
| READ COMMITTED | 변경된 행을 기준으로 WHERE 조건 재평가 → 변경 0행 |
| REPEATABLE READ | 기존 스냅샷 이후 대상 행 변경 감지 → 직렬화 실패 오류 |

READ COMMITTED에서는 현재 행의 version이 4이므로 version 3이라는 조건을 만족하지 않는다.

REPEATABLE READ에서는 기존 스냅샷 이후 변경된 행을 수정하려고 했으므로 DB 자체의 동시성 제어에 의해 거부된다.

단, REPEATABLE READ에서도 저장 트랜잭션의 스냅샷에 이미 version 4가 보이는 상황이라면 version 3 조건에 해당하는 행이 없으므로 변경 0행을 반환할 수 있다.

## 7. 그렇다면 REPEATABLE READ를 사용하면 낙관적 락이 필요 없을까?

Nexora에서는 조회와 저장이 서로 다른 트랜잭션으로 이루어진다.

```text
13:00
사용자 A의 조회 요청
├── 조회 트랜잭션 시작
├── 대기 중 (v3) 조회
└── 조회 트랜잭션 종료

13:10
사용자 B의 상태 변경 요청
└── 진행 중 (v4)으로 변경

13:30
사용자 A의 저장 요청
├── 브라우저는 여전히 v3 유지
└── 새로운 저장 트랜잭션 시작
```

저장 트랜잭션의 스냅샷은 이미 version 4로 변경된 데이터를 기준으로 생성된다.

DB 입장에서는 해당 변경이 현재 트랜잭션의 스냅샷 생성 이전에 발생했기 때문에 쓰기 충돌로 판단할 이유가 없다.

별도의 검증이 없다면 오래된 브라우저 데이터에 기반한 상태 변경도 수행될 수 있다.

따라서 브라우저가 조회 당시의 version을 전달하고 실제 저장 시점에 검증하는 과정이 필요하다.

## 8. 격리 수준별 동작 비교

| 구분 | READ COMMITTED | REPEATABLE READ |
|---|---|---|
| 스냅샷 | SQL 문 단위 | 트랜잭션 단위 |
| 반복 SELECT | 새로운 커밋 데이터 조회 | 기존 스냅샷 조회 |
| 쓰기 잠금 | 사용 | 사용 |
| 변경된 대상 행에 대한 UPDATE | 최신 행 기준으로 조건 재평가 | 스냅샷 이후 변경된 행의 수정 거부 |
| 서로 다른 조회·저장 트랜잭션 사이의 변경 감지 | 별도 검증 필요 | 별도 검증 필요 |

격리 수준은 데이터를 읽는 방식뿐만 아니라 동시 변경을 처리하는 방식에도 영향을 준다.

위 동작은 PostgreSQL을 기준으로 하며 MySQL InnoDB 등 다른 DBMS의 동작과는 차이가 있을 수 있다.

## 참고 자료

- [PostgreSQL — Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
