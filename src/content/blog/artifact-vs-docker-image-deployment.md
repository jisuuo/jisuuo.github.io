---
title: '같은 애플리케이션, 다른 배포 방식 — Artifact와 Docker Image'
description: '운영 서버의 실행 환경에 따라 Artifact와 Docker Image 배포 방식을 비교하고, Node.js와 GLIBC, systemd의 역할을 정리했다.'
pubDate: 2026-12-07
tags: ['devops', 'operating-system', 'docker', 'artifact', 'systemd']
topic: 'cs/os'
---

# 같은 애플리케이션, 다른 배포 방식 — Artifact와 Docker Image

## 1. 배포 방식을 다르게 구성한 이유

PowerBuilder 기반 유통관리 시스템을 웹으로 마이그레이션하면서 두 고객사의 운영 서버에 CI/CD를 구성했다.

두 서비스 모두 React와 NestJS를 사용하고 있었지만 배포 방식은 달랐다.

한쪽은 GitHub Actions에서 빌드한 결과물을 Artifact로 전달하고, 운영 서버의 Node.js와 systemd를 통해 실행했다.

다른 한쪽은 Docker Image를 생성하고 이미지에 포함된 Node.js 실행 환경을 사용하도록 구성했다.

| 구분 | 운영 서버 A | 운영 서버 B |
|---|---|---|
| 배포 방식 | Artifact | Docker Image |
| Node.js | 호스트에 설치 | 이미지에 포함 |
| 산출물 저장 | GitHub Actions Artifact | GHCR |
| 백엔드 관리 | systemd | Docker |
| 프론트엔드 | 기존 Tomcat | Nginx 컨테이너 |

같은 애플리케이션인데 왜 배포 방식을 다르게 구성했는지 정리하면서 빌드 환경과 실행 환경의 차이를 이해할 수 있었다.

## 2. NestJS를 빌드한다는 것

GitHub Actions에서 NestJS를 빌드할 때 다음 명령어를 실행한다.

```bash
npm ci
npm run build
```

빌드 과정에서는 TypeScript 코드가 JavaScript 코드로 변환된다.

```text
[src/main.ts + src/app.service.ts] --npm run build--> [dist/main.js + dist/app.service.js]
```

하지만 빌드 결과물인 `dist`에는 JavaScript를 실행하는 Node.js 자체가 포함되어 있지 않다.

따라서 빌드 결과물을 서버에 전달하더라도 Node.js가 별도로 필요하다.

```bash
node dist/main.js
```

빌드가 성공했다는 것은 애플리케이션의 빌드 과정이 정상적으로 완료되었다는 의미이지, 운영 서버에서 정상적으로 실행된다는 의미는 아니다.

## 3. Artifact 기반 배포

운영 서버 A는 필요한 Node.js 실행 환경을 호스트에서 제공할 수 있었다.

따라서 Docker를 사용하지 않고 빌드 결과물을 전달하는 방식을 선택했다.

```text
[GitHub-hosted Runner] --npm ci / 빌드 / 압축--> [GitHub Actions Artifact]
[운영 서버 Self-hosted Runner] --Artifact 다운로드--> [GitHub Actions Artifact]
[운영 서버 Self-hosted Runner] --압축 해제 / 의존성 설치 / 파일 배포--> [운영 서버]
[운영 서버 Self-hosted Runner] --서비스 재시작--> [systemd]
```

Artifact에는 다음과 같은 파일을 포함했다.

```text
app.tar.gz
├── dist/
├── package.json
└── package-lock.json
```

운영 서버에서는 해당 Artifact를 다운로드하고 운영에 필요한 의존성을 설치한다.

```bash
npm ci --omit=dev
```

TypeScript 컴파일은 GitHub-hosted Runner에서 진행하고, 운영 서버에서는 빌드된 JavaScript와 실행에 필요한 패키지를 사용한다.

### systemd는 왜 필요한가?

운영 서버에서 다음 명령어를 직접 실행하면 NestJS가 실행된다.

```bash
node dist/main.js
```

하지만 운영 환경에서는 단순히 프로그램을 실행하는 것만으로는 부족하다.

프로그램이 비정상적으로 종료되거나 서버가 재부팅되는 경우, 신규 코드가 배포되는 경우 등을 고려해야 한다.

이를 관리하기 위해 Linux의 systemd를 사용했다.

```text
Linux 운영 서버
  [systemd] --ExecStart: node dist/main.js--> [Node.js 프로세스]
  [Node.js 프로세스 내부] --NestJS 초기화--> [:3000에서 HTTP 요청 대기]
  [systemd] --종료·재시작·상태 관리--> [Node.js 프로세스]
```

이 구성에서 NestJS는 별도의 OS 프로세스가 아니라 Node.js 프로세스 내부에서 실행된다.

다음은 systemd의 역할을 설명하기 위한 설정 예시다.

```ini
[Service]
WorkingDirectory=/opt/my-app
ExecStart=/usr/bin/node dist/main.js

Restart=on-failure
RestartSec=5
```

`ExecStart`는 실행할 프로그램을 지정하고, `Restart`는 프로세스가 비정상적으로 종료되었을 때의 재시작 정책을 지정한다.

서버 재부팅 시 서비스를 자동으로 시작하도록 설정할 수도 있다.

신규 버전을 배포할 때는 기존 프로세스를 종료하고 신규 파일을 적용한 후 systemd를 통해 다시 실행한다.

파일만 교체한다고 이미 실행 중인 Node.js 프로세스가 자동으로 신규 코드로 변경되는 것은 아니기 때문이다.

여기서 GitHub Actions와 systemd의 역할을 구분할 수 있었다.

GitHub Actions는 애플리케이션을 배포하고 자신의 작업을 종료한다. 이후에는 systemd가 Node.js 프로세스를 관리한다.

## 4. Node.js와 GLIBC의 의존 관계

운영 서버 B에서는 Node.js의 실행 환경 호환성 문제가 있었다.

해당 서버는 Amazon Linux 2를 사용하고 있었고, GLIBC 버전은 2.26이었다.

하지만 사용하려는 Node.js 22의 공식 Linux x64 바이너리는 GLIBC 2.28 이상을 요구한다.

처음에는 GitHub Actions에서 정상적으로 빌드하면 운영 서버에서도 실행할 수 있지 않을까 생각했다.

하지만 NestJS와 Node.js, 운영체제 사이에는 다음과 같은 의존 관계가 존재한다.

```text
[NestJS] --JavaScript 실행--> [Node.js]
[Node.js] --시스템 라이브러리 사용--> [GLIBC]
[GLIBC] --시스템 호출 인터페이스--> [Linux Kernel]
```

NestJS를 실행하려면 Node.js가 필요하고, Node.js 자체도 실행되기 위해 운영체제의 시스템 라이브러리가 필요하다.

GLIBC는 메모리 할당, 파일 입출력 등 프로그램이 사용하는 여러 시스템 기능에 대한 인터페이스를 제공하는 C 표준 라이브러리 구현체다.

빌드 환경과 운영 환경을 비교하면 다음과 같다.

```text
[GitHub Actions] --Node.js 22 + 호환 GLIBC--> [NestJS 빌드 성공]
[운영 서버] --Node.js 22 + GLIBC 2.26--> X [Node.js 실행 불가]
```

이 경우에는 NestJS 코드의 문제가 아니라 NestJS를 실행해야 하는 Node.js 자체가 실행될 수 없는 상황이다.

GitHub Actions에서 정상적으로 빌드한 `dist`를 전달하더라도 운영 서버의 실행 환경 문제는 해결되지 않는다.

실제로 해당 서버에서는 GitHub Actions Self-hosted Runner의 최신 Node.js 런타임과 기존 GLIBC 사이의 호환성 문제도 고려해야 했다.

## 5. GLIBC를 업그레이드하지 않고 Docker를 선택한 이유

호환성 문제를 해결하기 위해 운영 서버의 GLIBC를 변경하는 방법도 생각할 수 있다.

하지만 기존 서버에는 Tomcat을 비롯한 여러 운영 서비스가 실행 중이었다.

GLIBC는 특정 애플리케이션에서만 사용하는 라이브러리가 아니라 호스트의 여러 프로그램이 의존하는 시스템 라이브러리이기 때문에 변경에 따른 영향 범위가 클 수 있다.

따라서 기존 호스트의 실행 환경을 변경하기보다 Docker를 사용하여 신규 애플리케이션의 실행 환경을 분리했다.

```text
[Amazon Linux 2] --기존 운영 환경--> [Tomcat 등] --사용--> [호스트 GLIBC 2.26]
[Amazon Linux 2] --Docker Container--> [NestJS / Node.js 22] --사용--> [컨테이너 GLIBC 2.36]
[호스트 GLIBC 2.26] --공유--> [Linux Kernel]
[컨테이너 GLIBC 2.36] --공유--> [Linux Kernel]
```

Docker 컨테이너는 호스트의 Linux 커널을 공유하지만 사용자 공간의 실행 환경과 시스템 라이브러리는 별도로 구성할 수 있다.

Node.js 22와 호환되는 Debian Bookworm 기반의 이미지를 사용하면 호스트의 GLIBC를 변경하지 않고도 컨테이너 내부에서 Node.js를 실행할 수 있다.

실제 Dockerfile에서도 빌드 단계와 실행 단계를 구분했다.

```dockerfile
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

USER node

CMD ["node", "dist/main.js"]
```

빌드 단계에서는 애플리케이션을 컴파일하고, 실행 단계에서는 빌드 결과물과 실행에 필요한 의존성을 구성한다.

이렇게 생성된 이미지에는 NestJS뿐만 아니라 Node.js와 필요한 시스템 라이브러리도 포함되어 있다.

다만 Docker가 모든 OS 호환성 문제를 해결해 주는 것은 아니다. 호스트 커널과 CPU 아키텍처 등의 호환성은 여전히 고려해야 한다.

## 6. Docker Image 기반 배포

Docker를 사용하는 운영 서버에서는 다음과 같은 배포 흐름을 구성했다.

```text
[GitHub-hosted Runner] --Docker Build--> [Docker Image]
[Docker Image] --포함--> [NestJS 빌드 결과물 / node_modules / Node.js 22 / 시스템 라이브러리]
[GitHub-hosted Runner] --Image Push--> [GHCR]
[운영 서버 Self-hosted Runner] --Docker Pull--> [GHCR]
[운영 서버 Self-hosted Runner] --Docker Compose 실행--> [Docker Container]
```

Artifact 방식에서는 운영 서버에서 Node.js와 npm 의존성을 관리했다.

Docker 방식에서는 애플리케이션 실행에 필요한 환경을 이미지에 구성하고 운영 서버에서는 해당 이미지를 실행한다.

실행할 애플리케이션의 버전과 실행 환경의 버전을 함께 관리할 수 있다는 차이가 있다.

프로세스 관리 방식도 달라졌다.

```text
Artifact 방식: [systemd] --프로세스 관리--> [Node.js] --실행--> [NestJS]
Docker 방식: [Docker Engine] --컨테이너 관리--> [Docker Container]
[Docker Container] --포함--> [Node.js / NestJS]
```

Docker에서는 컨테이너의 실행, 종료, 재시작 정책을 관리한다.

GitHub Actions는 두 방식 모두 배포 작업만 담당하며 실제 운영 서비스의 실행을 지속해서 관리하는 주체는 아니다.

## 7. 프론트엔드 배포 방식의 차이

프론트엔드도 두 고객사의 기존 인프라에 따라 다르게 구성했다.

운영 서버 A에는 이미 Tomcat이 실행되고 있었다. 따라서 React 빌드 결과물을 기존 Tomcat의 서비스 경로에 배포했다.

```text
[React 소스코드] --npm run build--> [dist/]
[dist/] --Artifact 전달--> [기존 Tomcat] --정적 파일 제공--> [브라우저]
```

운영 서버 B에서는 React 빌드 결과물을 Nginx 이미지에 포함하여 배포했다.

```text
[React 소스코드] --Docker Build--> [Nginx Image]
[Nginx Image] --React 정적 파일 포함--> [Docker Container]
[Docker Container] --정적 파일 제공--> [브라우저]
```

React의 빌드에는 Node.js가 필요하지만 일반적인 SPA 정적 파일을 제공하는 운영 서버에는 Node.js가 반드시 필요한 것은 아니다.

빌드된 HTML, CSS, JavaScript 파일은 Tomcat이나 Nginx에서 제공하고, 실제 React 코드는 사용자의 브라우저에서 실행된다.

이 역시 빌드 환경과 실행 환경을 구분해야 하는 사례였다.

## 8. 두 배포 방식 비교

| 구분 | Artifact | Docker Image |
|---|---|---|
| 전달 대상 | 빌드 결과물 | 애플리케이션과 사용자 공간 실행 환경 |
| Node.js | 호스트에서 관리 | 이미지에서 관리 |
| npm 실행 의존성 | 운영 서버에서 설치 | 이미지에 포함 |
| GLIBC | 호스트 라이브러리 사용 | 이미지의 라이브러리 사용 |
| Linux Kernel | 호스트 사용 | 호스트와 공유 |
| 프로세스 관리 | systemd | Docker |
| 실행 환경 변경 | 서버 환경 변경 고려 | 이미지 재구성 |
| 배포 용량 | 상대적으로 작음 | 상대적으로 큼 |
| 실행 환경 재현성 | 별도 환경 관리 필요 | 이미지 단위 관리 |

### 배포 시퀀스 다이어그램

두 방식 모두 GitHub Actions가 배포를 마친 뒤에는 운영 서버의 프로세스 관리 주체가 애플리케이션을 계속 실행한다.

#### Artifact 방식

```text
GitHub-hosted Runner     Actions Artifact     Self-hosted Runner       systemd
         │                       │                      │                   │
         │ npm ci, 빌드, 압축     │                      │                   │
         │ app.tar.gz 업로드 ────>│                      │                   │
         │                       │<── Artifact 다운로드 ┤                   │
         │                       ├── app.tar.gz ────────>│                   │
         │                       │                      │ 압축 해제, 운영 의존성 설치
         │                       │                      │ 서비스 재시작 ───>│
         │                       │                      │<── Node.js 실행 ─┤
```

#### Docker Image 방식

```text
GitHub-hosted Runner           GHCR             Self-hosted Runner       Docker Engine
         │                      │                       │                      │
         │ Docker Image 빌드    │                       │                      │
         │ Image Push ─────────>│                       │                      │
         │                      │<──── Image Pull ───────┤                      │
         │                      ├──── 배포 이미지 ──────>│                      │
         │                      │                       │ Docker Compose 실행 ─>│
         │                      │                       │<─ NestJS 컨테이너 시작 ┤
```

Docker Image도 넓은 의미에서는 빌드 산출물인 Artifact에 해당한다.

이번 비교에서는 애플리케이션 파일을 압축하여 전달하는 방식과 컨테이너 이미지를 전달하는 방식을 구분하기 위해 두 용어를 사용했다.

## 9. 배포 전략을 선택하는 기준

Docker가 무조건 더 좋은 배포 방식이라고 생각하지는 않는다.

운영 서버가 애플리케이션에 필요한 실행 환경을 이미 제공하고 있고 기존 인프라를 활용할 수 있다면 Artifact 기반 배포도 합리적인 선택이다.

반면 호스트 환경과 애플리케이션의 의존성이 충돌하거나 서비스별 실행 환경을 독립적으로 관리해야 한다면 Docker를 고려할 수 있다.

앞으로 배포 방식을 설계할 때는 다음을 먼저 확인하려고 한다.

- 운영 서버의 OS, 커널, CPU 아키텍처
- 애플리케이션 런타임과 시스템 라이브러리의 호환성
- 기존 운영 서비스에 대한 변경 영향 범위
- 빌드 환경과 실행 환경의 차이
- 서비스의 시작, 종료, 재시작 정책
- 배포 실패 시 복구 방법
- 서버의 CPU, 메모리, 디스크 사용량

이번 작업을 통해 CI/CD를 구축한다는 것은 단순히 소스코드를 빌드하고 서버에 전달하는 것이 아니라, 애플리케이션이 실행되는 환경과 의존성을 어디에서 관리하고 누가 실행된 프로세스를 책임질 것인지 결정하는 과정이라는 것을 알게 되었다.
