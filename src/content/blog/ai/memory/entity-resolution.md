---
title: "개체와 관계를 정리하기"
description: "Entity Resolution, Ontology, 관계 추출, 정규화와 alias 후보 등록을 다룬다."
pubDate: 2026-12-07
tags: ["ai","entity-resolution","ontology"]
series: 'AI Context Manager'
seriesOrder: 9
topic: 'ai/memory'
---

## 핵심 정의

**Entity Resolution**은 “Postgres”와 “PostgreSQL”이 같은 개체인지 판단한다. **Ontology**는 project·tool 같은 유형과 uses·decided 같은 관계의 뜻을 정한다. Relation Extraction은 원문에서 관계 후보를 뽑고, Normalization은 표기를 기준형에 맞춘다.

~~~text
“팀 A가 Postgres를 검토”
→ 팀 A(project?) ─검토한다→ PostgreSQL(tool?)
→ 유형·범위·근거 검사 → alias 후보 등록 → 승인
~~~

## 왜 필요한가

표기가 달라 같은 개체를 놓칠 수 있지만, 이름이 같아도 다른 프로젝트나 사람일 수 있다. 유사도만으로 자동 병합하면 잘못된 관계가 검색 전체로 번진다.

## 적용 예시

“Postgres”와 “PostgreSQL”은 별칭 후보지만, 같은 이름의 두 프로젝트는 별개 개체일 수 있다. 후보에 유형·프로젝트 범위·원문 ID를 붙이고 애매한 병합은 보류한다. 태그 alias와 개체 병합은 서로 다른 작업이다.

## 선택 기준

명시적 별칭은 자동 적용 후보가 될 수 있지만, 의미 유사도는 추천 신호로만 둔다. 자동 병합의 비용은 낮지만 되돌리기 어려운 오염을 만든다.

## 더 파보기

“Apple”, “사과”, “Apple Inc.”처럼 다의적인 이름을 넣어 alias 추천의 오병합 사례를 수집해 보자.
