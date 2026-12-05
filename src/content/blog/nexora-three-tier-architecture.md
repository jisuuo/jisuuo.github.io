---
title: '3-Tier 아키텍처, 무엇을 기준으로 분리할 것인가?'
description: 'Nexora에서 Web, WAS, DB를 나눈 기준을 요청 처리 책임, 네트워크 경계, 데이터 권한을 따라 설명한다.'
pubDate: 2026-12-05
tags: ['architecture', 'nexora', 'three-tier', 'nginx', 'spring']
series: 'Nexora'
seriesOrder: 1
topic: 'projects/nexora/architecture'
---

Nexora는 유지보수 요청을 받아 업무 이력으로 정리하고, 상태 변경의 과정을 남기는 프로젝트다. 첫 번째 설계 과제는 화면, 업무 처리, 데이터 저장을 어디에서 맡을지 결정하는 것이었다.

흔히 3-Tier를 Web, WAS, DB 세 칸으로 그린다. 그러나 칸이 세 개라는 사실만으로 책임이 분리되지는 않는다. **어떤 판단을 누가 내리고, 어느 경계를 넘어야 데이터에 닿는가**가 더 중요하다. 이 글은 Nexora의 로컬 구성을 따라 그 기준을 정리한다.

## 1. 3-Tier를 나눈 이유

Nexora의 브라우저는 React 화면을 보여 준다. Nginx는 화면 파일을 제공하고 `/api` 요청을 전달한다. Spring Boot는 업무 규칙과 트랜잭션을 처리하며, PostgreSQL은 데이터를 저장하고 제약을 검사한다.

```mermaid
flowchart LR
    B["브라우저<br/>React 화면"] -->|HTTP| W["Web<br/>Nginx"]
    W -->|"/api 요청"| A["WAS<br/>Spring Boot"]
    A -->|SQL| D[("DB<br/>PostgreSQL")]
    W -->|"HTML · JS · CSS"| B
```

Spring Boot만으로 정적 파일과 API를 모두 제공할 수도 있다. Nexora에서 Web을 따로 둔 이유는 화면 파일의 배포와 업무 서버의 배포를 분리하고, 외부 요청을 받는 관문을 한곳에 두기 위해서다. 화면을 고칠 때 WAS를 다시 시작할 필요가 없고, 요청 제한이나 라우팅도 업무 코드와 떨어진 곳에서 다룰 수 있다.

지금은 WAS가 한 대다. Nginx를 둔다고 자동으로 확장되는 것은 아니다. 다만 나중에 WAS를 늘리거나 API를 나눌 때 라우팅을 결정할 자리가 생긴다.

## 2. 분리 기준은 기술 이름보다 책임이다

티어의 경계를 정할 때는 “이 기능을 어느 제품으로 구현할까?”보다 “이 판단이 무엇을 알아야 가능한가?”를 먼저 물었다.

| 판단 | 담당 | 이유 |
|---|---|---|
버튼을 보여 줄까? | 브라우저 | 사용자에게 현재 가능한 동작을 안내한다 |
요청을 어디로 보낼까? | Web | URL과 연결을 보고 전달한다 |
상태 변경을 허용할까? | WAS | 현재 상태와 업무 규칙을 알아야 한다 |
같은 요청이 이미 저장됐나? | DB | 유니크 제약으로 최종 중복을 막는다 |
두 변경이 동시에 성공해도 되나? | DB | 실제 변경 순간의 조건을 원자적으로 판정한다 |

```mermaid
flowchart TB
    U["브라우저: 사용자 편의<br/>가능한 버튼 표시"] --> W["Web: 통신 경계<br/>경로 · 크기 · 횟수"]
    W --> S["WAS: 업무 판단<br/>상태 전이 · 트랜잭션"]
    S --> D["DB: 데이터 보장<br/>제약 · 버전 조건 · 원자성"]
    U -. "화면을 우회할 수 있음" .-> S
```

브라우저에서 불가능한 버튼을 숨기는 것은 좋은 사용자 경험이지만, 규칙의 보장은 아니다. API를 직접 호출할 수 있기 때문이다. 반대로 Nginx는 요청 본문이 너무 큰지 검사할 수 있어도, “개발 상태에서 운영 반영으로 바로 넘어가도 되는가?”는 판단하지 않는다. 그 판단에는 도메인 규칙이 필요하다.

Nexora가 정한 기준은 **브라우저는 편의, WAS는 규칙, DB는 최후의 보장**이다. 같은 조건을 여러 곳에서 확인하더라도 각 검사가 맡는 목적은 다르다.

## 3. Web은 외부 요청의 입구다

로컬 구성에서 외부에 공개한 포트는 `web`의 `127.0.0.1:8080` 하나다. `/`로 들어온 요청에는 React 빌드 결과를 주고, `/api/`로 들어온 요청은 `app:8080`으로 넘긴다. 브라우저 입장에서는 화면과 API가 같은 출처에 있어 별도의 CORS 설정이 필요하지 않다.

```mermaid
flowchart LR
    B["브라우저<br/>127.0.0.1:8080"] --> N["Nginx :80"]
    N -->|"/ · 화면 경로"| F["정적 파일<br/>React 빌드 결과"]
    N -->|"/api/*"| A["app:8080<br/>Spring Boot"]
```

Nginx는 API 요청 본문을 1MB로 제한하고, IP별 요청 횟수를 1차로 제한한다. WAS에 닿지 못한 요청은 Nginx가 413, 429, 502, 504 등의 응답을 만든다. 이때 업무적인 400, 409, 422를 Nginx가 대신 판단하지는 않는다.

외부 포트를 하나만 열었다고 해서 내부 경계가 완성되는 것은 아니다. Compose에서는 `web`과 `app`을 `front` 네트워크에, `app`과 `db`를 `back` 네트워크에 붙였다. `web`은 `back`에 속하지 않으므로 DB에 직접 연결할 수 없다.

```mermaid
flowchart LR
    subgraph FRONT["front 네트워크"]
        W["web<br/>Nginx"]
        A["app<br/>Spring Boot"]
        W -->|"/api"| A
    end
    subgraph BACK["back 네트워크"]
        D[("db<br/>PostgreSQL")]
    end
    A -->|SQL| D
    W -. "직접 연결 경로 없음" .-x D
```

`app`과 `db`에는 외부 포트가 없다. 개발 중 DB를 직접 확인하는 포트는 로컬 전용 `compose.override.yaml`에만 둔다. 이 구성은 **로컬 개발 환경**의 경계이며, 서버에 배포할 때의 HTTPS, 접근 제어, 백업은 별도로 설계해야 한다.

## 4. WAS는 업무 흐름을, DB는 변경의 성립 여부를 맡는다

상태 변경 요청이 오면 WAS는 이력이 존재하는지, 사용자가 본 버전이 현재 버전과 같은지, 상태 전이가 허용되는지 검사한다. 그리고 현재 상태 변경과 상태 변경 이력 추가를 하나의 트랜잭션으로 묶는다.

```mermaid
flowchart TB
    C["Controller<br/>입력 형태 검사"] --> S["Service<br/>업무 순서 · 트랜잭션"]
    S --> R["Domain<br/>상태 전이 규칙"]
    S --> U["Repository<br/>버전 조건 UPDATE"]
    U --> D[("PostgreSQL<br/>UPDATE 결과 1행 또는 0행")]
    S --> H["Repository<br/>상태 변경 이력 INSERT"]
    H --> D
```

예를 들어 이력 7번의 `version`이 3일 때 다음 SQL은 버전이 여전히 3인 경우에만 상태를 바꾼다.

```sql
UPDATE work_record
SET current_status = ?, version = version + 1
WHERE id = 7 AND version = 3;
```

Service에서 조회한 뒤 버전을 비교하는 것만으로는 충분하지 않다. 비교와 UPDATE 사이에 다른 요청이 먼저 변경할 수 있다. DB가 조건 확인과 UPDATE를 한 문장으로 실행하고, WAS는 변경된 행 수가 0이면 충돌로 처리한다. DB의 행 잠금과 조건 재검사가 실제 동시 변경을 조정한다.

상태 UPDATE는 성공했는데 변경 이력 INSERT가 실패한다면 두 작업 모두 취소되어야 한다. `@Transactional`은 이 업무 단위의 경계를 정하고, DB는 COMMIT 또는 ROLLBACK으로 원자성을 제공한다.

## 5. DB 권한까지 분리하기

네트워크가 DB로 가는 길을 제한해도, DB에 접속한 계정이 모든 권한을 가지고 있으면 마지막 경계가 약해진다. Nexora는 스키마 변경에 쓰는 관리자 `nexora`와 평소 요청에 쓰는 `nexora_app`을 나누었다.

```mermaid
flowchart TB
    M["Flyway<br/>시작 시 스키마 변경"] -->|관리자 계정| D[("PostgreSQL")]
    A["WAS의 평소 요청<br/>커넥션 풀"] -->|nexora_app| D
    D --> P["SELECT · INSERT<br/>필요한 테이블"]
    D --> U["work_record의<br/>상태 · 버전 · 수정 시각만 UPDATE"]
    D -. "DELETE · TRUNCATE · 트리거 변경 불허" .-> X["앱 계정"]
```

`nexora_app`에는 대부분의 업무 테이블에 읽기와 추가 권한을 주고, `work_record`에서는 현재 상태·버전·수정 시각 열만 수정할 수 있게 했다. 삭제, 테이블 비우기, 트리거 변경 권한은 주지 않는다. 요청 원문과 상태 변경 기록에는 수정·삭제를 막는 트리거도 둔다.

| 데이터 | WAS가 필요한 변경 | DB에서 제한한 변경 |
|---|---|---|
요청 원문 | 새 요청 추가 | 기존 원문 수정 |
업무 이력 | 새 이력 추가, 상태·버전 변경 | 제목 등 원문 성격의 열 수정, 삭제 |
상태 변경 기록 | 새 변경 이력 추가 | 기존 기록 수정·삭제·비우기 |

## 6. 요청 하나로 경계를 확인하기

이력 7번의 현재 상태가 “개발”, 버전이 3이라고 하자. 사용자가 “개발서버 반영”을 누르면 브라우저는 화면을 조회할 때 받은 `version: 3`을 함께 보낸다.

```mermaid
sequenceDiagram
    autonumber
    participant B as 브라우저
    participant N as Nginx
    participant C as Controller
    participant S as Service
    participant D as PostgreSQL
    B->>N: POST /api/records/7/status-changes (version 3)
    N->>N: 크기 · 요청 횟수 검사
    N->>C: /api 요청 전달
    C->>C: JSON · 입력 형태 검사
    C->>S: changeStatus(7, 새 상태, 3)
    S->>D: 이력 조회
    D-->>S: 현재 상태 개발, version 3
    S->>S: 버전 · 상태 전이 규칙 검사
    S->>D: UPDATE ... WHERE id=7 AND version=3
    D-->>S: 변경된 행 수 1
    S->>D: status_change INSERT
    S-->>B: COMMIT 뒤 새 상태 · version 4
```

이 흐름에서 각 단계가 실패를 만드는 이유도 다르다. 요청이 너무 크면 Nginx가 413을 반환한다. 없는 이력이면 WAS가 404를, 잘못된 상태 전이면 422를 반환한다. 두 화면이 같은 버전으로 동시에 변경을 요청했을 때는 조건부 UPDATE에서 한쪽만 성공하고 다른 쪽은 409가 된다.

타임아웃도 바깥쪽으로 갈수록 길게 잡았다. DB 연결 대기 3초, WAS 트랜잭션 10초, Nginx 응답 대기 30초 순서다. 안쪽이 먼저 실패하고 롤백할 시간을 주기 위한 설정이다. 다만 504를 받았다면 처리 여부가 불확실할 수 있으므로 화면은 다시 조회해서 현재 상태를 확인하도록 안내한다.

## 7. 설계의 장점과 한계

책임을 나누면 한 요청이 실패했을 때 어느 경계부터 확인할지 명확해진다. 화면 파일은 Nginx가 계속 제공하면서 WAS만 재시작할 수 있고, DB는 업무 코드가 실수해도 제약과 권한으로 일부 변경을 거절한다. 같은 출처로 화면과 API를 제공하므로 브라우저의 통신 설정도 단순하다.

```mermaid
flowchart LR
    R["현재<br/>Nginx 1대 · WAS 1대"] --> B["장점<br/>화면과 API 배포 분리<br/>외부 입구 단일화"]
    R --> L["한계<br/>Nginx 단일 장애점<br/>설정과 타임아웃 증가"]
    L --> F["확장 시 검토<br/>Web 이중화 · 로드밸런싱"]
```

이 구조에는 대가가 있다. Nginx 설정과 네트워크 구성이 늘고, Nginx가 멈추면 화면과 API 모두 접근할 수 없다. 요청이 한 단계를 더 거치므로 프록시 오류와 타임아웃도 함께 관찰해야 한다. Nexora의 1주차 로컬 환경에서는 이 비용을 받아들이고, Web 이중화와 서버 배포는 다음 설계 과제로 남겼다.

결국 3-Tier의 핵심은 프로세스 세 개를 띄우는 일이 아니다. **통신, 업무 판단, 데이터 보장의 책임을 구분하고 그 경계를 실제 네트워크·트랜잭션·DB 권한으로 확인하는 것**이다.
