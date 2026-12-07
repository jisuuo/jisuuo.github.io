---
title: "작업 선점과 임대"
description: "SKIP LOCKED, 짧은 트랜잭션, Lease·Heartbeat·Fencing·멱등성을 연결한다."
pubDate: 2026-12-07
tags: ["ai","lease","idempotency"]
series: 'AI Context Manager'
seriesOrder: 14
topic: 'ai/pipeline'
---

> **상태:** 아래 다중 워커 제어는 memora에 아직 없는 설계 예시다.

## 핵심 정의

SKIP LOCKED는 다른 워커가 잠근 job을 건너뛰며 선점할 때 쓴다. Lease는 일정 시간의 작업 소유권, Heartbeat는 연장 신호, Fencing Token은 오래된 소유자의 늦은 결과를 막는 증가 번호다. 멱등성은 같은 job을 다시 실행해도 결과가 중복되지 않는 성질이다.

~~~text
짧은 트랜잭션: job 선점 + lease/token 갱신 → COMMIT
긴 처리: LLM 호출·검증 (DB 잠금 없음)
결과 저장: token·상태 재확인 → 반영 또는 폐기
~~~

## 왜 필요한가

워커가 죽으면 job을 다시 가져와야 한다. 하지만 오래된 워커가 뒤늦게 끝나면 새 워커 결과를 덮어쓸 수 있다. 처리하는 동안 행 잠금을 오래 잡는 것도 병목이다.

## memora에 적용해 보기

source ID·버전·처리 버전으로 안정적인 작업 키를 만들고, 결과 반영 시 현재 fencing token과 일치하는지 검사한다. 현재 content_hash upsert는 이 작업 단위 멱등성을 보장하지 않는다.

## 선택 기준

단일 워커 MVP에는 lease가 불필요할 수 있다. 다중 워커를 운영한다면 lease만으로 충분하다고 보지 말고 token 확인과 결과의 고유 제약을 함께 둔다.

## 더 파보기

워커 A의 lease를 만료시켜 B가 재선점한 뒤 A가 늦게 완료하게 하고, A의 결과가 반영되지 않는지 확인해 보자.
