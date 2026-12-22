import { normalizeProject, type Project } from '../core/schema';

export interface Example {
  title: string;
  project: Project;
}

const proposal = normalizeProject({
  task: {
    goal: '직업교육 컨설팅 기업이 RFP를 받아 사내 제안서 자료를 활용해 제안서 초안을 작성한다.',
    inputs: ['RFP 문서', '과거 제안서(수주/탈락 표시)', '커리큘럼 자료'],
    deliverables: ['평가항목 대응표', '목차·전략안', '제안서 초안'],
    constraints: ['금액·실적·강사 경력은 DB 값만 사용', '개인정보는 가려서 처리', '최종 문서는 사람이 검토'],
  },
  llms: [
    { id: 'l1', provider: 'anthropic', model: 'claude-sonnet-5-5', purpose: '작성' },
    { id: 'l2', provider: 'anthropic', model: 'claude-sonnet-5-5', purpose: '검수' },
  ],
  harness: {
    type: 'Claude Code',
    permissionMode: 'ask',
    hooks: ['저장 전 비밀값 검사'],
    contextPolicy: '제안서 한 건당 하나의 세션, 긴 문서는 장 단위로 나누어 작성',
  },
  agents: [
    {
      id: 'a1',
      role: '제안서 작성 에이전트',
      instructions: 'RFP의 평가항목을 먼저 정리하고, 승인된 목차에 따라 장·절별로 작성한다. 숫자와 실적은 도구로 조회한 값만 쓴다.',
      llm: 'l1',
      skills: ['s1', 's2', 's3'],
      tools: ['t1', 't2', 't3'],
      humanApproval: ['t3'],
    },
    {
      id: 'a2',
      role: '검수 서브에이전트',
      instructions: '평가항목 누락과 숫자 출처를 점검하고 문제 목록만 보고한다. 본문은 고치지 않는다.',
      llm: 'l2',
      skills: ['s4'],
      tools: ['t1'],
      parent: 'a1',
    },
  ],
  skills: [
    { id: 's1', name: 'RFP 분석', whenToUse: 'RFP를 받았을 때 요구사항과 평가항목을 뽑을 때', steps: ['요구사항 목록화', '평가항목과 배점 정리', '누락 가능 항목 표시'] },
    { id: 's2', name: '목차 설계', whenToUse: '평가항목을 목차로 옮길 때', steps: ['평가항목별 장·절 배치', '유사 제안서 구성 참고', '전략 한 줄 작성'] },
    { id: 's3', name: '예산 산출', whenToUse: '예산·단가를 계산할 때', steps: ['단가 DB 조회', '항목별 합계 계산', '산출 근거 표기'] },
    { id: 's4', name: '제안서 검수', whenToUse: '초안 작성 후 점검할 때', steps: ['평가항목 대응 확인', '숫자 출처 확인', '문체·양식 확인'] },
  ],
  tools: [
    { id: 't1', name: 'proposal_search', io: '질의 → 유사 제안서 장·절', risk: 'read', source: 'mcp:m1' },
    { id: 't2', name: 'company_db_query', io: '조회 조건 → 실적·단가·강사 이력', risk: 'read', source: 'mcp:m2' },
    { id: 't3', name: 'draft_save', io: '초안 문서 → 파일 저장', risk: 'write', source: 'builtin' },
  ],
  mcp: [
    { id: 'm1', name: 'proposal-docs', transport: 'stdio', command: 'node mcp/docs-server.js', provides: ['t1'], connect: null },
    { id: 'm2', name: 'company-db', transport: 'stdio', command: 'python mcp/db_server.py', provides: ['t2'], connect: 'c1' },
  ],
  connect: [{ id: 'c1', service: '사내 DB', auth: 'apikey', scope: 'read', secretRef: 'COMPANY_DB_TOKEN' }],
});

const firmware = normalizeProject({
  task: {
    goal: 'STM32 펌웨어를 디버거로 자동 테스트한다. 정해진 순서나 무작위로 GPIO를 조작하고 결과를 기록한다.',
    inputs: ['펌웨어 ELF 파일', '테스트 시나리오'],
    deliverables: ['테스트 결과 보고서'],
    constraints: ['실제 하드웨어를 건드리는 동작은 사람이 승인'],
  },
  llms: [{ id: 'l1', provider: 'anthropic', model: 'claude-sonnet-5-5', purpose: '테스트 계획·판정' }],
  harness: { type: 'Claude Code', permissionMode: 'ask', hooks: [], contextPolicy: '시나리오 단위로 결과를 파일에 기록' },
  agents: [
    {
      id: 'a1',
      role: '펌웨어 테스트 에이전트',
      instructions: '시나리오에 따라 GPIO를 조작하고 UART 출력을 읽어 기대 결과와 비교한다. 실패하면 로그를 첨부해 보고한다.',
      llm: 'l1',
      skills: ['s1'],
      tools: ['t1', 't2', 't3'],
      humanApproval: ['t1', 't3'],
    },
  ],
  skills: [{ id: 's1', name: '테스트 시나리오 설계', whenToUse: '새 펌웨어 기능을 테스트할 때', steps: ['기능별 입력·기대 출력 정리', '정해진 순서/무작위 시나리오 작성', '실패 판정 기준 정의'] }],
  tools: [
    { id: 't1', name: 'gpio_set', io: '핀, 레벨 → 적용 결과', risk: 'write', source: 'mcp:m1' },
    { id: 't2', name: 'uart_read', io: '타임아웃 → 수신 문자열', risk: 'read', source: 'mcp:m1' },
    { id: 't3', name: 'report_save', io: '결과 → 보고서 파일', risk: 'write', source: 'builtin' },
  ],
  mcp: [{ id: 'm1', name: 'debugger-bridge', transport: 'stdio', command: 'python bridge/server.py', provides: ['t1', 't2'], connect: null }],
  connect: [],
});

export const EXAMPLES: Example[] = [
  { title: '제안서 작성 에이전트', project: proposal },
  { title: '펌웨어 테스트 에이전트', project: firmware },
];
