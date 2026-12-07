---
title: "증분 수집과 체크포인트"
description: "Cursor, 외부 ID, 해시, Checkpoint를 안전하게 쓰는 순서를 살핀다."
pubDate: 2026-12-07
tags: ["ai","ingestion","checkpoint"]
series: 'AI Context Manager'
seriesOrder: 12
topic: 'ai/pipeline'
---

> **상태:** 다중 소스 증분 수집은 memora 장기 설계다. 현재 Claude Code 훅의 동기 저장과 구분한다.

## 핵심 정의

Incremental Ingestion은 지난번 이후 바뀐 자료만 가져오는 방식이다. Cursor는 다음 페이지 위치, 외부 ID는 같은 자료의 정체성, Hash는 내용 변경 신호, Checkpoint는 내구성 있게 처리한 범위다.

~~~text
API 페이지 조회 → (외부 ID, 버전, 해시) 확인
              → 원문·작업 등록 커밋
              → 체크포인트 전진
              → 재실행 시 같은 항목은 중복 방지
~~~

## 왜 필요한가

페이지를 읽자마자 cursor를 전진시키고 저장이 실패하면 자료를 놓친다. 수정 시각만 믿으면 같은 시각의 여러 항목이나 늦게 도착한 변경을 빠뜨릴 수 있다.

## memora에 적용해 보기

ChatGPT·Claude 등은 현재 연결 확인 전의 입력 후보로만 본다. 커넥터마다 외부 ID, 수정/삭제 표현, 페이지 순서를 조사하고 원문·작업 등록이 끝난 뒤 checkpoint를 저장한다. 동일 ID의 새 버전은 재처리한다.

## 선택 기준

API가 안정적인 변경 토큰을 제공하면 이를 우선한다. 없다면 수정 시각에 겹치는 구간을 다시 읽고 ID+버전/해시로 중복을 걸러낸다. 해시만으로 삭제나 권한 철회를 알 수는 없다.

## 더 파보기

중간 페이지 저장 후 프로세스를 강제 종료하고 재시작해 누락·중복·삭제 전파를 검사해 보자.
