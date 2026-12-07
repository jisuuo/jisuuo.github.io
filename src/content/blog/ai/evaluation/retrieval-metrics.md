---
title: "검색 품질을 재는 방법"
description: "Precision, Recall, Ground Truth와 답변 정확도를 구분한다."
pubDate: 2026-12-07
tags: ["ai","evaluation","precision-recall"]
series: 'AI Context Manager'
seriesOrder: 19
topic: 'ai/evaluation'
---

## 핵심 정의

Precision은 반환한 결과 중 정답의 비율, Recall은 전체 정답 중 찾은 비율이다. Ground Truth는 무엇을 정답으로 볼지 사람이 검토해 만든 기준이다. 검색의 Hit@k와 최종 답변의 사실 정확도는 다르게 측정한다.

~~~text
질문 + 정답 근거 ID
→ 검색 결과 ID 비교: Precision/Recall/Hit@k
→ 답변의 주장·시점·출처 비교: 별도 정확도
~~~

## 왜 필요한가

상위 5개에 관련 문서가 있어도 모델이 “검토 중”을 “확정”으로 답하면 품질은 낮다. 자동 생성된 질문·답변만 정답으로 쓰면 원래 모델의 실수가 평가셋에 남을 수 있다.

## 적용 예시

검색 평가 질문에 정답 원문 ID를 붙이고, 같은 질문의 답변에는 올바른 상태와 시점을 표시한다. 기존 Hit@k 결과와 답변 정확도를 나누어 비교하면 검색 실패인지 맥락 구성 실패인지 구별할 수 있다.

## 선택 기준

Precision을 높이려 후보를 줄이면 중요한 근거를 놓칠 수 있다. 질문이 “정확한 한 건”을 요구하는지 “관련 근거를 빠짐없이” 요구하는지에 따라 k와 지표를 정한다. 정답셋의 표본과 판정 기준도 기록한다.

## 더 파보기

정답 근거가 3개인 질문 10개를 만들고 k=3·5·10에서 Precision/Recall과 답변의 시점 오류를 함께 비교해 보자.
