import type { Project } from '../core/schema';
import { approvalPoints, cautions, list, oneLine, skillBody, slug, summaryTable, workSteps, type Files, type Target } from './common';

// 형식 근거: Claude Code의 CLAUDE.md / .claude/skills/<name>/SKILL.md / .claude/agents/<name>.md / .mcp.json 구성
// (작성 시점의 지식 기준. 최신 필드는 Claude Code 공식 문서에서 확인할 것)

function mcpJson(p: Project): string {
  const servers: Record<string, unknown> = {};
  for (const m of p.mcp) {
    const key = slug(m.name, m.id);
    const conn = p.connect.find((c) => c.id === m.connect);
    if (m.transport === 'http') {
      servers[key] = {
        type: 'http',
        url: m.command || 'https://확인-필요',
        ...(conn?.secretRef ? { headers: { Authorization: `Bearer \${${conn.secretRef}}` } } : {}),
      };
    } else {
      const parts = m.command.trim().split(/\s+/).filter(Boolean);
      servers[key] = {
        command: parts[0] ?? '확인-필요',
        args: parts.slice(1),
        ...(conn?.secretRef ? { env: { [conn.secretRef]: `\${${conn.secretRef}}` } } : {}),
      };
    }
  }
  return JSON.stringify({ mcpServers: servers }, null, 2) + '\n';
}

export function exportClaude(p: Project): Files {
  const files: Files = {};
  const t = p.task;
  const doc = [
    `# CLAUDE.md — ${oneLine(t.goal).slice(0, 60) || '작업 지시서'}`,
    '',
    '> Agent Studio가 만든 작업지시서입니다. "확인 필요"로 남은 항목은 작업 전에 사용자에게 물어보세요.',
    '',
    '## 1. 목표',
    t.goal || '(미입력)',
    '',
    '## 2. 입력 자료',
    list(t.inputs),
    '',
    '## 3. 산출물 / 완료 기준',
    list(t.deliverables),
    '',
    '## 4. 구성 요약',
    summaryTable(p),
    '',
    `하네스: ${p.harness.type || '-'}${p.harness.contextPolicy ? ` — 컨텍스트 정책: ${p.harness.contextPolicy}` : ''}`,
    p.harness.hooks.length ? `\n훅:\n${list(p.harness.hooks)}` : '',
    '',
    '## 5. 작업 순서 (에이전트 역할)',
    workSteps(p).join('\n') || '(에이전트 없음)',
    '',
    '스킬은 `.claude/skills/`, 서브에이전트는 `.claude/agents/`, MCP 서버는 `.mcp.json`에 정의되어 있습니다.',
    '',
    '## 6. 사람 승인 지점',
    list(approvalPoints(p)),
    '',
    '## 7. 금지·주의 사항',
    list(cautions(p)),
    '',
  ].join('\n');
  files['CLAUDE.md'] = doc;

  for (const s of p.skills) {
    const name = slug(s.name, `skill-${s.id}`);
    const desc = oneLine(`${s.name}. ${s.whenToUse}`).replace(/"/g, "'");
    files[`.claude/skills/${name}/SKILL.md`] = `---\nname: ${name}\ndescription: "${desc}"\n---\n\n${skillBody(p, s.id)}`;
  }

  for (const a of p.agents.filter((x) => x.parent)) {
    const name = slug(a.role, `agent-${a.id}`);
    const tools = a.tools.map((id) => p.tools.find((t) => t.id === id)).filter(Boolean);
    const toolLine = tools.length ? `tools: ${tools.map((x) => x!.name || x!.id).join(', ')}\n` : '';
    const sk = a.skills.map((id) => p.skills.find((s) => s.id === id)?.name || id);
    files[`.claude/agents/${name}.md`] =
      `---\nname: ${name}\ndescription: "${oneLine(a.role + '. ' + a.instructions).replace(/"/g, "'").slice(0, 300)}"\n${toolLine}---\n\n` +
      `${a.instructions}\n${sk.length ? `\n사용할 스킬: ${sk.join(', ')}\n` : ''}` +
      (a.humanApproval.length ? `\n사람 승인이 필요한 도구: ${a.humanApproval.join(', ')}\n` : '');
  }

  if (p.mcp.length) files['.mcp.json'] = mcpJson(p);
  return files;
}

export const claudeTarget: Target = {
  id: 'claude',
  label: 'Claude (Claude Code)',
  note: 'CLAUDE.md, .claude/skills, .claude/agents, .mcp.json',
  export: exportClaude,
};
