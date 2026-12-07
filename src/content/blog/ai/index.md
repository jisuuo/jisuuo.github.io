---
title: "AI Context Manager 학습 지도"
description: "AI 기억, 검색, 처리, 보안, 평가를 빠르게 훑는 학습 로드맵."
pubDate: 2026-12-07
tags: ["ai","roadmap"]
series: 'AI Context Manager'
seriesOrder: 1
topic: 'ai'
---

AI 시스템의 한 조각씩 빠르게 복습하기 위한 지도다. 개념 글은 독립적으로 읽을 수 있고, 일부 적용 예시는 로컬 RAG 프로젝트 memora를 바탕으로 한다. [현재 구조와 확장 설계 비교](/blog/ai/architecture/from-rag-to-context-manager/)에서 구현 사실과 설계 후보를 한눈에 볼 수 있다.

## 핵심 정의

AI Context Manager는 여러 자료에서 필요한 근거를 모아 현재 질문에 맞는 맥락으로 구성하는 시스템이다. 기억을 저장하는 일뿐 아니라 출처, 시점, 권한, 품질을 관리해야 한다.

~~~text
원문 → 추출·검증 → 기억 → 검색 → 맥락 구성 → 답변
             ↖ 평가·피드백 ↙
~~~

## 왜 필요한가

예를 들어 “PostgreSQL을 검토 중”인 기록을 “사용 확정”으로 답하면 검색은 성공했어도 맥락은 틀렸다. 문장 유사도만으로는 상태와 시간을 판단할 수 없다.

## 읽는 순서

1. [기존 RAG에서 Context Manager로](/blog/ai/architecture/from-rag-to-context-manager/) → [전체 흐름](/blog/ai/architecture/context-manager-flow/) → [RAG와 맥락 설계](/blog/ai/architecture/rag-context-engineering/) → [LLM과 코드의 역할](/blog/ai/architecture/llm-code-responsibility/)
2. [시간과 충돌](/blog/ai/memory/temporal-memory/) → [원문과 출처](/blog/ai/memory/source-provenance/) → [원자적 기억](/blog/ai/memory/atomic-memory/) → [개체와 관계](/blog/ai/memory/entity-resolution/) → [구조화 검증](/blog/ai/memory/structured-output/)
3. [하이브리드·그래프 검색](/blog/ai/retrieval/hybrid-graph/) → [적응형 검색과 맥락 예산](/blog/ai/retrieval/adaptive-retrieval/)
4. [증분 수집](/blog/ai/pipeline/incremental-ingestion/) → [작업 큐와 이중 쓰기](/blog/ai/pipeline/queue-dual-write/) → [선점과 임대](/blog/ai/pipeline/job-claim-lease/) → [재시도와 부하 제어](/blog/ai/pipeline/retry-backpressure/)
5. [데이터 경계](/blog/ai/security/data-boundaries/) → [주입과 기억 오염](/blog/ai/security/injection-poisoning/)
6. [검색 평가](/blog/ai/evaluation/retrieval-metrics/) → [지연과 SLO](/blog/ai/evaluation/latency-slo/) → [제거 실험과 대시보드](/blog/ai/evaluation/ablation-dashboard/) → [품질 게이트와 관찰성](/blog/ai/evaluation/quality-observability/)

주제별로는 [Architecture](/topics/ai/architecture/), [Memory](/topics/ai/memory/), [Retrieval](/topics/ai/retrieval/), [Pipeline](/topics/ai/pipeline/), [Security](/topics/ai/security/), [Evaluation](/topics/ai/evaluation/)에서 다시 찾을 수 있다.

## 선택 기준

처음에는 **원문과 근거를 잃지 않는 작은 경로**를 만들고, 검색·그래프·모델 기능은 같은 평가셋에서 개선을 확인하며 붙인다. 복잡한 구성은 실제 실패 사례가 생길 때 도입한다.

## 더 파보기

“검토 중”과 “확정”을 구별하는 샘플 10개를 만들고, 현재 검색 결과와 원하는 답변 근거를 나란히 적어 보자.
