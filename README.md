# 에이전트 스튜디오

작업을 입력하면 LLM · Harness · Agent · Skill · Tool · MCP · Connect 구성을 만들고, 검토한 뒤
Claude / OpenAI / ChatGPT / Muse용 작업지시서로 내보내는 웹 도구입니다. (`CLAUDE.md`가 구현 명세)

## 실행
```
npm install
npm run dev      # 개발 서버
npm test         # 규칙 검사·출력 어댑터 테스트
npm run build    # dist/ 생성 (정적 배포 가능: Cloudflare Pages, GitHub Pages 등)
```

## 사용 순서
1. 우상단 `LLM 설정`에서 제공자(Claude/OpenAI/Gemini), 모델, API 키 입력
2. 작업 목표·입력 자료·결과물·제약 입력 → `LLM으로 구성 제안` (LLM 없이 예제/직접 추가도 가능)
3. 구성도에서 요소를 눌러 직접 지정하거나 `LLM 추천 받기`
4. 규칙 검사가 오류 없음이어야 출력 가능. `LLM 검토 받기`는 참고용
5. 플랫폼 탭을 고르고 `zip으로 내려받기`

## 구현 범위와 CLAUDE.md와 다른 점
- 백엔드 없이 **브라우저에서 제공자 API를 직접 호출**합니다(키는 내 브라우저에만, 정적 배포 가능). Claude CLI 브리지는 서버가 필요해 이번 버전에서 제외했습니다.
- 구성도는 7개 계층 열 + 카드 형태입니다(노드 연결선 대신 카드의 관계 문구로 표시).
- 스킬/에이전트 폴더명은 영문 이름에서 만들고, 한글 이름이면 `skill-<id>`로 만듭니다. 영문 이름을 쓰면 폴더명이 읽기 쉬워집니다.

## 확인이 필요한 부분
- 플랫폼별 파일 형식(Claude Code의 skills/agents/.mcp.json 필드, OpenAI tools 정의, ChatGPT 지시문 한도, Muse의 SOUL.md 구조)은 작성 시점의 지식·2차 자료 기준입니다. 각 어댑터 상단 주석에 근거를 적어 두었으니 공식 문서로 확인한 뒤 `src/export/*.ts`를 맞추세요.
- 실제 LLM 호출(제안·추천·검토)은 가짜 응답으로 흐름만 확인했고, 실제 키로는 아직 시험하지 않았습니다.
