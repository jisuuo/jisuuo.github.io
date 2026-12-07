---
title: "작업 큐와 이중 쓰기"
description: "Producer-Consumer, PostgreSQL Queue와 Broker 선택, Dual Write 문제를 살핀다."
pubDate: 2026-12-07
tags: ["ai","queue","dual-write"]
series: 'AI Context Manager'
seriesOrder: 14
topic: 'ai/pipeline'
---

## 핵심 정의

Producer는 수집한 원문으로 작업을 만들고 Consumer는 추출·검증을 수행한다. **Dual Write**는 원문 DB 저장과 외부 큐 발행 중 하나만 성공해 상태가 어긋나는 문제다.

~~~text
수집자 → [원문 INSERT + job INSERT] 한 DB 트랜잭션
                               → 워커 선점 → 추출 결과
외부 Broker 선택 시: outbox → 발행기 → Broker
~~~

## 왜 필요한가

원문만 저장되고 작업이 없으면 처리되지 않는다. 작업만 발행되면 아직 없는 원문을 읽으려 한다. 비동기화는 지연을 분리하지만 복구와 중복 처리 계약이 필요하다.

## 적용 예시

원문을 DB에 저장했지만 추출 작업 발행 전에 프로세스가 죽는 경우가 있다. 원문과 job을 한 DB 트랜잭션에 넣거나, 외부 Broker가 필요하면 outbox를 두는 안을 비교한다. 이는 비동기 처리 설계 예시다.

## 선택 기준

작은 규모와 단순한 운영에는 DB queue가 유리하다. 대량 이벤트와 여러 소비자에는 Broker가 유리할 수 있지만 운영 비용과 전달 중복이 늘어난다. 어느 쪽도 정확히 한 번 실행을 자동 보장하지 않는다.

## 더 파보기

원문 저장 직후와 작업 등록 직후 각각 장애를 주입해 복구 시 누락·중복을 확인해 보자.
