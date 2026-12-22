import { z } from 'zod';

// LLM이 null 또는 누락으로 응답해도 받아들이도록 느슨하게 정의한다.
const S = z.string().nullish().transform((v) => v ?? '');
const L = z
  .array(z.string())
  .nullish()
  .transform((v) => v ?? []);

export const RISKS = ['read', 'write', 'delete', 'external'] as const;

export const LlmSchema = z.object({
  id: S,
  provider: z.enum(['anthropic', 'openai', 'google', 'other']).catch('other'),
  model: S,
  purpose: S,
});

export const HarnessSchema = z.object({
  id: z
    .string()
    .nullish()
    .transform((v) => v || 'harness'),
  type: S,
  permissionMode: z.enum(['ask', 'auto-edit', 'auto', 'plan']).catch('ask'),
  hooks: L,
  contextPolicy: S,
});

export const AgentSchema = z.object({
  id: S,
  role: S,
  instructions: S,
  llm: S,
  skills: L,
  tools: L,
  parent: z
    .string()
    .nullish()
    .transform((v) => v || null),
  humanApproval: L,
});

export const SkillSchema = z.object({
  id: S,
  name: S,
  whenToUse: S,
  steps: L,
  files: L,
});

export const ToolSchema = z.object({
  id: S,
  name: S,
  io: S,
  risk: z.enum(RISKS).catch('read'),
  source: S,
});

export const McpSchema = z.object({
  id: S,
  name: S,
  transport: z.enum(['stdio', 'http']).catch('stdio'),
  command: S,
  provides: L,
  connect: z
    .string()
    .nullish()
    .transform((v) => v || null),
});

export const ConnectSchema = z.object({
  id: S,
  service: S,
  auth: z.enum(['oauth', 'apikey', 'none']).catch('none'),
  scope: z.enum(['read', 'write']).catch('read'),
  secretRef: S,
});

export const IssueSchema = z.object({
  severity: z.enum(['error', 'warn', 'info']).catch('info'),
  target: S,
  message: S,
  suggestion: S,
});

export const TaskSchema = z.object({
  goal: S,
  inputs: L,
  deliverables: L,
  constraints: L,
});

const arr = <T extends z.ZodTypeAny>(item: T) =>
  z
    .array(item)
    .nullish()
    .transform((v) => v ?? []);

export const ProjectSchema = z.object({
  version: z.number().catch(1),
  task: z.preprocess((v) => v ?? {}, TaskSchema),
  llms: arr(LlmSchema),
  harness: z.preprocess((v) => v ?? {}, HarnessSchema),
  agents: arr(AgentSchema),
  skills: arr(SkillSchema),
  tools: arr(ToolSchema),
  mcp: arr(McpSchema),
  connect: arr(ConnectSchema),
  choices: z
    .record(z.string(), z.enum(['user', 'llm-recommended']))
    .nullish()
    .transform((v) => v ?? {}),
  review: z.preprocess(
    (v) => v ?? {},
    z.object({
      issues: arr(IssueSchema),
      passedAt: z
        .string()
        .nullish()
        .transform((v) => v ?? null),
    }),
  ),
});

export type Llm = z.infer<typeof LlmSchema>;
export type Harness = z.infer<typeof HarnessSchema>;
export type Agent = z.infer<typeof AgentSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type Tool = z.infer<typeof ToolSchema>;
export type Mcp = z.infer<typeof McpSchema>;
export type Connect = z.infer<typeof ConnectSchema>;
export type Issue = z.infer<typeof IssueSchema>;
export type Project = z.infer<typeof ProjectSchema>;

export const ELEMENT_SCHEMAS = {
  llms: LlmSchema,
  harness: HarnessSchema,
  agents: AgentSchema,
  skills: SkillSchema,
  tools: ToolSchema,
  mcp: McpSchema,
  connect: ConnectSchema,
} as const;

export type Kind = keyof typeof ELEMENT_SCHEMAS;

const LIST_KINDS: Kind[] = ['llms', 'agents', 'skills', 'tools', 'mcp', 'connect'];
const PREFIX: Record<string, string> = {
  llms: 'l',
  agents: 'a',
  skills: 's',
  tools: 't',
  mcp: 'm',
  connect: 'c',
};

/** 외부에서 들어온 값(LLM 응답, 불러온 파일)을 검증하고 비어 있는 id를 채운다. */
export function normalizeProject(raw: unknown): Project {
  const p = ProjectSchema.parse(raw);
  for (const kind of LIST_KINDS) {
    const list = p[kind as 'llms'] as { id: string }[];
    const used = new Set(list.map((x) => x.id).filter(Boolean));
    let n = 1;
    for (const item of list) {
      if (item.id) continue;
      while (used.has(PREFIX[kind] + n)) n++;
      item.id = PREFIX[kind] + n;
      used.add(item.id);
    }
  }
  return p;
}

export function emptyProject(): Project {
  return normalizeProject({});
}
