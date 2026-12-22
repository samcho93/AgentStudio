import { describe, expect, it } from 'vitest';
import { buildGraph, neighborKeys } from './graph';
import { checkProject } from './rules';
import { normalizeProject } from './schema';
import { EXAMPLES } from '../examples';

const ex = (i: number) => normalizeProject(JSON.parse(JSON.stringify(EXAMPLES[i].project)));

describe('buildGraph', () => {
  it('예제의 모든 참조가 링크가 된다', () => {
    for (let i = 0; i < EXAMPLES.length; i++) {
      const p = ex(i);
      const g = buildGraph(p, checkProject(p));
      const keys = new Set(g.nodes.map((n) => n.key));
      expect(g.nodes.length).toBe(1 + p.llms.length + p.agents.length + p.skills.length + p.tools.length + p.mcp.length + p.connect.length);
      for (const e of g.edges) {
        expect(keys.has(e.from)).toBe(true);
        expect(keys.has(e.to)).toBe(true);
      }
      const agentLinks = g.edges.filter((e) => e.type === 'uses').length;
      expect(agentLinks).toBe(p.agents.reduce((s, a) => s + a.skills.length + a.tools.length, 0));
    }
  });

  it('없는 대상을 가리키는 참조는 그리지 않고, 승인 지점은 표시한다', () => {
    const p = ex(0);
    p.agents[0].skills.push('없는스킬');
    const before = buildGraph(ex(0)).edges.length;
    expect(buildGraph(p).edges.length).toBe(before);
    const t = p.agents.find((a) => a.humanApproval.length)!;
    if (t) expect(buildGraph(p).edges.some((e) => e.approval)).toBe(true);
  });

  it('노드가 겹치지 않고 비어 있어도 그려진다', () => {
    const g = buildGraph(normalizeProject({}));
    expect(g.nodes.length).toBe(1);
    const p = ex(0);
    const gg = buildGraph(p);
    const seen = new Set(gg.nodes.map((n) => `${n.x},${n.y}`));
    expect(seen.size).toBe(gg.nodes.length);
  });

  it('선택한 노드의 이웃을 구한다', () => {
    const g = buildGraph(ex(0));
    const agent = g.nodes.find((n) => n.kind === 'agents')!;
    const near = neighborKeys(g.edges, agent.key);
    expect(near.has(agent.key)).toBe(true);
    expect(near.size).toBeGreaterThan(1);
  });
});
