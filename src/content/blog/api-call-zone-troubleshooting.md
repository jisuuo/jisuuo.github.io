---
title: 'API 호출 장애를 zone별로 확인하는 법'
description: 'API 호출 경로를 Untrust Zone, DMZ, Trust Zone으로 나누어 구성 요소의 책임과 장애 가능성, 증상별 조사 범위를 정리했다.'
pubDate: 2026-12-01
tags: ['network', 'architecture', 'troubleshooting']
topic: 'cs/network'
---

## 1. API 호출이 실패하면 어디를 확인해야 할까?

외부 시스템과 API를 연동할 때 소프트웨어의 구현에 문제가 없더라도 통신에 실패하는 경우가 있다.

하나의 API 요청이 전달되기까지 하드웨어, 운영체제, 네트워크, 소프트웨어 등 여러 구성 요소가 관여하기 때문이다.

## 2. API 호출 경로와 장애 발생 지점

```mermaid
flowchart TD
    subgraph U["Untrust Zone"]
        A["API Client"]
        A1["DNS 해석 실패<br/>잘못된 URL"]
        A -.- A1
    end

    B["Firewall / NAT"]
    B1["IP 및 Port 차단<br/>DNAT / SNAT 오류<br/>라우팅 경로 누락"]
    B -.- B1

    subgraph D["DMZ"]
        C["Nginx"]
        C1["TLS 인증서 오류<br/>WAF 정책 차단<br/>Upstream 연결 실패"]
        C -.- C1
    end

    E["내부 Firewall"]
    E1["WAS Port 차단<br/>응답 트래픽 차단"]
    E -.- E1

    subgraph T["Trust Zone"]
        F["NIC / OS Kernel"]
        F1["패킷 손실<br/>Socket 자원 부족"]

        G["WAS / Tomcat"]
        G1["스레드 고갈<br/>Handler 매핑 오류<br/>외부 API 응답 지연"]

        H[("Database")]
        H1["Connection Pool 부족<br/>쿼리 지연 및 Lock"]

        F --> G --> H
        F -.- F1
        G -.- G1
        H -.- H1
    end

    A --> B --> C --> E --> F

    classDef failure fill:#fef2f2,stroke:#dc2626,color:#333
    class A1,B1,C1,E1,F1,G1,H1 failure
```

## 3. 구성 요소의 책임과 장애 가능성

| 영역 | 구성 요소 | 책임 | 장애 발생 가능성 |
|---|---|---|---|
| Network | DNS | 이름 해석 | 잘못된 IP 반환 |
| Network | Routing | 전달 경로 결정 | 경로 누락 |
| Network | Firewall | 접근 제어 | 통신 차단 |
| Network | NAT | 주소 변환 | 매핑 오류 |
| Hardware | NIC | 네트워크 데이터 송수신 | 패킷 손실 |
| OS | Kernel / Socket | TCP 연결 및 데이터 관리 | 연결 자원 부족 |
| Software | Nginx | HTTP 요청 전달 | Upstream 연결 실패 |
| Software | WAS | 요청 및 비즈니스 로직 처리 | 스레드 고갈, 예외 |
| Software | DB | 데이터 조회 및 저장 | 쿼리 지연, Lock |

어떤 구성 요소가 어떤 책임을 수행하며, 해당 책임을 수행하지 못했을 때 소프트웨어에 어떤 문제가 발생하는지를 이해하는 것이 중요하다.

## 4. 장애 분석 시 고려해야 할 사항

### Firewall에서 허용했는데 통신에 실패한다면?

Firewall, NAT, Routing은 서로 다른 책임을 가진다.

- Firewall: 통신을 허용할 것인가?
- NAT: 어떤 주소로 변환할 것인가?
- Routing: 어떤 경로로 전달할 것인가?

방화벽에서 통신을 허용하더라도 주소 변환이나 라우팅 경로에 문제가 있다면 목적지에 도달하지 못할 수 있다.

### 외부 API를 호출했는데 응답을 받지 못한다면?

Stateful Firewall은 기존 연결의 응답과 신규 연결을 구분한다. Stateful NAT는 주소 변환 정보를 기반으로 응답 패킷에 역방향 주소 변환을 적용한다.

따라서 요청 경로뿐만 아니라 응답 경로와 연결 추적 정보도 확인해야 한다.

AWS 환경에서도 Security Group의 Stateful 특성과 NACL의 Stateless 특성을 구분하여 접근 정책을 검토해야 한다.

### 서버에 요청이 도달했는데 처리되지 않는다면?

OS Kernel은 TCP 연결을 식별하고 데이터를 해당 Socket의 수신 버퍼에 저장한다. Tomcat은 Socket API를 통해 데이터를 읽고 HTTP 메시지를 처리한다.

애플리케이션은 운영체제의 통신 기능을 추상화하여 사용하지만, 운영체제의 자원 한계로부터 완전히 독립적이지는 않다.

따라서 소프트웨어의 구현에 문제가 없더라도 Socket 자원 부족이나 WAS 스레드 고갈 등의 문제가 발생할 수 있다.

## 5. 증상을 기반으로 장애 범위 좁히기

| 증상 | 우선 조사 대상 |
|---|---|
| DNS Failure | DNS 설정 |
| Connection Timeout | Firewall, NAT, Routing |
| Connection Refused | Listening Port, 거부 정책 |
| TLS Error | 인증서, TLS 설정 |
| HTTP 403 | WAF, 접근 제어 정책 |
| HTTP 502 / 504 | Proxy와 WAS 간 통신 |
| HTTP 500 | 애플리케이션 내부 처리 |
| Read Timeout | 응답 경로, WAS, DB, 외부 API |

오류 메시지는 장애 원인을 확정하는 근거가 아니라 가설을 세우기 위한 단서다.

패킷 캡처, 방화벽 로그, 운영체제 지표, 애플리케이션 로그를 활용하여 요청이 어디까지 전달되었는지 확인하고 조사 범위를 좁혀야 한다.
