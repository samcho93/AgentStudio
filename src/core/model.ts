import { ELEMENT_SCHEMAS, type Kind, type Project } from './schema';

export type Item = Record<string, any>;

export const LANES: { kind: Kind; label: string; prefix: string; hint: string }[] = [
  { kind: 'llms', label: 'LLM', prefix: 'l', hint: '두뇌 역할의 모델' },
  { kind: 'harness', label: 'Harness', prefix: 'h', hint: '실행 틀 (루프·권한·기억)' },
  { kind: 'agents', label: 'Agent', prefix: 'a', hint: '일하는 주체' },
  { kind: 'skills', label: 'Skill', prefix: 's', hint: '작업 절차·기준' },
  { kind: 'tools', label: 'Tool', prefix: 't', hint: '호출 가능한 기능' },
  { kind: 'mcp', label: 'MCP', prefix: 'm', hint: '도구를 제공하는 서버' },
  { kind: 'connect', label: 'Connect', prefix: 'c', hint: '외부 앱·계정 연결' },
];

export function itemsOf(p: Project, kind: Kind): Item[] {
  return kind === 'harness' ? [p.harness] : (p[kind] as Item[]);
}

export function nameOf(kind: Kind, it: Item): string {
  const v =
    kind === 'agents' ? it.role
    : kind === 'llms' ? it.model
    : kind === 'connect' ? it.service
    : kind === 'harness' ? it.type
    : it.name;
  return v || `(${it.id})`;
}

function nextId(p: Project, kind: Kind): string {
  const prefix = LANES.find((l) => l.kind === kind)!.prefix;
  const nums = itemsOf(p, kind).map((x) => Number(String(x.id).slice(prefix.length))).filter((n) => Number.isFinite(n));
  return prefix + ((nums.length ? Math.max(...nums) : 0) + 1);
}

export function addElement(p: Project, kind: Kind): { project: Project; id: string } {
  if (kind === 'harness') return { project: p, id: 'harness' };
  const id = nextId(p, kind);
  const blank = ELEMENT_SCHEMAS[kind].parse({ id });
  return { project: { ...p, [kind]: [...(p[kind] as Item[]), blank] } as Project, id };
}

export function updateElement(p: Project, kind: Kind, id: string, patch: Item): Project {
  const choices = { ...p.choices, [id]: p.choices[id] ?? 'user' };
  if (kind === 'harness') return { ...p, harness: { ...p.harness, ...patch, id: 'harness' }, choices };
  return {
    ...p,
    choices,
    [kind]: (p[kind] as Item[]).map((x) => (x.id === id ? { ...x, ...patch, id } : x)),
  } as Project;
}

/** 요소를 지우고, 그 요소를 가리키던 참조도 함께 정리한다. */
export function removeElement(p: Project, kind: Kind, id: string): Project {
  if (kind === 'harness') return p;
  const next = { ...p, [kind]: (p[kind] as Item[]).filter((x) => x.id !== id) } as Project;
  const without = (xs: string[]) => xs.filter((x) => x !== id);
  next.agents = next.agents.map((a) => ({
    ...a,
    llm: kind === 'llms' && a.llm === id ? '' : a.llm,
    skills: kind === 'skills' ? without(a.skills) : a.skills,
    tools: kind === 'tools' ? without(a.tools) : a.tools,
    humanApproval: kind === 'tools' ? without(a.humanApproval) : a.humanApproval,
    parent: kind === 'agents' && a.parent === id ? null : a.parent,
  }));
  next.tools = next.tools.map((t) => (kind === 'mcp' && t.source === `mcp:${id}` ? { ...t, source: 'custom' } : t));
  next.mcp = next.mcp.map((m) => ({
    ...m,
    provides: kind === 'tools' ? without(m.provides) : m.provides,
    connect: kind === 'connect' && m.connect === id ? null : m.connect,
  }));
  const { [id]: _drop, ...choices } = next.choices;
  next.choices = choices;
  return next;
}

/** 요소 하나를 설명하는 짧은 관계 문구 (구성도 카드에 표시) */
export function describe(p: Project, kind: Kind, it: Item): string[] {
  const nm = (k: Kind, id: string) => {
    const f = itemsOf(p, k).find((x) => x.id === id);
    return f ? nameOf(k, f) : id;
  };
  switch (kind) {
    case 'llms':
      return [it.provider, it.purpose].filter(Boolean);
    case 'harness':
      return [`권한: ${it.permissionMode}`, ...(it.hooks.length ? [`훅 ${it.hooks.length}`] : [])];
    case 'agents':
      return [
        it.llm ? `LLM ${nm('llms', it.llm)}` : 'LLM 미지정',
        `스킬 ${it.skills.length} · 도구 ${it.tools.length}`,
        ...(it.parent ? [`상위 ${nm('agents', it.parent)}`] : []),
      ];
    case 'skills':
      return [it.whenToUse || '언제 쓰는지 미입력'];
    case 'tools':
      return [`위험도 ${it.risk}`, it.source || '출처 미입력'];
    case 'mcp':
      return [it.transport, `도구 ${it.provides.length}`, ...(it.connect ? [`연결 ${nm('connect', it.connect)}`] : [])];
    case 'connect':
      return [`${it.auth} · ${it.scope}`, it.secretRef || '비밀값 이름 없음'];
  }
}
