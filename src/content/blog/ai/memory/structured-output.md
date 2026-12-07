---
title: "구조화 출력과 판단 검증"
description: "Schema Validation, 근거 검사, LLM-as-Judge, Model Routing의 경계를 살핀다."
pubDate: 2026-12-07
tags: ["ai","structured-output","model-routing"]
series: 'AI Context Manager'
seriesOrder: 9
topic: 'ai/memory'
---

> **상태:** 아래 추출·라우팅·판정 체인은 memora의 확장 설계다.

## 핵심 정의

Structured Output은 모델 출력을 일정한 필드로 받는 방식이다. Schema Validation은 필드·형식을 검사하고, **근거 검증**은 값이 원문 span에 실제 있는지 확인한다. LLM-as-Judge는 애매한 후보를 별도 모델로 평가하는 방법이며, Model Routing은 난이도·비용에 따라 처리 경로를 고른다.

~~~text
원문 → 후보 JSON → 스키마 검사 → 원문 span 검사
     → 규칙/저비용 모델 → 애매하면 판정 모델·사람 검토
~~~

## 왜 필요한가

유효한 JSON도 틀린 사실을 담을 수 있다. 판정 모델 역시 같은 오류를 반복할 수 있어, “judge 통과”만으로 확정해서는 안 된다.

## memora에 적용해 보기

“검토 중” 문장에서 status=confirmed가 나왔다면 스키마는 통과해도 근거 검사에서 보류한다. 후보에는 모델·프롬프트·스키마 버전을 남긴다. 현재 memora는 이런 추출 파이프라인을 운영하지 않는다.

## 선택 기준

단순 패턴은 코드 규칙, 보통 문장은 작은 모델, 충돌·모호한 병합은 비싼 모델이나 사람 검토가 적합하다. 라우팅을 늘릴수록 비용을 줄일 수 있지만 재현성과 운영 복잡도가 높아진다.

## 더 파보기

같은 20개 문장에 규칙만, 모델 하나, 단계별 라우팅을 적용해 오류율·시간·비용을 비교해 보자.
