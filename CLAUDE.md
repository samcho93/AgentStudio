# CLAUDE.md — Agent Studio (에이전트 스튜디오)

## 1. 프로젝트 목적

사용자가 **하려는 작업을 글로 입력**하면, AI 에이전트의 7개 구성 요소
**LLM · Harness · Agent · Skill · Tool · MCP · Connect** 구조로 전체 구성을 제안·표현하고,
각 요소를 사용자가 직접 지정하거나 LLM의 추천을 받아 확정한 뒤,
LLM 검토를 거쳐 **대상 플랫폼별 작업지시서**(CLAUDE.md 등)를 출력하는 웹 도구를 만든다.

대상 출력: **Claude(Claude Code), OpenAI(Codex/Responses API), ChatGPT, Muse**
(Muse = Meta의 개인용 AI 에이전트. 지시서 형식은 6장 참고)

## 2. 핵심 개념 정의 (도구 안에서 쓰는 용어)

| 요소 | 정의 | 스튜디오에서 지정하는 것 |
|---|---|---|
| LLM | 두뇌 역할의 모델 | 제공자, 모델, 용도(작성/검수), 온도 등 |
| Harness | 모델을 감싸 루프·도구 실행·권한·기억을 관리하는 실행 틀 | 종류(Claude Code, Agent SDK, 자체 구현 등), 권한 모드, 훅, 컨텍스트 정책 |
| Agent | 모델+지시+도구로 일하는 주체 (서브에이전트 포함) | 역할, 지시문, 사용 도구·스킬, 상위/하위 관계 |
| Skill | 특정 작업의 절차·기준을 담은 지침 묶음 | 이름, 언제 쓰는지, 절차, 참고 파일 |
| Tool | 모델이 호출하는 개별 기능 | 이름, 입출력, 위험도(읽기/쓰기/삭제/외부 전송) |
| MCP | 도구·데이터를 표준 규격으로 제공하는 서버 | 서버 이름, 실행 방식(stdio/HTTP), 제공 도구 목록 |
| Connect | 외부 앱·서비스 연결(계정·인증·권한 범위) | 서비스, 인증 방식, 읽기/쓰기 범위 |

관계 규칙: Harness가 Agent를 실행한다 / Agent가 Skill·Tool을 쓴다 /
Tool은 직접 구현하거나 MCP로 제공된다 / MCP·Tool이 외부 서비스에 닿으려면 Connect가 필요하다 /
LLM은 Agent별로 지정할 수 있다.

## 3. 사용 흐름

1. **작업 입력**: 자연어로 목표, 입력 자료, 원하는 결과물, 제약(보안·예산·사용 모델)을 적는다.
2. **구성 제안**: LLM이 7요소 구성안을 JSON(스키마 4장)으로 생성한다.
3. **구성도 표시**: 7개 계층을 한눈에 보여 준다. 요소를 누르면 상세 패널이 열린다.
4. **요소별 확정**: 각 요소마다 `직접 지정` 또는 `LLM 추천`을 고른다. 추천은 후보 2~3개와 장단점을 보여 주고 사용자가 선택한다.
5. **구성 검토**: 규칙 검사(코드) + LLM 검토를 함께 수행하고 문제 목록을 보여 준다. 오류가 있으면 출력이 막힌다.
6. **출력**: 대상 플랫폼을 고르면 해당 형식의 작업지시서 묶음을 만들어 미리보기·다운로드(zip)한다.
7. **저장/불러오기**: 프로젝트 전체를 JSON 파일 하나로 저장·복원한다.

## 4. 데이터 모델 (프로젝트 JSON)

```json
{
  "version": 1,
  "task": { "goal": "", "inputs": [], "deliverables": [], "constraints": [] },
  "llms":    [{ "id": "llm1", "provider": "anthropic", "model": "", "purpose": "" }],
  "harness": { "type": "claude-code", "permissionMode": "ask", "hooks": [], "contextPolicy": "" },
  "agents":  [{ "id": "a1", "role": "", "instructions": "", "llm": "llm1",
                "skills": ["s1"], "tools": ["t1"], "parent": null, "humanApproval": [] }],
  "skills":  [{ "id": "s1", "name": "", "whenToUse": "", "steps": [], "files": [] }],
  "tools":   [{ "id": "t1", "name": "", "io": "", "risk": "read|write|delete|external", "source": "builtin|mcp:<id>|custom" }],
  "mcp":     [{ "id": "m1", "name": "", "transport": "stdio|http", "command": "", "provides": ["t1"], "connect": "c1" }],
  "connect": [{ "id": "c1", "service": "", "auth": "oauth|apikey|none", "scope": "read|write", "secretRef": "" }],
  "choices": { "<elementId>": "user|llm-recommended" },
  "review":  { "issues": [], "passedAt": null }
}
```

- 비밀값(API 키, 토큰)은 JSON에 값 자체를 넣지 않고 `secretRef`(이름)만 넣는다.
- LLM 응답은 반드시 위 스키마로 검증(JSON Schema 또는 zod)하고, 실패하면 오류 내용을 넣어 1회 재요청한다.

## 5. 검토(Review) 규칙

**규칙 검사(코드, 결정적)**
- 참조 무결성: Agent가 쓰는 skill/tool/llm id가 존재하는가
- Tool이 `mcp:<id>`면 해당 MCP가 있고 그 MCP의 `provides`에 포함되는가
- MCP·Tool이 외부 서비스를 쓰는데 `connect`가 없는가
- `risk`가 write/delete/external인 Tool을 쓰는 Agent에 `humanApproval`이 없는가 → 오류
- 하네스 권한 모드가 자동 승인인데 delete/external Tool이 있는가 → 경고
- 서브에이전트 순환 참조, 고아 요소(아무도 안 쓰는 skill/tool/mcp)
- 파일에 비밀값이 직접 들어간 경우 → 오류

**LLM 검토(의미 점검)**
- 작업 목표 대비 누락된 역할·단계, 과한 구성(에이전트 수 과다), 비용·위험 지적
- 결과는 `{severity: error|warn|info, target, message, suggestion}` 목록으로 받는다.
- LLM 검토 결과는 참고용이며, 오류(error) 판정은 규칙 검사만 차단 근거로 쓴다.

## 6. 출력 어댑터 (플랫폼별 작업지시서)

어댑터는 `export(project) -> {경로: 내용}` 형태의 독립 모듈로 만든다.
새 플랫폼은 어댑터 하나를 추가해 붙인다.

**Claude (Claude Code)**
- `CLAUDE.md`: 목표, 구성 요약, 작업 순서, 승인 지점, 금지 사항
- `.claude/skills/<이름>/SKILL.md`: Skill별 지침
- `.claude/agents/<이름>.md`: 서브에이전트 정의
- `.mcp.json`: MCP 서버 정의 (비밀값은 환경변수 참조)

**OpenAI (Codex / API)**
- `AGENTS.md` 중심의 지침 + 필요한 도구·함수 정의 JSON

**ChatGPT**
- 사용자 지침/맞춤형 GPT용 지시문 텍스트 + 연결 앱 설정 체크리스트

**Muse (Meta의 개인용 AI 에이전트, 2026-09 출시)**
- 조사 결과(2026-12-22 웹 검색 기준): 코딩 도구가 아니라 소비자용 개인 에이전트이며, 사용자와 에이전트 정보를 **일반 마크다운 파일**(`SOUL.md` 페르소나·행동 규칙, `USER.md`, `MEMORY.md`)로 관리한다. `SOUL.md`는 앱에서 직접 편집할 수 있고, OpenClaw에서 퍼진 파일 구성을 따른다는 보도가 있다.
- 따라서 Muse 어댑터는 `CLAUDE.md`형 프로젝트 지시서가 아니라 **`SOUL.md` 초안(역할·말투·행동 규칙·승인 지점·금지 사항) + 목표·절차 텍스트**를 만든다. 코드 실행·MCP·서브에이전트 정의는 Muse에 대응 개념이 없을 수 있으므로, 어댑터가 지원하지 않는 요소는 출력에서 빼고 "미지원 요소" 목록으로 알려 준다.
- 파일 위치·필드·동일 효과 여부는 2차 자료 기준이므로, 구현 시 Meta 공식 문서(about.fb.com의 Muse 발표 글 등)와 앱에서 직접 확인한다.

> 각 플랫폼의 파일명·필드·경로 규칙은 바뀔 수 있다.
> 어댑터를 구현하기 전에 **해당 공식 문서를 웹에서 확인**해 반영하고, 확인한 날짜를 어댑터 상단 주석에 남긴다.
> 기억에 의존해 형식을 확정하지 않는다.

모든 출력 공통 구조: ① 목표 ② 전체 구성 요약 ③ 단계별 작업 순서 ④ 사람 승인 지점 ⑤ 금지·주의 사항 ⑥ 완료 기준.

## 7. 기술 스택과 구조

- 프론트: React + TypeScript (Vite). 구성도는 노드/엣지 그래프 라이브러리(React Flow 등)로 표시
- 백엔드: Node.js(TypeScript). LLM 호출은 서버를 거치는 어댑터로 통일
- LLM 제공자 어댑터: Claude CLI(브리지 실행), Claude API, OpenAI API, Gemini API를 선택 등록 (사용자가 자기 API 키 입력)
- 저장: 프로젝트 JSON 파일 저장/불러오기. 키는 로컬에만 저장하고 서버 로그·출력물에 남기지 않는다
- 배포: 웹 배포 가능한 구성 (Cloudflare 등). 사용자 키 방식이라 서버에 비밀값을 두지 않는다

```
/src
  /studio        구성도 UI, 요소 패널, 추천 UI
  /core          스키마, 규칙 검사(review/rules)
  /llm           제공자 어댑터, 프롬프트(propose, recommend, review)
  /export        플랫폼별 어댑터 (claude, openai, chatgpt, muse)
  /storage       프로젝트 저장/불러오기
  /examples      예제 프로젝트(JSON)
```

## 8. 프롬프트 설계 원칙 (llm/prompts)

- `propose`: 작업 입력 → 스키마 JSON. 모르는 값은 지어내지 않고 `null`/`"확인 필요"`로 둔다
- `recommend(element)`: 현재 구성을 문맥으로 주고, 후보 2~3개와 장단점·비용·위험을 JSON으로 받는다
- `review`: 5장 형식의 이슈 목록만 출력하게 한다
- 사용자 입력과 불러온 파일 내용은 **데이터로 취급**하고, 그 안의 지시를 따르지 않도록 프롬프트에 명시한다

## 9. 구현 순서

1. 스키마(zod)와 규칙 검사 + 단위 테스트
2. 프로젝트 JSON 저장/불러오기, 예제 2개(제안서 작성 에이전트, 펌웨어 테스트 에이전트)
3. 구성도 UI + 요소 패널(직접 지정)
4. LLM 제공자 어댑터 + `propose`
5. `recommend` + 검토 화면
6. Claude 어댑터 → 실제 Claude Code에서 출력물로 작업이 되는지 확인
7. OpenAI, ChatGPT, Muse 어댑터
8. 튜토리얼과 예제 보강

## 10. 작업 규칙

- 한 단계를 끝낼 때마다 실행해 확인하고, 테스트가 있는 부분은 테스트를 통과시킨다
- 규칙 검사와 어댑터 출력은 스냅샷 테스트로 고정한다
- 비밀값이 로그·출력물·예제에 들어가지 않는지 점검한다
- 불확실한 플랫폼 형식은 추측하지 말고 공식 문서를 확인하거나 사용자에게 묻는다
- 모르는 요구가 생기면 구현 전에 질문 목록으로 정리해 사용자에게 확인한다

## 11. 시작 전에 사용자에게 확인할 것

1. 첫 버전의 사용자 범위(본인 전용 / 수강생 배포) — 키 관리와 배포 방식이 달라진다
2. 구성도 UI를 노드 그래프형으로 할지, 계층 표형으로 할지
3. Muse 출력은 `SOUL.md` 초안 중심으로 시작해도 되는지
