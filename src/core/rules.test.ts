import { describe, expect, it } from 'vitest';
import { checkProject, hasErrors } from './rules';
import { normalizeProject, type Project } from './schema';
import { removeElement } from './model';
import { EXAMPLES } from '../examples';

const base = (): Project =>
  normalizeProject({
    task: { goal: '테스트' },
    llms: [{ id: 'l1', provider: 'anthropic', model: 'm' }],
    agents: [{ id: 'a1', role: 'r', instructions: 'x', llm: 'l1', tools: ['t1'] }],
    tools: [{ id: 't1', name: 'save', risk: 'write', source: 'custom' }],
  });

describe('규칙 검사', () => {
  it('위험 도구에 사람 승인이 없으면 오류', () => {
    const issues = checkProject(base());
    expect(issues.some((i) => i.severity === 'error' && i.message.includes('승인'))).toBe(true);
  });

  it('승인 지점을 넣으면 통과', () => {
    const p = base();
    p.agents[0].humanApproval = ['t1'];
    expect(hasErrors(checkProject(p))).toBe(false);
  });

  it('존재하지 않는 참조는 오류', () => {
    const p = base();
    p.agents[0].skills = ['nope'];
    expect(checkProject(p).some((i) => i.message.includes('nope'))).toBe(true);
  });

  it('MCP 제공 목록에 없는 도구는 오류', () => {
    const p = base();
    p.tools[0].source = 'mcp:m1';
    p.mcp = [{ id: 'm1', name: 'srv', transport: 'stdio', command: 'x', provides: [], connect: null }];
    expect(checkProject(p).some((i) => i.message.includes('제공 도구 목록'))).toBe(true);
  });

  it('외부 전송 도구의 MCP에 연결이 없으면 오류', () => {
    const p = base();
    p.tools[0] = { id: 't1', name: 'send', io: '', risk: 'external', source: 'mcp:m1' };
    p.agents[0].humanApproval = ['t1'];
    p.mcp = [{ id: 'm1', name: 'srv', transport: 'stdio', command: 'x', provides: ['t1'], connect: null }];
    expect(checkProject(p).some((i) => i.message.includes('연결(Connect)'))).toBe(true);
  });

  it('상위 에이전트 순환은 오류', () => {
    const p = base();
    p.agents = [
      { ...p.agents[0], id: 'a1', parent: 'a2' },
      { ...p.agents[0], id: 'a2', parent: 'a1' },
    ];
    p.agents.forEach((a) => (a.humanApproval = ['t1']));
    expect(checkProject(p).some((i) => i.message.includes('순환'))).toBe(true);
  });

  it('비밀값이 직접 들어가면 오류', () => {
    const p = base();
    p.agents[0].humanApproval = ['t1'];
    p.connect = [{ id: 'c1', service: 's', auth: 'apikey', scope: 'read', secretRef: 'sk-ant-api03-abcdefghijklmnop' }];
    expect(checkProject(p).some((i) => i.message.includes('Anthropic'))).toBe(true);
  });
});

describe('요소 삭제', () => {
  it('삭제하면 참조도 정리된다', () => {
    const p = removeElement(base(), 'tools', 't1');
    expect(p.agents[0].tools).toEqual([]);
  });
});

describe('예제', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.title} 예제는 오류가 없다`, () => {
      expect(hasErrors(checkProject(ex.project))).toBe(false);
    });
  }
});
