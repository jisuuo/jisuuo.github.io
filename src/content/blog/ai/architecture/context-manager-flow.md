---
title: "AI Context Manager의 전체 흐름"
description: "원문에서 답변까지, AI Context Manager의 데이터 흐름과 책임을 정리한다."
pubDate: 2026-12-07
tags: ["ai","architecture","context-engineering"]
series: 'AI Context Manager'
seriesOrder: 3
topic: 'ai/architecture'
---

## 핵심 정의

AI Context Manager는 원문을 수집하고, 근거 있는 기억으로 바꾸고, 현재 질문에 필요한 부분만 다시 구성하는 시스템이다. 입력·저장·검색·답변을 하나의 생명주기로 본다.

~~~text
입력 → 권한·민감도 검사 → 원문/작업 기록
     → 후보 추출 → 근거 검증 → 시간·충돌 관리
     → 기억/관계 저장 → 검색 → 맥락 구성 → AI 세션
                         ↘ 평가·관찰·피드백 ↗
~~~

## 왜 필요한가

“PostgreSQL을 검토 중”이라는 문장을 검색해 찾았더라도, 시점과 상태를 버리면 “사용 확정”이라고 잘못 전달할 수 있다. 단계마다 남긴 근거가 잘못된 답변의 원인을 찾게 해 준다.

## 적용 예시

한 로컬 RAG는 대화 기록을 검색해 입력에 넣는다. 이를 확장한다면 원문 ID·시점·승인 상태를 확인한 기억만 넣는 경로를 추가할 수 있다. 전체 차이는 [기존 RAG와 확장 설계 비교](/blog/ai/architecture/from-rag-to-context-manager/)에 정리했다.

## 선택 기준

작은 MVP라면 수동 입력 한 종류에 출처 ID·상태·검토 경로를 붙이는 것부터 시작한다. 모든 커넥터와 그래프를 동시에 붙이면 실패 지점을 구분하기 어렵다.

## 더 파보기

한 답변이 틀렸을 때 수집·추출·검색·맥락 구성 중 어느 단계가 원인인지 구별할 최소 기록을 적어 보자.
