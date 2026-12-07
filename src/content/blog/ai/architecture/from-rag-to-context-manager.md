---
title: "memora를 Context Manager로 바꾸려면"
description: "현재 RAG와 개조 목표를 두 개의 흐름도로 비교하고, 필요한 개념을 변경 지점에 붙인다."
pubDate: 2026-12-07
tags: ["ai","architecture","memora","rag"]
topic: "ai/architecture"
---

현재 memora는 Claude Code의 질문·답변을 저장하고 다시 찾는 로컬 RAG다. 목표는 **원문에서 근거 있는 기억을 만들고, 상태와 시점을 확인해 다음 세션에 전달하는 것**이다. 첫 번째 그림은 저장소 코드에서 확인한 흐름이고, 두 번째는 아직 구현하지 않은 설계다.

## 현재 아키텍처

~~~mermaid
flowchart TD
    U["Claude Code 질문"] --> H["UserPromptSubmit 훅"]
    H --> E["로컬 Ollama 임베딩"]
    E --> R["rag_memory 검색<br/>벡터 + trigram → RRF"]
    R --> C["고정 규칙 + 과거 기록<br/>길이 제한 주입"]
    C --> A["Claude Code 답변"]
    R --> P["질문 저장<br/>저장 직전 패턴 가림"]
    P --> DB[("PostgreSQL rag_memory")]
    A --> S["Stop 훅"]
    S --> AE["로컬 Ollama 임베딩"]
    AE --> AP["답변 저장<br/>저장 직전 패턴 가림"]
    AP --> DB
~~~

MCP 서버의 수동 저장·검색, 로컬 대시보드, 검색 벤치마크도 있다. rag_memory 한 행에 본문과 임베딩을 함께 두고, content_hash로 같은 본문의 중복을 줄인다. 태그 alias는 표기 정리이고 대시보드의 연결선은 임베딩 유사도다. **사실의 유효 시점·원문 근거·충돌 상태를 표현하는 구조는 아직 없다.** 위의 패턴 가림은 저장 단계에 적용되며, 로컬 Ollama 임베딩 입력은 원문이다.

## 개조 목표 아키텍처

~~~mermaid
flowchart TD
    I["Claude Code · 추가 소스 후보"] --> G["권한 · 민감도 분류"]
    G --> ING["증분 수집<br/>ID · 버전 · 체크포인트"]
    ING --> SRC[("원문 · 출처")]
    ING --> Q[("처리 작업")]
    Q --> EX["주장 · 개체 · 관계 후보 추출"]
    SRC --> V["스키마 · 원문 근거 검증"]
    EX --> V
    V --> T["시간 · 중복 · 충돌 판단"]
    T --> H{"사람 검토 필요?"}
    H -->|예| REVIEW["근거를 보고 승인 · 보류"]
    H -->|아니오| MEM[("Atomic Memory<br/>상태 · 출처 · 관계")]
    REVIEW --> MEM
    MEM --> F["권한 · 시점 필터"]
    F --> R["Hybrid 검색 · 검증된 관계 탐색"]
    R --> P["재정렬 · 맥락 예산"]
    P --> OUT["새 AI 세션"]
    EVAL["평가 · trace · 피드백"] -.-> V
    EVAL -.-> R
~~~

ChatGPT·Claude 같은 추가 소스, 작업 큐, atomic memory, 지식 그래프, 사람 검토는 **설계 후보**다. 현재 기능처럼 읽으면 안 된다. 기존 벡터+trigram 검색은 없애지 않고 새 경로를 비교할 기준선으로 둔다.

## 그림에서 바뀌는 지점

흐름도의 각 경계에서 공부할 개념을 묶었다. 아래 항목은 구현 완료 목록이 아니라, 개조안을 검토하기 위한 학습 지도다.

### 입력·전송

- **수집 누락 방지:** 증분 수집, cursor, 외부 ID·hash·checkpoint
- **외부 전송 판단:** 정제(sanitization), 민감도 분류, 전송 통제

### 작업 처리

- **작업 전달:** Producer–Consumer, DB Queue와 Broker 비교, Dual Write
- **중복 실행 방지:** SKIP LOCKED와 짧은 트랜잭션, Lease·Heartbeat·Fencing·멱등성
- **실패·부하 대응:** Retry·Backoff·DLQ·Circuit Breaker, Backpressure·Priority·Aging

### 기억

- **근거 보존:** 원문과 추출 결과 분리, Atomic Memory, Provenance·Lineage
- **변화 관리:** Temporal Memory, 충돌과 사람 검토(HITL), Consolidation·Confidence

### 추출·정규화

- **추출 결과 검증:** Structured Output, Schema Validation, LLM-as-Judge, Model Routing
- **대상 연결:** Entity Resolution, Ontology·Relation Extraction, Normalization·alias 후보

### 검색·맥락

- **후보 찾기:** 기존 Hybrid Retrieval, Graph Traversal(BFS·깊이·관계 유형)
- **맥락 구성:** Reranking, Adaptive Retrieval, Stopping Condition, Context Packing

### 보안

- **오염 차단과 정정:** Prompt Injection, Memory Poisoning, Invalidation

### 평가·운영

- **검색 품질:** Ground Truth, Precision·Recall
- **응답 성능:** P50·P95·P99, SLO·Latency Budget, Graceful Degradation
- **변경 검증:** Ablation·재현성·대시보드, Regression·Hard/Soft Quality Gate
- **운영 피드백:** Observability, Decision Trace, Feedback Loop

각 항목을 구현하거나 실험하면 여기에서 상세 글로 연결한다.

## 먼저 바꿀 범위

처음에는 한 가지 로컬 입력으로 **원문 ID·버전 → 후보 기억·근거 위치 → 충돌 보류 → 승인된 기억 검색**을 시연한다. 현재 검색 품질과 시간을 먼저 재측정한 뒤, 다중 소스·큐·그래프·재정렬은 각각 필요성과 효과를 확인하며 붙인다. 원문 보존 범위와 자동 승인 기준은 아직 결정할 문제다.
