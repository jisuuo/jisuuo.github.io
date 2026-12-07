---
title: "작업 큐와 이중 쓰기"
description: "Producer-Consumer, PostgreSQL Queue와 Broker 선택, Dual Write 문제를 살핀다."
pubDate: 2026-12-07
tags: ["ai","queue","dual-write"]
series: 'AI Context Manager'
seriesOrder: 13
topic: 'ai/pipeline'
---

> **상태:** memora의 현재 훅은 동기 처리한다. 아래 큐는 장기 설계 후보이다.

## 핵심 정의

Producer는 수집한 원문으로 작업을 만들고 Consumer는 추출·검증을 수행한다. **Dual Write**는 원문 DB 저장과 외부 큐 발행 중 하나만 성공해 상태가 어긋나는 문제다.

~~~text
수집자 → [원문 INSERT + job INSERT] 한 DB 트랜잭션
                               → 워커 선점 → 추출 결과
외부 Broker 선택 시: outbox → 발행기 → Broker
~~~

## 왜 필요한가

원문만 저장되고 작업이 없으면 처리되지 않는다. 작업만 발행되면 아직 없는 원문을 읽으려 한다. 비동기화는 지연을 분리하지만 복구와 중복 처리 계약이 필요하다.

## memora에 적용해 보기

MVP는 단일 프로세스·수동 입력으로도 충분하다. 워커가 필요해지면 PostgreSQL의 원문·job을 같은 트랜잭션에 기록하는 안부터 검토한다. 처리량·독립 확장·운영 요구가 커지면 Broker+outbox를 비교한다.

## 선택 기준

작은 규모와 단순한 운영에는 DB queue가 유리하다. 대량 이벤트와 여러 소비자에는 Broker가 유리할 수 있지만 운영 비용과 전달 중복이 늘어난다. 어느 쪽도 정확히 한 번 실행을 자동 보장하지 않는다.

## 더 파보기

원문 저장 직후와 작업 등록 직후 각각 장애를 주입해 복구 시 누락·중복을 확인해 보자.
