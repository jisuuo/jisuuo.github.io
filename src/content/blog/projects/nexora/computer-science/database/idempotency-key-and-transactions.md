---
title: '멱등 키와 트랜잭션 — PostgreSQL과 MySQL은 왜 다르게 실패했을까?'
description: 'Nexora의 멱등 키 동시 요청 실험에서 PostgreSQL과 MySQL이 서로 다른 이유로 실패한 과정과 트랜잭션 경계 분리 방법을 정리했다.'
pubDate: 2026-12-05
tags: ['nexora', 'database', 'postgresql', 'mysql', 'transaction', 'idempotency']
topic: 'projects/nexora/computer-science/database'
---

# 멱등 키와 트랜잭션 — PostgreSQL과 MySQL은 왜 다르게 실패했을까?

Nexora의 유지보수 요청 등록 기능을 구현하면서 중복 저장을 방지하기 위해 멱등 키(Idempotency Key)를 도입했다.

하지만 동시 요청을 처리하는 과정에서 PostgreSQL과 MySQL 모두 HTTP 500을 반환했다. 결과는 같았지만 실패 원인은 서로 달랐다.

## 1. 멱등 키를 도입한 이유

멱등성(Idempotency)이란 동일한 요청을 여러 번 실행하더라도 시스템에 미치는 최종 효과가 한 번 실행한 것과 같은 성질을 의미한다.

사용자가 유지보수 요청의 저장 버튼을 두 번 누르면 서버에는 두 개의 POST 요청이 전달된다.

```text
POST → 유지보수 요청 #100 생성
POST → 유지보수 요청 #101 생성
```

프론트엔드에서 버튼을 비활성화하더라도 네트워크 장애로 응답이 유실되어 요청을 재전송하는 상황까지 방지할 수는 없다.

따라서 Nexora에서는 등록 폼을 열 때 멱등 키를 생성하고, 동일한 등록 작업에 대한 재요청은 같은 키를 사용하도록 설계했다.

```text
첫 번째 요청 (KEY-001)
→ 신규 요청 저장
→ 201 Created

두 번째 요청 (KEY-001)
→ 기존 요청 반환
→ 200 OK
```

## 2. UNIQUE 제약 조건이 필요한 이유

서버에서 멱등 키의 존재 여부를 확인한 뒤 저장하더라도 동시성 문제가 발생할 수 있다.

```text
트랜잭션 A             트랜잭션 B

SELECT → 0건          SELECT → 0건

INSERT                INSERT
```

두 트랜잭션 모두 데이터가 존재하지 않는다고 판단하기 때문이다.

이처럼 확인과 실행 사이에 다른 작업이 개입하는 문제를 Check-Then-Act Race Condition이라고 한다.

이를 방지하기 위해 DB에 UNIQUE 제약 조건을 설정했다.

```sql
UNIQUE (idempotency_key)
```

| 구분 | 역할 |
|---|---|
| 멱등 키 | 동일한 논리적 요청 식별 |
| UNIQUE | 동시 요청의 중복 저장 방지 |

중복 저장은 방지할 수 있게 되었지만, 중복 오류가 발생했을 때 기존 데이터를 어떻게 반환할 것인지에 대한 문제가 남았다.

## 3. PostgreSQL — 트랜잭션 상태의 문제

처음에는 INSERT에서 중복 오류가 발생하면 예외를 처리하고 기존 데이터를 다시 조회하는 방식으로 접근했다.

하지만 PostgreSQL에서는 UNIQUE 위반이 발생하면 트랜잭션 자체가 실패 상태(Aborted)가 된다.

```text
트랜잭션 시작
      ↓
INSERT → UNIQUE 위반
      ↓
트랜잭션 Aborted
      ↓
SELECT → 실행 불가
```

Java에서 try-catch로 예외를 처리하더라도 DB의 트랜잭션 상태는 복구되지 않는다.

격리 수준을 READ COMMITTED로 변경해도 마찬가지다.

트랜잭션 격리 수준은 어떤 버전의 데이터를 읽을지 결정하지만, 이미 실패한 트랜잭션에서는 SELECT 자체를 실행할 수 없기 때문이다.

## 4. MySQL — 데이터 가시성의 문제

MySQL InnoDB에서는 UNIQUE 위반이 발생해도 해당 SQL 문만 롤백되고 트랜잭션은 유지될 수 있다.

하지만 REPEATABLE READ에서는 또 다른 문제가 발생했다.

```text
트랜잭션 A             트랜잭션 B

SELECT → 0건          SELECT → 0건
                      Read View 생성

INSERT KEY-001
COMMIT

                      INSERT KEY-001
                      → UNIQUE 위반

                      SELECT KEY-001
                      → 0건
```

INSERT에서는 데이터가 존재한다고 판단했지만, SELECT에서는 데이터가 조회되지 않았다.

일반 SELECT와 UNIQUE 검사의 판단 기준이 다르기 때문이다.

- 일반 SELECT는 읽기 일관성을 보장하기 위해 기존 Read View를 사용한다.
- UNIQUE 검사는 데이터 무결성을 보장하기 위해 현재 인덱스의 충돌 상태를 확인한다.

중복 오류가 발생하더라도 기존 Read View는 갱신되지 않는다. 따라서 다른 트랜잭션의 커밋 이전에 스냅샷이 생성되었다면 재조회 결과는 여전히 0건이다.

## 5. 동일한 결과, 서로 다른 원인

ADR-0012에서 진행한 실험 결과는 다음과 같다.

| 구분 | PostgreSQL | MySQL |
|---|---|---|
| INSERT | UNIQUE 위반 | UNIQUE 위반 |
| 트랜잭션 상태 | Aborted | 유지 가능 |
| 재조회 결과 | SQL 오류 | 0건 |
| 실패 원인 | 트랜잭션 상태 | 데이터 가시성 |
| API 응답 | 500 | 500 |

PostgreSQL은 SELECT를 실행하지 못했고, MySQL은 SELECT를 실행했지만 데이터를 찾지 못했다.

이를 통해 트랜잭션 상태와 격리 수준의 책임을 구분할 수 있었다.

| 개념 | 역할 |
|---|---|
| 트랜잭션 상태 | SQL을 실행할 수 있는가 |
| 트랜잭션 격리 수준 | 어떤 버전의 데이터를 읽는가 |

## 6. 해결 방법 — 트랜잭션 경계 분리

두 데이터베이스에 공통으로 적용할 수 있는 해결 방법은 실패한 트랜잭션을 종료하고 새로운 트랜잭션에서 기존 데이터를 조회하는 것이다.

```text
기존 방식

┌── Transaction ──────────┐
│ SELECT                  │
│ INSERT → UNIQUE 위반    │
│ SELECT → 실패           │
└─────────────────────────┘

개선 방식

┌── Transaction 1 ────────┐
│ SELECT                  │
│ INSERT → UNIQUE 위반    │
│ ROLLBACK                │
└─────────────────────────┘
            ↓
┌── Transaction 2 ────────┐
│ SELECT → 기존 요청 반환 │
└─────────────────────────┘
            ↓
         200 OK
```

PostgreSQL에서는 실패 상태의 트랜잭션이 종료되고, MySQL에서는 새로운 Read View가 생성된다.

단순히 예외를 처리하는 것이 아니라 예외가 발생한 트랜잭션의 경계를 분리하는 것이 핵심이다.

## 7. 테스트

멱등성을 검증하기 위해서는 API 응답뿐만 아니라 실제 DB에 저장된 데이터도 확인해야 한다.

| 테스트 | 기대 결과 |
|---|---|
| 최초 등록 | 201 Created |
| 동일 키 재요청 | 200 OK |
| 동일 키 동시 요청 | 데이터 1건 생성 |
| 중복 요청 응답 | 동일한 요청 ID 반환 |
| 서로 다른 키로 요청 | 각각 독립적으로 저장 |

## 8. 설계 관점 — 예외 처리와 상태 복구

이번 실험을 통해 예외 처리(Exception Handling)와 상태 복구(State Recovery)는 별개의 책임이라는 점을 이해할 수 있었다.

```text
Application (Java)          Database (PostgreSQL)

INSERT 요청 ──────────────→ UNIQUE 위반
                            트랜잭션 Aborted

예외 발생 ←──────────────── 오류 반환

try-catch
실행 흐름 제어 가능          Aborted 상태 유지
```

Java에서 예외를 처리하는 것은 애플리케이션의 실행 흐름을 제어하는 것이지, 데이터베이스의 트랜잭션 상태를 복구하는 것이 아니다.

각 계층은 자신이 관리하는 상태와 책임을 가지고 있다. 따라서 상위 계층에서 예외를 처리했다고 해서 하위 계층까지 정상 상태로 복구되었다고 가정해서는 안 된다.

앞으로 오류 처리 로직을 설계할 때는 다음 사항을 함께 고려하려고 한다.

- 오류 발생 이후 각 계층의 상태는 어떻게 변화하는가?
- 실패한 자원을 계속 사용할 수 있는가?
- 상태 복구의 책임은 어디에 있는가?
- 재시도하기 전에 어떤 복구 작업이 필요한가?

이러한 관점은 데이터베이스뿐만 아니라 네트워크 연결, 파일 처리, 외부 API 연동에도 적용할 수 있다.

**오류 처리를 설계할 때는 예외의 흐름뿐만 아니라 실패 이후의 상태 전이와 복구 경계까지 설계해야 한다.**

## 참고 자료

- [RFC 9110 — Idempotent Methods](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2)
- [PostgreSQL — Transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html)
- [MySQL — Consistent Nonlocking Reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html)
- [MySQL — InnoDB Error Handling](https://dev.mysql.com/doc/refman/8.4/en/innodb-error-handling.html)
