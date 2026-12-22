import type { Issue, Project } from './schema';

const RISKY = new Set(['write', 'delete', 'external']);

// 비밀값처럼 보이는 문자열 패턴 (값 자체는 프로젝트에 넣지 않고 secretRef 이름만 쓴다)
const SECRET_PATTERNS: [RegExp, string][] = [
  [/sk-ant-[A-Za-z0-9_-]{10,}/, 'Anthropic API 키'],
  [/sk-[A-Za-z0-9_-]{20,}/, 'OpenAI 형식 API 키'],
  [/AIza[0-9A-Za-z_-]{30,}/, 'Google API 키'],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub 토큰'],
  [/Bearer\s+[A-Za-z0-9._-]{20,}/, 'Bearer 토큰'],
];

/** 결정적 규칙 검사. severity가 error인 항목이 하나라도 있으면 출력이 막힌다. */
export function checkProject(p: Project): Issue[] {
  const out: Issue[] = [];
  const add = (
    severity: Issue['severity'],
    target: string,
    message: string,
    suggestion = '',
  ) => out.push({ severity, target, message, suggestion });

  const llmIds = new Set(p.llms.map((x) => x.id));
  const skillIds = new Set(p.skills.map((x) => x.id));
  const toolById = new Map(p.tools.map((x) => [x.id, x]));
  const mcpById = new Map(p.mcp.map((x) => [x.id, x]));
  const connectIds = new Set(p.connect.map((x) => x.id));
  const agentIds = new Set(p.agents.map((x) => x.id));

  // 기본 구성
  if (!p.task.goal.trim()) add('error', 'task', '작업 목표가 비어 있습니다.', '무엇을 만들거나 처리할지 한 문장으로 적으세요.');
  if (p.llms.length === 0) add('error', 'llms', 'LLM이 하나도 지정되지 않았습니다.', 'LLM을 하나 이상 추가하세요.');
  if (p.agents.length === 0) add('error', 'agents', '에이전트가 하나도 없습니다.', '작업을 수행할 에이전트를 추가하세요.');
  if (!p.harness.type.trim()) add('warn', 'harness', '하네스 종류가 비어 있습니다.', '예: Claude Code, Agent SDK, 자체 구현');
  if (p.agents.length > 5) add('warn', 'agents', `에이전트가 ${p.agents.length}개로 많습니다.`, '처음에는 1개 + 필요한 서브에이전트 정도로 시작하는 편이 관리하기 쉽습니다.');

  // 참조 무결성
  for (const a of p.agents) {
    const t = `agents:${a.id}`;
    if (!a.instructions.trim()) add('warn', t, `에이전트 '${a.role || a.id}'에 지시문이 없습니다.`, '역할과 판단 기준을 적어 주세요.');
    if (a.llm && !llmIds.has(a.llm)) add('error', t, `존재하지 않는 LLM(${a.llm})을 참조합니다.`);
    if (!a.llm && p.llms.length > 0) add('warn', t, `에이전트 '${a.role || a.id}'에 LLM이 지정되지 않았습니다.`);
    for (const s of a.skills) if (!skillIds.has(s)) add('error', t, `존재하지 않는 스킬(${s})을 참조합니다.`);
    for (const x of a.tools) if (!toolById.has(x)) add('error', t, `존재하지 않는 도구(${x})를 참조합니다.`);
    if (a.parent && !agentIds.has(a.parent)) add('error', t, `존재하지 않는 상위 에이전트(${a.parent})를 참조합니다.`);
  }

  // 상위-하위 순환
  const parentOf = new Map(p.agents.map((a) => [a.id, a.parent]));
  for (const a of p.agents) {
    const seen = new Set<string>([a.id]);
    let cur = a.parent;
    while (cur) {
      if (seen.has(cur)) {
        add('error', `agents:${a.id}`, '상위 에이전트 관계가 순환합니다.', '상위 지정을 끊어 주세요.');
        break;
      }
      seen.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
  }

  // 도구 ↔ MCP ↔ 연결
  for (const tool of p.tools) {
    const t = `tools:${tool.id}`;
    const m = /^mcp:(.+)$/.exec(tool.source);
    if (m) {
      const mcp = mcpById.get(m[1]);
      if (!mcp) add('error', t, `출처 MCP(${m[1]})가 없습니다.`);
      else {
        if (!mcp.provides.includes(tool.id)) add('error', t, `MCP '${mcp.name || mcp.id}'의 제공 도구 목록에 이 도구가 없습니다.`, 'MCP의 provides에 도구 id를 추가하세요.');
        if (tool.risk === 'external' && !mcp.connect) add('error', t, '외부로 전송하는 도구인데 MCP에 연결(Connect)이 없습니다.', '연결 정보(인증 방식·권한 범위)를 추가하세요.');
      }
    } else if (tool.risk === 'external') {
      add('warn', t, '외부 전송 도구입니다. 연결 정보와 승인 절차를 확인하세요.');
    }
  }
  for (const mcp of p.mcp) {
    const t = `mcp:${mcp.id}`;
    if (mcp.connect && !connectIds.has(mcp.connect)) add('error', t, `존재하지 않는 연결(${mcp.connect})을 참조합니다.`);
    for (const tid of mcp.provides) if (!toolById.has(tid)) add('error', t, `제공 도구(${tid})가 도구 목록에 없습니다.`);
    if (!mcp.command.trim()) add('warn', t, `MCP '${mcp.name || mcp.id}'의 실행 명령 또는 주소가 비어 있습니다.`);
    if (mcp.transport === 'http' && !mcp.connect) add('warn', t, '원격(HTTP) MCP인데 연결 정보가 없습니다.', '인증이 필요하면 연결을 추가하세요.');
  }
  for (const c of p.connect) {
    if (c.auth !== 'none' && !c.secretRef.trim()) add('warn', `connect:${c.id}`, `연결 '${c.service || c.id}'에 비밀값 이름(secretRef)이 없습니다.`, '환경변수 이름을 적어 두세요. 값 자체는 넣지 않습니다.');
  }

  // 위험 도구에는 사람 승인
  for (const a of p.agents) {
    for (const tid of a.tools) {
      const tool = toolById.get(tid);
      if (!tool || !RISKY.has(tool.risk)) continue;
      const ok = a.humanApproval.includes(tid) || a.humanApproval.includes(tool.name) || a.humanApproval.includes('*');
      if (!ok) add('error', `agents:${a.id}`, `'${tool.name || tool.id}'(${tool.risk}) 도구에 사람 승인 지점이 없습니다.`, '해당 에이전트의 "사람 승인 필요 도구"에 추가하세요.');
    }
  }
  if (p.harness.permissionMode === 'auto' && p.tools.some((x) => x.risk === 'delete' || x.risk === 'external')) {
    add('warn', 'harness', '자동 승인 모드인데 삭제/외부 전송 도구가 있습니다.', '권한 모드를 "ask"로 두거나 해당 도구를 빼는 것을 권합니다.');
  }

  // 안 쓰이는 요소
  const usedSkills = new Set(p.agents.flatMap((a) => a.skills));
  const usedTools = new Set(p.agents.flatMap((a) => a.tools));
  for (const s of p.skills) if (!usedSkills.has(s.id)) add('info', `skills:${s.id}`, `스킬 '${s.name || s.id}'을 쓰는 에이전트가 없습니다.`);
  for (const x of p.tools) if (!usedTools.has(x.id)) add('info', `tools:${x.id}`, `도구 '${x.name || x.id}'을 쓰는 에이전트가 없습니다.`);
  for (const m of p.mcp) if (!m.provides.some((tid) => usedTools.has(tid))) add('info', `mcp:${m.id}`, `MCP '${m.name || m.id}'의 도구를 쓰는 에이전트가 없습니다.`);
  const usedConnect = new Set(p.mcp.map((m) => m.connect).filter(Boolean));
  for (const c of p.connect) if (!usedConnect.has(c.id)) add('info', `connect:${c.id}`, `연결 '${c.service || c.id}'을 쓰는 MCP가 없습니다.`);

  // 비밀값이 직접 들어갔는지
  const { review: _review, ...rest } = p;
  const text = JSON.stringify(rest);
  for (const [re, label] of SECRET_PATTERNS) {
    if (re.test(text)) add('error', 'project', `${label}처럼 보이는 값이 들어 있습니다.`, '값은 지우고 secretRef(환경변수 이름)만 사용하세요.');
  }

  const order = { error: 0, warn: 1, info: 2 } as const;
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.severity === 'error');
