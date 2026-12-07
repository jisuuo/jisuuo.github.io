---
title: "개체와 관계를 정리하기"
description: "Entity Resolution, Ontology, 관계 추출, 정규화와 alias 후보 등록을 다룬다."
pubDate: 2026-12-07
tags: ["ai","entity-resolution","ontology"]
series: 'AI Context Manager'
seriesOrder: 8
topic: 'ai/memory'
---

> **상태:** memora에는 태그 사전과 유사도 그래프가 있다. 아래의 개체·관계 그래프는 별도 설계다.

## 핵심 정의

**Entity Resolution**은 “Postgres”와 “PostgreSQL”이 같은 개체인지 판단한다. **Ontology**는 project·tool 같은 유형과 uses·decided 같은 관계의 뜻을 정한다. Relation Extraction은 원문에서 관계 후보를 뽑고, Normalization은 표기를 기준형에 맞춘다.

~~~text
“팀 A가 Postgres를 검토”
→ 팀 A(project?) ─검토한다→ PostgreSQL(tool?)
→ 유형·범위·근거 검사 → alias 후보 등록 → 승인
~~~

## 왜 필요한가

표기가 달라 같은 개체를 놓칠 수 있지만, 이름이 같아도 다른 프로젝트나 사람일 수 있다. 유사도만으로 자동 병합하면 잘못된 관계가 검색 전체로 번진다.

## memora에 적용해 보기

기존 rag_tag의 alias는 태그 표현을 정리한다. 이를 온톨로지의 개체 병합으로 간주하지 않는다. 새 경로에서는 표기 정규화와 명시적 별칭을 구분하고, 의미가 애매한 후보는 보류한다. 관계에는 원문 ID와 유효 기간을 붙인다.

## 선택 기준

명시적 별칭은 자동 적용 후보가 될 수 있지만, 의미 유사도는 추천 신호로만 둔다. 자동 병합의 비용은 낮지만 되돌리기 어려운 오염을 만든다.

## 더 파보기

“Apple”, “사과”, “Apple Inc.”처럼 다의적인 이름을 넣어 alias 추천의 오병합 사례를 수집해 보자.
