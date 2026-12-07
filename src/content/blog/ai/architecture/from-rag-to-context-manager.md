---
title: "검색한 기록을 그대로 써도 될까?"
description: "memora의 검색 구조와 태그 실험을 다시 보며, 과거 기록을 다음 대화에 쓰기 전에 확인할 문제를 정리했다."
pubDate: 2026-12-07
updatedDate: 2026-12-08
tags: ["ai","architecture","memora","rag"]
topic: "ai/architecture"
---

memora는 Claude Code에서 나눈 질문과 답변을 저장했다가 다음 대화에서 찾아준다. 지금까지는 이 흐름을 만드는 데 집중했다. 이번에는 저장된 기록을 **다음 대화에서 믿고 써도 되는지**가 궁금해졌다.

예를 들어 어느 날은 “PostgreSQL을 검토 중”이라고 말하고, 나중에는 “PostgreSQL로 확정”했다고 하자. 지금 구조에서는 두 문장을 모두 찾을 수 있다. 어느 쪽이 현재 결정인지, 이전 결정이 언제 바뀌었는지는 기록 자체에 없다. 이 예시는 현재 DB에서 관찰한 사건이 아니라, 개조안을 검토하기 위해 만든 사례다.

## 지금은 어떻게 동작하나

Claude Code의 `UserPromptSubmit` 훅에서 질문을 임베딩하고, PostgreSQL의 벡터 검색과 trigram 검색을 합쳐 과거 기록을 찾는다. 고정 규칙과 검색 결과를 길이 제한 안에서 다음 답변의 맥락으로 넣는다. 질문은 이때 저장하고, 답변은 `Stop` 훅에서 저장한다.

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

`rag_memory` 한 행에 본문과 임베딩이 함께 들어간다. 같은 프로젝트에서 본문이 같으면 `content_hash`로 중복 저장을 줄인다. `created_at`과 `last_used_at`은 있지만, 그 내용이 **언제 유효했는지**를 나타내는 값은 없다. 대시보드의 연결선도 기록 간 임베딩 유사도다. “A를 선택한 이유가 B다” 같은 관계를 저장한 그래프는 아니다.

## 태그를 붙여 보며 바뀐 생각

검색을 개선하려고 태그를 벡터·trigram과 나란한 세 번째 순위 신호로 넣는 안을 세웠다. 처음에는 신호가 하나 늘면 관련 기록을 더 잘 찾을 거라고 생각했다. 실제 DB를 복사한 임시 데이터에 `qwen` 태그를 모든 답변에 붙여 보니 결과는 반대였다.

- Hit@1: **0.67 → 0.44**
- MRR: **0.759 → 0.630**

memora 질문을 사용한 이 실험 조건에서 나온 수치다.

흔한 태그를 공유하는 기록이 위로 올라오면서 정답을 밀어냈다. 그래서 태그는 기본 검색 순위에서 빼고, 명시적으로 필터를 걸거나 화면에 표시할 때만 쓰기로 했다. 새 검색 방식을 붙일 때도 같은 질문으로 기존 결과와 비교해야겠다고 생각한 이유다.

코드를 다시 보며 또 하나 걸린 부분은 입력 처리 순서다. `insert_memory()`는 저장하기 직전에 비밀값 패턴을 가리지만, 훅은 그 전에 원문으로 로컬 Ollama 임베딩을 만든다. 지금 확인한 것은 **임베딩 입력에 원문이 들어간다는 코드 경로**다. 외부 모델을 연결하거나 원문을 오래 보존하려면, 어디에서 민감도를 판단할지 먼저 정해야 한다.

## 바꾸려는 흐름

검색 대상인 문장과 그 문장이 나온 원문을 분리해 두려 한다. 원문에서 주장 후보를 뽑더라도 곧바로 확정하지 않고, 근거 위치와 시점, 기존 결정과의 충돌을 확인한 뒤 검색에 쓰는 구조다.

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

두 번째 그림은 **설계안**이다. ChatGPT·Claude 입력, 작업 큐, atomic memory, 지식 그래프, 사람 검토는 아직 구현되지 않았다. 기존 벡터+trigram 검색은 그대로 두고 새 흐름과 비교하려 한다.

## 그림을 그리며 남긴 질문

지금 코드와 개조안을 나란히 놓고 보니, 먼저 답해야 할 질문은 일곱 가지였다.

1. **같은 자료를 다시 가져오면?** `content_hash`는 같은 본문을 구분하지만 수정·삭제된 원문은 추적하지 못한다. 소스를 늘리기 전에 원문 ID와 버전을 정해야 한다.

2. **추출 도중 실패하면?** 지금 훅은 그 자리에서 임베딩과 저장을 처리한다. 작업을 분리할 때는 중간에 실패해도 원문과 작업이 어긋나지 않아야 한다.

3. **“검토 중”과 “확정”은 같은 기억인가?** 현재의 저장 시각만으로는 결정이 바뀐 시점을 알 수 없다. 원문 근거와 유효 시점을 남기고, 충돌은 사람이 확인할 방법이 필요하다.

4. **모델이 뽑은 내용을 어디까지 믿을까?** JSON 형식이 맞아도 원문에 없는 결정일 수 있다. 근거 구간을 확인하고, 같은 이름의 사람·프로젝트를 성급하게 합치지 않아야 한다.

5. **찾은 결과를 그대로 넣어도 될까?** 벡터+trigram 검색은 기준선으로 남긴다. 관계 탐색이나 재정렬이 실제 답변을 개선하는지 따로 비교해야 한다.

6. **잘못 저장한 기억은 어떻게 되돌릴까?** 원문이 정정·삭제되면 그 원문에서 만든 주장도 다시 확인해야 한다. 외부 원문의 지시가 기억으로 들어가는 경우도 막아야 한다.

7. **좋아졌다는 말은 어떻게 확인할까?** 태그 실험처럼 같은 질문으로 전후를 비교한다. 정답을 찾는 비율뿐 아니라 틀린 질문과 응답 시간도 함께 보려 한다.

<details class="study-notes">
<summary>질문별로 더 공부할 개념</summary>
<ul>
  <li><strong>수집:</strong> 증분 수집, cursor·ID·hash·checkpoint, sanitization·민감도 분류·전송 통제</li>
  <li><strong>작업 처리:</strong> Producer–Consumer, DB Queue와 Broker, Dual Write, SKIP LOCKED·짧은 트랜잭션, Lease·Heartbeat·Fencing·멱등성, Retry·Backoff·DLQ·Circuit Breaker, Backpressure·Priority·Aging</li>
  <li><strong>기억:</strong> 원문과 추출 결과 분리, Atomic Memory, Provenance·Lineage, Temporal Memory·충돌·HITL, Consolidation·Confidence</li>
  <li><strong>추출·정규화:</strong> Structured Output·Schema Validation·LLM-as-Judge·Model Routing, Entity Resolution·Ontology·Relation Extraction·Normalization·alias 후보</li>
  <li><strong>검색·맥락:</strong> Hybrid Retrieval, Graph Traversal(BFS·깊이·관계 유형), Reranking·Adaptive Retrieval·Stopping Condition·Context Packing</li>
  <li><strong>보안:</strong> Prompt Injection·Memory Poisoning·Invalidation</li>
  <li><strong>평가·운영:</strong> Ground Truth·Precision/Recall, P50/P95/P99·SLO·Latency Budget·Graceful Degradation, Ablation·재현성·대시보드, Regression·Hard/Soft Quality Gate, Observability·Decision Trace·Feedback Loop</li>
</ul>
</details>

## 먼저 해 볼 범위

한 번에 이 그림을 구현하지는 않는다. 우선 로컬 입력 하나에서 **원문 ID·버전 → 주장 후보와 근거 위치 → 충돌 보류 → 승인된 기억 검색**까지 확인하려 한다. 첫 입력으로 기존 기록을 쓸지, Claude Code 원문을 읽을지 아직 결정하지 않았다. 원문을 얼마나 보존할지와 어떤 주장을 자동 승인할지도 남은 질문이다.

앞으로 각 부분을 직접 구현하거나 실험하면 이 글에서 상세 글로 연결할 예정이다.
