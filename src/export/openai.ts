import type { Project } from '../core/schema';
import { approvalPoints, cautions, list, oneLine, skillBody, slug, summaryTable, workSteps, type Files, type Target } from './common';

// 형식 근거: AGENTS.md(에이전트용 프로젝트 지침 파일 관례)와 Responses API의 function/mcp 도구 정의
// (작성 시점의 지식 기준. 최신 필드는 OpenAI 공식 문서에서 확인할 것)

export function exportOpenAI(p: Project): Files {
  const files: Files = {};
  const t = p.task;

  files['AGENTS.md'] = [
    `# AGENTS.md — ${oneLine(t.goal).slice(0, 60) || '작업 지시서'}`,
    '',
    '> Agent Studio가 만든 작업지시서입니다. "확인 필요"로 남은 항목은 작업 전에 사용자에게 물어보세요.',
    '',
    '## 목표',
    t.goal || '(미입력)',
    '',
    '## 입력 자료',
    list(t.inputs),
    '',
    '## 산출물 / 완료 기준',
    list(t.deliverables),
    '',
    '## 구성 요약',
    summaryTable(p),
    '',
    '## 작업 순서',
    workSteps(p).join('\n') || '(에이전트 없음)',
    '',
    '## 스킬(절차)',
    p.skills.length ? '각 절차는 `skills/` 폴더의 파일을 따른다.' : '(없음)',
    '',
    '## 사람 승인 지점',
    list(approvalPoints(p)),
    '',
    '## 금지·주의 사항',
    list(cautions(p)),
    '',
  ].join('\n');

  for (const s of p.skills) files[`skills/${slug(s.name, `skill-${s.id}`)}.md`] = skillBody(p, s.id);

  const defs: unknown[] = [];
  for (const tool of p.tools) {
    if (tool.source.startsWith('mcp:')) continue; // MCP 도구는 서버 정의로 대체
    defs.push({
      type: 'function',
      name: slug(tool.name, tool.id).replace(/-/g, '_'),
      description: `${tool.name}. ${tool.io} (위험도: ${tool.risk})`,
      parameters: { type: 'object', properties: {}, additionalProperties: true },
    });
  }
  for (const m of p.mcp) {
    if (m.transport === 'http') {
      defs.push({ type: 'mcp', server_label: slug(m.name, m.id).replace(/-/g, '_'), server_url: m.command || '확인 필요', require_approval: 'always' });
    } else {
      defs.push({ _note: `로컬 MCP 서버 '${m.name}' (${m.command}) — 사용하는 도구/SDK의 방식으로 연결` });
    }
  }
  files['tools.json'] = JSON.stringify(defs, null, 2) + '\n';
  return files;
}

export const openaiTarget: Target = {
  id: 'openai',
  label: 'OpenAI (Codex / API)',
  note: 'AGENTS.md, skills/*.md, tools.json',
  export: exportOpenAI,
};
