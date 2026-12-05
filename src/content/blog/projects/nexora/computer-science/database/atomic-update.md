---
title: '검증과 UPDATE를 하나의 연산으로 처리하는 이유'
description: '검증과 UPDATE를 하나의 연산으로 처리하는 이유'
pubDate: 2026-12-05
tags: ['nexora', 'database', 'postgresql', 'update']
topic: 'projects/nexora/computer-science/database'
---

# 검증과 UPDATE를 하나의 연산으로 처리하는 이유

## 1. WAS에서 version을 비교하면 충분할까?

Nexora에서 상태 변경 요청이 발생하면 브라우저는 조회 당시의 version을 WAS에 전달한다.

WAS에서 현재 DB의 version을 조회한 후 요청 version과 비교하는 방법을 생각해 보았다.

```sql
SELECT version
FROM maintenance_history
WHERE id = :id;
```

```java
if (currentVersion == requestVersion) {
    updateStatus(id, status);
}
```

version이 일치하는 경우에만 상태를 변경하므로 문제가 없어 보인다.

하지만 두 사용자의 요청이 동시에 처리된다면 SELECT와 UPDATE 사이에 다른 트랜잭션이 데이터를 변경할 수 있다.

```text
사용자 A                  사용자 B
진행 중으로 변경 요청       취소 요청

SELECT (v3)
                          SELECT (v3)

version 검증 통과
                          version 검증 통과

상태 UPDATE
COMMIT (v4)

                          상태 UPDATE
                          COMMIT (v5)
```

READ COMMITTED에서 일반 SELECT와 조건 없는 UPDATE를 사용한다면 두 요청 모두 검증을 통과할 수 있다.

조회 시점에 조건을 만족했다고 해서 실제 변경 시점에도 조건을 만족한다는 보장은 없다.

## 2. 조건부 UPDATE

Nexora에서는 version을 검증하는 조건을 UPDATE에 포함했다.

```sql
UPDATE maintenance_history
SET status = :status,
    version = version + 1
WHERE id = :id
  AND version = :version;
```

```text
조건부 UPDATE
├── 현재 version과 요청 version 비교
└── 조건 충족 시 상태 변경 및 version 증가
```

검증과 변경을 DB에서 하나의 조건부 UPDATE로 처리한다.

조건을 확인한 이후 다른 트랜잭션이 개입하여 검증 결과를 무효화하는 문제를 방지할 수 있다.

## 3. 두 사용자가 동시에 상태 변경을 요청한다면?

PostgreSQL의 READ COMMITTED를 기준으로 사용자 A와 B가 모두 version 3을 전달했다고 가정해 보자.

```text
사용자 A                  사용자 B
진행 중으로 변경           취소 요청
    │                        │
    ▼                        ▼
트랜잭션 A                트랜잭션 B

UPDATE
WHERE version = 3
행 잠금 확보

                           UPDATE
                           WHERE version = 3
                           잠금 대기

상태: 진행 중
version 3 → 4
COMMIT
잠금 해제

                           변경된 행 확인
                           WHERE 조건 재평가

                           version 불일치
                           변경 0행
```

첫 번째 트랜잭션이 해당 행을 변경하는 동안 두 번째 트랜잭션은 잠금 해제를 기다린다.

첫 번째 트랜잭션이 COMMIT하면 두 번째 트랜잭션은 변경된 행을 기준으로 WHERE 조건을 다시 평가한다.

이 과정은 WAS에서 SELECT를 다시 요청하는 것이 아니라 PostgreSQL 내부에서 이루어진다.

별도의 version 컬럼 자체에 잠금 기능이 있는 것이 아니라 DB가 제공하는 원자적인 조건부 UPDATE를 활용한 것이다.

## 4. 원자적 연산과 트랜잭션의 원자성

Nexora에서는 상태를 변경하는 작업뿐만 아니라 상태 변경 이력도 함께 저장해야 한다.

사용자 B의 상태 변경 요청을 기준으로 보면 다음과 같다.

```text
BEGIN
  │
  ├── 상태 변경 이력 INSERT
  │
  ├── 조건부 UPDATE
  │     └── 변경 0행
  │
  ├── WAS에서 버전 충돌 감지
  │
  └── ROLLBACK
```

조건부 UPDATE의 결과가 0행이라고 해서 DB가 전체 트랜잭션을 자동으로 롤백하는 것은 아니다.

SQL은 정상적으로 실행되었지만 조건에 해당하는 데이터가 없었던 것이기 때문이다.

따라서 WAS에서 충돌을 판단하고 트랜잭션을 롤백하도록 처리해야 한다.

앞서 INSERT한 상태 변경 이력도 함께 취소되어야 실제 상태와 이력이 일치한다.

| 구분 | 보호하려는 대상 |
|---|---|
| 원자적인 조건부 UPDATE | version 검증과 상태 변경 |
| 트랜잭션의 원자성 | 상태 변경 이력과 현재 상태의 일관성 |

두 개념은 서로 대체하는 것이 아니라 각각 다른 범위의 정합성을 보호한다.

## 참고 자료

- [PostgreSQL — Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL — UPDATE](https://www.postgresql.org/docs/current/sql-update.html)
