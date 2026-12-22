import type { Kind } from '../core/schema';

export interface Field {
  key: string;
  label: string;
  type: 'text' | 'area' | 'select' | 'list' | 'ref' | 'refs';
  options?: string[];
  refKind?: Kind;
  help?: string;
}

export const FIELDS: Record<Kind, Field[]> = {
  llms: [
    { key: 'provider', label: '제공자', type: 'select', options: ['anthropic', 'openai', 'google', 'other'] },
    { key: 'model', label: '모델', type: 'text', help: '예: claude-sonnet-5-5' },
    { key: 'purpose', label: '용도', type: 'text', help: '작성, 검수, 요약 등' },
  ],
  harness: [
    { key: 'type', label: '종류', type: 'text', help: 'Claude Code, Agent SDK, 자체 구현 등' },
    { key: 'permissionMode', label: '권한 모드', type: 'select', options: ['ask', 'auto-edit', 'auto', 'plan'], help: 'ask = 실행 전 승인' },
    { key: 'hooks', label: '훅', type: 'list', help: '한 줄에 하나. 특정 시점에 자동 실행할 동작' },
    { key: 'contextPolicy', label: '컨텍스트 정책', type: 'area', help: '세션을 나누는 기준, 기억 관리 방식' },
  ],
  agents: [
    { key: 'role', label: '역할 이름', type: 'text' },
    { key: 'instructions', label: '지시문', type: 'area' },
    { key: 'llm', label: 'LLM', type: 'ref', refKind: 'llms' },
    { key: 'skills', label: '사용 스킬', type: 'refs', refKind: 'skills' },
    { key: 'tools', label: '사용 도구', type: 'refs', refKind: 'tools' },
    { key: 'humanApproval', label: '사람 승인 필요 도구', type: 'refs', refKind: 'tools', help: '쓰기·삭제·외부 전송 도구는 반드시 선택' },
    { key: 'parent', label: '상위 에이전트', type: 'ref', refKind: 'agents', help: '서브에이전트면 지정' },
  ],
  skills: [
    { key: 'name', label: '이름', type: 'text' },
    { key: 'whenToUse', label: '언제 쓰는가', type: 'area' },
    { key: 'steps', label: '절차', type: 'list', help: '한 줄에 한 단계' },
    { key: 'files', label: '참고 파일', type: 'list', help: '한 줄에 하나' },
  ],
  tools: [
    { key: 'name', label: '이름', type: 'text' },
    { key: 'io', label: '입력 → 출력', type: 'text' },
    { key: 'risk', label: '위험도', type: 'select', options: ['read', 'write', 'delete', 'external'], help: 'external = 외부로 전송' },
    { key: 'source', label: '출처', type: 'text', help: 'builtin / custom / mcp:<MCP id>' },
  ],
  mcp: [
    { key: 'name', label: '서버 이름', type: 'text' },
    { key: 'transport', label: '연결 방식', type: 'select', options: ['stdio', 'http'] },
    { key: 'command', label: '실행 명령 또는 주소', type: 'text', help: 'stdio면 명령, http면 URL' },
    { key: 'provides', label: '제공 도구', type: 'refs', refKind: 'tools' },
    { key: 'connect', label: '연결', type: 'ref', refKind: 'connect' },
  ],
  connect: [
    { key: 'service', label: '서비스', type: 'text' },
    { key: 'auth', label: '인증 방식', type: 'select', options: ['oauth', 'apikey', 'none'] },
    { key: 'scope', label: '권한 범위', type: 'select', options: ['read', 'write'] },
    { key: 'secretRef', label: '비밀값 이름', type: 'text', help: '환경변수 이름만 적습니다. 키 값은 넣지 마세요' },
  ],
};
