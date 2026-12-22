import type { Project } from '../core/schema';
import { approvalPoints, cautions, list, oneLine, summaryTable, workSteps, type Files, type Target } from './common';

// ChatGPT는 파일 구성이 아니라 "지시문 텍스트 + 연결 설정"으로 쓴다.
// 맞춤 GPT 지시문은 길이 제한이 있을 수 있으므로(약 8,000자로 알려짐) 넘으면 경고 파일을 함께 만든다.
// (작성 시점의 지식 기준. 한도와 메뉴 이름은 ChatGPT 화면/공식 문서에서 확인할 것)

export function exportChatGPT(p: Project): Files {
  const t = p.task;
  const instructions = [
    `당신은 다음 작업을 돕는 어시스턴트입니다.`,
    '',
    `[목표]\n${t.goal || '(미입력)'}`,
    '',
    `[입력 자료]\n${list(t.inputs)}`,
    '',
    `[산출물 / 완료 기준]\n${list(t.deliverables)}`,
    '',
    `[역할과 순서]\n${workSteps(p).join('\n') || '(없음)'}`,
    '',
    ...p.skills.map((s) => `[절차: ${s.name || s.id}]\n언제: ${s.whenToUse || '-'}\n${s.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}`),
    '',
    `[사람 승인 지점]\n${list(approvalPoints(p))}`,
    '',
    `[금지·주의]\n${list(cautions(p))}`,
  ].join('\n');

  const checklist = [
    '# ChatGPT 설정 체크리스트',
    '',
    '## 구성 요약',
    summaryTable(p),
    '',
    '## 1. 지시문',
    '`instructions.txt`의 내용을 맞춤 GPT(또는 프로젝트)의 지시문에 붙여 넣습니다.',
    '',
    '## 2. 지식 파일로 올릴 자료',
    list([...p.task.inputs, ...p.skills.flatMap((s) => s.files)], '(없음)'),
    '',
    '## 3. 연결(앱/액션)로 준비할 것',
    p.connect.length
      ? p.connect.map((c) => `- ${c.service || c.id}: 인증 ${c.auth}, 권한 ${c.scope}${c.secretRef ? `, 비밀값 이름 ${c.secretRef}` : ''}`).join('\n')
      : '(없음)',
    '',
    '## 4. ChatGPT에서 그대로 대응되지 않을 수 있는 요소',
    list([
      ...p.mcp.map((m) => `MCP '${m.name || m.id}' — 사용 가능한 앱/커넥터로 대체되는지 확인`),
      ...(p.agents.some((a) => a.parent) ? ['서브에이전트 — 단일 지시문 안의 역할 구분으로 합쳐 표현됨'] : []),
      ...(p.tools.some((x) => x.risk === 'write' || x.risk === 'delete') ? ['쓰기/삭제 도구 — 실행 전 승인 문구가 지시문에 포함됨'] : []),
    ], '(없음)'),
    '',
  ].join('\n');

  const files: Files = { 'instructions.txt': instructions + '\n', 'CHECKLIST.md': checklist };
  if (instructions.length > 8000) {
    files['WARNING.md'] = `지시문이 ${instructions.length}자입니다. 맞춤 GPT 지시문 한도(약 8,000자로 알려짐)를 넘을 수 있습니다. 스킬 절차를 지식 파일로 옮기거나 줄이세요.\n`;
  }
  void oneLine;
  return files;
}

export const chatgptTarget: Target = {
  id: 'chatgpt',
  label: 'ChatGPT (맞춤 GPT / 프로젝트)',
  note: 'instructions.txt, CHECKLIST.md',
  export: exportChatGPT,
};
