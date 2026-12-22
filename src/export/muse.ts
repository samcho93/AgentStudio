import type { Project } from '../core/schema';
import { approvalPoints, cautions, list, workSteps, type Files, type Target } from './common';

// Muse(Meta의 개인용 AI 에이전트)는 페르소나·행동 규칙을 SOUL.md 같은 마크다운 파일로 관리한다는 보도 기준으로 만든 초안이다.
// 파일 위치·필드·실제 효과는 Meta 공식 문서와 앱에서 확인한 뒤 맞출 것. 코딩/MCP/서브에이전트 개념은 대응이 없을 수 있다.

export function exportMuse(p: Project): Files {
  const t = p.task;
  const soul = [
    '# SOUL.md (초안)',
    '',
    '## 역할',
    t.goal || '(미입력)',
    '',
    '## 말투와 태도',
    '- 한국어로, 짧고 분명하게 말한다.',
    '- 모르는 것은 지어내지 않고 "확인 필요"라고 말한 뒤 물어본다.',
    '',
    '## 일하는 방식',
    workSteps(p).join('\n') || '(없음)',
    '',
    '## 사람 승인 지점',
    list(approvalPoints(p)),
    '',
    '## 하지 않는 일',
    list(cautions(p)),
    '',
  ].join('\n');

  const task = [
    '# TASK.md (목표와 절차)',
    '',
    '## 목표',
    t.goal || '(미입력)',
    '',
    '## 필요한 자료',
    list(t.inputs),
    '',
    '## 결과물',
    list(t.deliverables),
    '',
    '## 절차',
    ...p.skills.map((s) => `### ${s.name || s.id}\n언제: ${s.whenToUse || '-'}\n${s.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}`),
    '',
  ].join('\n');

  const unsupported = [
    '# 이 출력에서 표현하지 못한 요소',
    '',
    'Muse 형식에는 아래 요소에 해당하는 설정이 없거나 확인되지 않아, 지시문 안의 문장으로만 반영했습니다.',
    '',
    list([
      ...(p.mcp.length ? [`MCP 서버 ${p.mcp.length}개 (${p.mcp.map((m) => m.name || m.id).join(', ')})`] : []),
      ...(p.agents.some((a) => a.parent) ? ['서브에이전트 구분'] : []),
      ...(p.harness.hooks.length ? [`하네스 훅 ${p.harness.hooks.length}개`] : []),
      ...(p.connect.length ? [`연결 ${p.connect.length}개 — Muse 앱에서 직접 연결해야 함 (${p.connect.map((c) => c.service || c.id).join(', ')})`] : []),
    ], '(없음)'),
    '',
  ].join('\n');

  return { 'SOUL.md': soul, 'TASK.md': task, 'UNSUPPORTED.md': unsupported };
}

export const museTarget: Target = {
  id: 'muse',
  label: 'Muse (Meta 개인 에이전트)',
  note: 'SOUL.md 초안, TASK.md, UNSUPPORTED.md',
  export: exportMuse,
};
