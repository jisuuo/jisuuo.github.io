---
title: "하이브리드 검색과 그래프 탐색"
description: "벡터·키워드 검색과 근거 있는 관계 탐색을 언제 조합할지 정리한다."
pubDate: 2026-12-07
tags: ["ai","hybrid-search","graph"]
series: 'AI Context Manager'
seriesOrder: 10
topic: 'ai/retrieval'
---

> **상태:** memora에는 벡터+trigram 결과를 RRF로 합치는 검색이 있다. 아래 관계 그래프 탐색은 설계 예시다.

## 핵심 정의

Hybrid Retrieval은 서로 다른 검색 신호를 결합한다. 벡터는 의미가 비슷한 표현에, 키워드는 이름·코드·정확한 용어에 유리하다. Graph Traversal은 검증된 개체와 관계를 따라 연결된 근거를 찾는다.

~~~text
질문 ─┬→ 벡터 후보 ─┐
      ├→ trigram 후보 ┼→ RRF 결합 → 근거 확인
      └→ 관계 그래프 ┘             ↑
         BFS: 깊이 1~2, 허용 관계만
~~~

## 왜 필요한가

“Postgres”와 “PostgreSQL”은 표현이 다르고, “누가 DB를 채택했나?”는 이름보다 관계가 중요하다. 그래프를 무제한 따라가면 관련 없는 노드가 늘어난다.

## memora에 적용해 보기

현재 기준선은 pgvector+trigram과 유사도 하한이다. 대시보드의 유사도 연결은 검증된 knowledge graph가 아니다. 확장 설계에서는 승인된 uses/decided 같은 관계만 BFS로 탐색하고, 깊이·방문 노드 수·프로젝트 범위를 제한한다.

## 선택 기준

용어가 정확한 질문에는 키워드, 바꿔 말한 질문에는 벡터, “A가 B와 어떤 관계인가”에는 그래프 후보가 유용하다. 그래프는 근거·권한이 정리된 뒤에만 추가한다.

## 더 파보기

같은 질문셋에서 벡터만, 현재 하이브리드, 하이브리드+깊이 1/2의 Hit@k와 잘못 연결된 노드 수를 비교해 보자.
