---
title: "Atomic Memory와 기억 통합"
description: "주장을 작게 나누고 중복·신뢰도를 다루는 기준을 정리한다."
pubDate: 2026-12-07
tags: ["ai","atomic-memory","consolidation"]
series: 'AI Context Manager'
seriesOrder: 7
topic: 'ai/memory'
---

> **상태:** atomic memory와 consolidation은 설계 예시다. 현재 memora는 기록 본문 단위로 저장한다.

## 핵심 정의

Atomic Memory는 한 번에 검증하거나 철회할 수 있는 작은 주장이다. **Consolidation**은 여러 원문에서 나온 같은 주장을 연결하고, 중복을 줄이며, 기존 주장과의 차이를 판단하는 과정이다. Confidence는 확정 여부 대신 근거의 강도를 표현한다.

~~~text
원문 1 “DB는 PostgreSQL 검토”
원문 2 “Postgres도 후보”
→ 같은 후보 주장? → 출처 둘을 연결
원문 3 “MySQL로 확정”
→ 같은 주장으로 합치지 않고 충돌/변경 확인
~~~

## 왜 필요한가

긴 요약 하나에 “선호”, “검토”, “결정”이 섞이면 일부만 고치기 어렵다. 중복 문장 두 개가 독립된 근거 두 개라고 착각하면 confidence도 부풀려진다.

## memora에 적용해 보기

주장 텍스트, 주체, 상태, 범위, 시간, 근거 ID를 나눈다. 현재의 content_hash 중복 방지는 동일 문자열만 처리하므로 의미상 중복이나 상충을 판정하지 못한다.

## 선택 기준

너무 잘게 쪼개면 관계와 저장 비용이 늘고 맥락이 사라진다. 한 주장을 독립적으로 검증·정정할 필요가 있는지로 분할한다. Confidence는 모델 점수 하나보다 출처의 독립성·최신성·직접성을 함께 본다.

## 더 파보기

짧은 회의 메모 5개에서 주장 수를 세고, 같은 뜻의 문장이 실제로 독립 근거인지 판정해 보자.
