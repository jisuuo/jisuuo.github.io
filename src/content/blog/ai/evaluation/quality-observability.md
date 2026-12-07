---
title: "품질 게이트와 판단 추적"
description: "Regression, Hard·Soft Gate, Observability, Decision Trace, Feedback Loop를 묶어 본다."
pubDate: 2026-12-07
tags: ["ai","quality-gate","observability"]
series: 'AI Context Manager'
seriesOrder: 21
topic: 'ai/evaluation'
---

> **상태:** memora에는 검색 벤치마크와 기록 대시보드가 있다. 아래 종합 게이트·trace·피드백 흐름은 확장 설계다.

## 핵심 정의

Regression은 변경 뒤 기존에 되던 일이 깨지는 현상이다. Hard Gate는 권한·정합성처럼 반드시 지켜야 하는 조건, Soft Gate는 최소 기준과 비용을 함께 비교하는 품질 조건이다. Observability는 metrics·logs·traces로 운영을 이해하고, Decision Trace는 AI 판단에 사용한 근거와 버전을 남긴다.

~~~text
사용자 오류 제보 → 답변 근거 ID 추적 → 실패 단계 분류
               → 기억 정정 + 평가셋 추가
               → 변경 실험 → 품질 게이트 → 사람 승인
~~~

## 왜 필요한가

검색 결과가 나빠졌을 때 추출·관계·검색·맥락 구성 중 어디가 원인인지 알아야 한다. 최종 답만 저장하면 같은 오류를 재현하기 어렵다.

## memora에 적용해 보기

trace에는 모델·프롬프트·정책 버전, source/memory ID, 검증 상태, 처리 시간, 승인자를 남기고 민감한 원문 전문이나 모델 내부 사고는 기본 기록에서 제외한다. 기존 Hit@k 회귀와 함께 권한 없는 반환·철회된 근거 재사용을 검사한다.

## 선택 기준

보안·데이터 정합성은 hard gate, 검색 품질·P95·비용은 최소 기준이 있는 soft gate로 둔다. 사용자 피드백은 기억 정정과 실패 사례 추가로 연결하되, 프롬프트·검색 정책은 실험과 승인 뒤 변경한다.

## 더 파보기

“검토 중을 확정으로 답함” 사례에서 필요한 trace 필드와 자동 검증 가능한 gate를 정하고, 정정 후 같은 질문이 재발하는지 확인해 보자.
