---
title: "재시도와 부하 제어"
description: "Backoff, DLQ, Circuit Breaker, Backpressure, Priority와 Aging을 정리한다."
pubDate: 2026-12-07
tags: ["ai","retry","backpressure"]
series: 'AI Context Manager'
seriesOrder: 15
topic: 'ai/pipeline'
---

> **상태:** 아래 장애 복구·스케줄링은 memora 장기 설계 예시다.

## 핵심 정의

Retry는 다시 시도하는 것, 지수 Backoff는 재시도 간격을 늘리는 것, DLQ는 반복 실패를 격리하는 곳이다. Circuit Breaker는 장애 난 외부 의존성 호출을 잠시 멈춘다. Backpressure는 입력 속도를 처리 용량에 맞춘다.

~~~text
실패 → 재시도 가능한가? ─아니오→ DLQ/검토
          │ 예
          ↓
   backoff+jitter → 재시도 → 최대 횟수 초과 → DLQ
큐 길이 증가 → 수집·워커 동시성 제한
~~~

## 왜 필요한가

모델 API가 느려졌을 때 모든 작업이 즉시 재시도하면 장애가 커진다. 우선순위만 쓰면 오래된 낮은 우선순위 작업은 영원히 처리되지 않을 수 있다.

## memora에 적용해 보기

시간 제한·일시적 네트워크 오류는 재시도하되, 스키마 불일치나 권한 거절은 원인을 분류해 보류한다. 사람 요청을 높은 우선순위로 두더라도 대기 시간이 길수록 우선순위를 올리는 Aging을 검토한다.

## 선택 기준

Backoff는 일시 장애에, Circuit Breaker는 공통 외부 장애에, DLQ는 자동 복구 불가 건에 쓴다. 큐 길이·대기 시간·오류율을 보고 수집 속도와 모델 동시성을 조절한다.

## 더 파보기

외부 모델이 5분간 실패한다는 가정으로 재시도 횟수·최대 대기·DLQ 수와 낮은 우선순위 작업의 대기 시간을 계산해 보자.
