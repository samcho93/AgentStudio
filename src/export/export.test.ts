import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../examples';
import { TARGETS } from './index';

describe('출력 어댑터', () => {
  for (const ex of EXAMPLES) {
    for (const t of TARGETS) {
      it(`${ex.title} → ${t.label}`, () => {
        const files = t.export(ex.project);
        expect(Object.keys(files).length).toBeGreaterThan(0);
        const all = Object.values(files).join('\n');
        expect(all).not.toContain('undefined');
        expect(all).not.toContain('[object Object]');
      });
    }
  }

  it('Claude 출력에 스킬·서브에이전트·MCP 파일이 생긴다', () => {
    const files = TARGETS[0].export(EXAMPLES[0].project);
    expect(files['CLAUDE.md']).toContain('사람 승인 지점');
    expect(Object.keys(files).some((f) => f.startsWith('.claude/skills/'))).toBe(true);
    expect(Object.keys(files).some((f) => f.startsWith('.claude/agents/'))).toBe(true);
    const mcp = JSON.parse(files['.mcp.json']);
    expect(Object.keys(mcp.mcpServers)).toHaveLength(2);
  });

  it('.mcp.json에는 비밀값 이름만 들어가고 값은 없다', () => {
    const files = TARGETS[0].export(EXAMPLES[0].project);
    expect(files['.mcp.json']).toContain('${COMPANY_DB_TOKEN}');
  });
});
