import { describe, nameOf, type Item } from './model';
import type { Issue, Kind, Project } from './schema';

/** 관계도의 선 종류 */
export type EdgeType = 'runs' | 'brain' | 'uses' | 'delegates' | 'provides' | 'connects';

export interface GNode {
  key: string; // `${kind}:${id}`
  kind: Kind;
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  col: number;
  recommended: boolean;
  severity: 'error' | 'warn' | null;
}
export interface GEdge {
  key: string;
  from: string;
  to: string;
  type: EdgeType;
  approval: boolean;
  d: string;
  mid: { x: number; y: number };
}
export interface GBand {
  kind: Kind;
  label: string;
  x: number;
  y: number;
  count: number;
}
export interface GraphData {
  nodes: GNode[];
  edges: GEdge[];
  bands: GBand[];
  width: number;
  height: number;
}

export const NODE_W = 172;
export const NODE_H = 46;
const ROW = 56;
const COL_GAP = 100;
const HEAD = 26;
const BAND_GAP = 16;
const PAD = 14;

/** 열 구성: 왼쪽 → 오른쪽. Harness·LLM은 Agent를 받치는 기반이라 같은 열에 쌓는다. */
export const COLS: Kind[][] = [['harness', 'llms'], ['agents'], ['skills', 'tools'], ['mcp'], ['connect']];

const KIND_LABEL: Record<Kind, string> = {
  harness: 'Harness',
  llms: 'LLM',
  agents: 'Agent',
  skills: 'Skill',
  tools: 'Tool',
  mcp: 'MCP',
  connect: 'Connect',
};

export const NODE_STYLE: Record<Kind, { fill: string; stroke: string }> = {
  harness: { fill: '#eaf1f1', stroke: '#0f6b6b' },
  llms: { fill: '#efe9fb', stroke: '#5b3fa6' },
  agents: { fill: '#e6f0ff', stroke: '#2f5d9b' },
  skills: { fill: '#e3f2ea', stroke: '#14573a' },
  tools: { fill: '#fff4d6', stroke: '#8a6200' },
  mcp: { fill: '#e8eef5', stroke: '#3d4f63' },
  connect: { fill: '#fde8ee', stroke: '#a1264b' },
};

export const EDGE_STYLE: Record<EdgeType, { label: string; hint: string; color: string; dash?: string }> = {
  runs: { label: '실행', hint: 'Harness → Agent', color: '#0f6b6b' },
  brain: { label: '두뇌', hint: 'Agent → LLM', color: '#5b3fa6' },
  uses: { label: '사용', hint: 'Agent → Skill·Tool', color: '#2f5d9b' },
  delegates: { label: '위임', hint: '상위 Agent → 하위 Agent', color: '#374151', dash: '6 4' },
  provides: { label: '제공', hint: 'MCP → Tool', color: '#14573a' },
  connects: { label: '연결', hint: 'MCP → Connect', color: '#a1264b' },
};
export const APPROVAL_COLOR = '#9a3f00';

const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;

/** 노드 아래 줄 문구. LLM·연결처럼 선으로 이미 보이는 정보나 긴 비밀값 이름은 뺀다. */
function nodeSub(p: Project, kind: Kind, it: Item): string {
  const d = describe(p, kind, it);
  if (kind === 'agents') return d[1] ?? '';
  if (kind === 'connect') return d[0] ?? '';
  return d.slice(0, 2).join(' · ');
}

function sortBy<T>(items: T[], score: (t: T) => number): T[] {
  return items
    .map((t, i) => ({ t, i, s: score(t) }))
    .sort((a, b) => (a.s === b.s ? a.i - b.i : a.s - b.s))
    .map((x) => x.t);
}

function bary(ids: string[], pos: Map<string, number>): number {
  const v = ids.map((i) => pos.get(i)).filter((n): n is number => n !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : Infinity;
}

function geometry(a: { x: number; y: number; col: number }, b: { x: number; y: number; col: number }) {
  const y0 = a.y + NODE_H / 2;
  const y1 = b.y + NODE_H / 2;
  if (a.col === b.col) {
    // 같은 열(상위→하위 Agent): 왼쪽으로 돌아 들어가는 곡선
    const bulge = 34 + Math.min(Math.abs(y1 - y0) / 6, 30);
    return {
      d: `M ${a.x} ${y0} C ${a.x - bulge} ${y0}, ${b.x - bulge} ${y1}, ${b.x} ${y1}`,
      mid: { x: a.x - bulge * 0.75, y: (y0 + y1) / 2 },
    };
  }
  const rightward = b.x > a.x;
  const x0 = rightward ? a.x + NODE_W : a.x;
  const x1 = rightward ? b.x : b.x + NODE_W;
  const dx = Math.abs(x1 - x0) / 2;
  const s = rightward ? 1 : -1;
  return {
    d: `M ${x0} ${y0} C ${x0 + s * dx} ${y0}, ${x1 - s * dx} ${y1}, ${x1} ${y1}`,
    mid: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
  };
}

/** 프로젝트에서 노드·링크와 좌표를 계산한다. 화면과 무관한 순수 함수. */
export function buildGraph(p: Project, issues: Issue[] = []): GraphData {
  // ── 1. 열 안의 순서: 선이 덜 꼬이도록 연결된 노드의 평균 위치로 정렬
  const agentById = new Map(p.agents.map((a) => [a.id, a]));
  const agentOrder: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    agentOrder.push(id);
    p.agents.filter((c) => c.parent === id).forEach((c) => visit(c.id));
  };
  p.agents.filter((a) => !a.parent || !agentById.has(a.parent)).forEach((a) => visit(a.id));
  p.agents.forEach((a) => visit(a.id)); // 순환 참조여도 빠짐없이 표시
  const agentPos = new Map(agentOrder.map((id, i) => [id, i]));
  const agents = agentOrder.map((id) => agentById.get(id)!);

  const llms = sortBy(p.llms, (l) => bary(p.agents.filter((a) => a.llm === l.id).map((a) => a.id), agentPos));
  const skills = sortBy(p.skills, (s) => bary(p.agents.filter((a) => a.skills.includes(s.id)).map((a) => a.id), agentPos));
  const tools = sortBy(p.tools, (t) => bary(p.agents.filter((a) => a.tools.includes(t.id)).map((a) => a.id), agentPos));
  const toolPos = new Map(tools.map((t, i) => [t.id, i]));
  const providedBy = (m: { id: string; provides: string[] }) =>
    Array.from(new Set([...m.provides, ...p.tools.filter((t) => t.source === `mcp:${m.id}`).map((t) => t.id)]));
  const mcps = sortBy(p.mcp, (m) => bary(providedBy(m), toolPos));
  const mcpPos = new Map(mcps.map((m, i) => [m.id, i]));
  const connects = sortBy(p.connect, (c) => bary(p.mcp.filter((m) => m.connect === c.id).map((m) => m.id), mcpPos));

  const byKind: Record<Kind, Item[]> = { harness: [p.harness], llms, agents, skills, tools, mcp: mcps, connect: connects };

  // ── 2. 좌표: 열마다 밴드(요소 종류)를 쌓고, 가장 긴 열 기준으로 가운데 정렬
  const bandH = (k: Kind) => HEAD + Math.max(byKind[k].length, 1) * ROW;
  const colH = COLS.map((kinds) => kinds.reduce((s, k) => s + bandH(k), 0) + BAND_GAP * (kinds.length - 1));
  const maxH = Math.max(...colH);
  const width = PAD * 2 + COLS.length * NODE_W + (COLS.length - 1) * COL_GAP;
  const height = PAD * 2 + maxH;

  const worst = new Map<string, 'error' | 'warn'>();
  for (const i of issues) {
    if (i.severity === 'info' || !i.target.includes(':')) continue;
    const cur = worst.get(i.target);
    if (i.severity === 'error' || !cur) worst.set(i.target, i.severity);
  }

  const nodes: GNode[] = [];
  const bands: GBand[] = [];
  COLS.forEach((kinds, col) => {
    const x = PAD + col * (NODE_W + COL_GAP);
    let y = PAD + (maxH - colH[col]) / 2;
    for (const kind of kinds) {
      bands.push({ kind, label: KIND_LABEL[kind], x, y, count: byKind[kind].length });
      byKind[kind].forEach((it, i) => {
        const key = keyOf(kind, it.id);
        nodes.push({
          key,
          kind,
          id: it.id,
          label: nameOf(kind, it),
          sub: nodeSub(p, kind, it),
          x,
          y: y + HEAD + i * ROW,
          col,
          recommended: p.choices[it.id] === 'llm-recommended',
          severity: worst.get(key) ?? null,
        });
      });
      y += bandH(kind) + BAND_GAP;
    }
  });

  // ── 3. 링크: 존재하지 않는 대상을 가리키는 참조는 그리지 않는다(규칙 검사가 따로 알려 준다)
  const at = new Map(nodes.map((n) => [n.key, n]));
  const edges: GEdge[] = [];
  const seenEdge = new Set<string>();
  const link = (from: string, to: string, type: EdgeType, approval = false) => {
    const a = at.get(from);
    const b = at.get(to);
    const key = `${from}>${to}:${type}`;
    if (!a || !b || seenEdge.has(key)) return;
    seenEdge.add(key);
    edges.push({ key, from, to, type, approval, ...geometry(a, b) });
  };

  for (const a of p.agents) {
    const ak = keyOf('agents', a.id);
    if (!a.parent || !agentById.has(a.parent)) link('harness:harness', ak, 'runs');
    else link(keyOf('agents', a.parent), ak, 'delegates');
    if (a.llm) link(ak, keyOf('llms', a.llm), 'brain');
    a.skills.forEach((s) => link(ak, keyOf('skills', s), 'uses'));
    a.tools.forEach((t) => link(ak, keyOf('tools', t), 'uses', a.humanApproval.includes(t)));
  }
  for (const m of p.mcp) {
    const mk = keyOf('mcp', m.id);
    providedBy(m).forEach((t) => link(mk, keyOf('tools', t), 'provides'));
    if (m.connect) link(mk, keyOf('connect', m.connect), 'connects');
  }

  return { nodes, edges, bands, width, height };
}

/** 어떤 노드와 직접 이어진 노드 key 집합(자기 자신 포함) */
export function neighborKeys(edges: GEdge[], key: string): Set<string> {
  const s = new Set([key]);
  for (const e of edges) {
    if (e.from === key) s.add(e.to);
    if (e.to === key) s.add(e.from);
  }
  return s;
}

/** 글자 폭을 어림해 자른다(한글 등 넓은 글자는 2칸) */
export function clip(s: string, units: number): string {
  let used = 0;
  let out = '';
  for (const ch of s) {
    const w = ch.charCodeAt(0) > 0x2e80 ? 2 : 1;
    if (used + w > units) return out + '…';
    used += w;
    out += ch;
  }
  return out;
}
