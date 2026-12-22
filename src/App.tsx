import { useMemo, useRef, useState } from 'react';
import { addElement, describe, itemsOf, LANES, nameOf, removeElement, updateElement, type Item } from './core/model';
import { checkProject, hasErrors } from './core/rules';
import { emptyProject, normalizeProject, type Issue, type Kind, type Project } from './core/schema';
import { EXAMPLES } from './examples';
import { TARGETS, zipFiles, type TargetId } from './export';
import { MODEL_SUGGESTIONS, type ProviderId } from './llm/providers';
import { applyPatch, proposeProject, recommendElement, reviewProject, type Candidate } from './llm/studio';
import { Editor } from './ui/Editor';
import { Graph } from './ui/Graph';
import { DEFAULT_SETTINGS, downloadBlob, loadDraft, loadSettings, saveDraft, saveSettings, type Settings } from './ui/settings';

const initialProject = (): Project => {
  const d = loadDraft();
  if (d) {
    try {
      return normalizeProject(d);
    } catch {
      /* 손상된 임시 저장본은 무시 */
    }
  }
  return emptyProject();
};

function ListArea({ id, value, onChange, rows = 3 }: { id: string; value: string[]; onChange: (v: string[]) => void; rows?: number }) {
  return (
    <textarea
      id={id}
      rows={rows}
      value={value.join('\n')}
      onChange={(e) => onChange(e.target.value.split('\n'))}
      onBlur={(e) => onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))}
    />
  );
}

const cleanProject = (p: Project): Project => {
  const f = (xs: string[]) => xs.map((s) => s.trim()).filter(Boolean);
  return { ...p, task: { goal: p.task.goal.trim(), inputs: f(p.task.inputs), deliverables: f(p.task.deliverables), constraints: f(p.task.constraints) } };
};

export function App() {
  const [project, setProjectRaw] = useState<Project>(initialProject);
  const [settings, setSettingsRaw] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [sel, setSel] = useState<{ kind: Kind; id: string } | null>(null);
  const [view, setView] = useState<'graph' | 'cards'>('graph');
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [llmIssues, setLlmIssues] = useState<Issue[] | null>(null);
  const [targetId, setTargetId] = useState<TargetId>('claude');
  const [previewPath, setPreviewPath] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const setProject = (p: Project) => {
    setProjectRaw(p);
    saveDraft(p);
  };
  const setSettings = (s: Settings) => {
    setSettingsRaw(s);
    saveSettings(s);
  };

  const ruleIssues = useMemo(() => checkProject(project), [project]);
  const blocked = hasErrors(ruleIssues);
  const target = TARGETS.find((t) => t.id === targetId)!;
  const files = useMemo(() => (blocked ? {} : target.export(cleanProject(project))), [project, target, blocked]);
  const filePaths = Object.keys(files);
  const shownPath = filePaths.includes(previewPath) ? previewPath : filePaths[0] ?? '';

  const selItem = sel ? itemsOf(project, sel.kind).find((x) => x.id === sel.id) : undefined;
  const selLane = sel ? LANES.find((l) => l.kind === sel.kind) : undefined;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  const onPropose = () =>
    run('propose', async () => {
      if (!project.task.goal.trim()) throw new Error('작업 목표를 먼저 입력하세요.');
      const p = await proposeProject(settings, cleanProject(project).task);
      const choices = Object.fromEntries([...p.llms, ...p.agents, ...p.skills, ...p.tools, ...p.mcp, ...p.connect].map((x) => [x.id, 'llm-recommended' as const]));
      choices.harness = 'llm-recommended';
      setProject({ ...p, choices });
      setSel(null);
      setCandidates(null);
      setLlmIssues(null);
    });

  const onRecommend = () =>
    run('recommend', async () => {
      if (!sel) return;
      setCandidates(await recommendElement(settings, cleanProject(project), sel.kind, sel.id));
    });

  const onApply = (c: Candidate) => {
    if (!sel || !selItem) return;
    try {
      const merged = applyPatch(sel.kind, selItem, c.patch);
      const next = updateElement(project, sel.kind, sel.id, merged);
      setProject({ ...next, choices: { ...next.choices, [sel.id]: 'llm-recommended' } });
      setCandidates(null);
    } catch {
      setError('추천 후보를 적용하지 못했습니다. 형식이 맞지 않습니다.');
    }
  };

  const onReview = () =>
    run('review', async () => {
      setLlmIssues(await reviewProject(settings, cleanProject(project)));
    });

  const select = (kind: Kind, id: string) => {
    setSel({ kind, id });
    setCandidates(null);
  };

  const onAddKind = (kind: Kind) => {
    const r = addElement(project, kind);
    setProject(r.project);
    select(kind, r.id);
  };

  const jumpTo = (target: string) => {
    const [k, id] = target.split(':');
    if (k && id && LANES.some((l) => l.kind === k) && itemsOf(project, k as Kind).some((x) => x.id === id)) select(k as Kind, id);
  };

  const onSaveFile = () => downloadBlob(new Blob([JSON.stringify(cleanProject(project), null, 2)], { type: 'application/json' }), 'agent-studio-project.json');
  const onLoadFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      setProject(normalizeProject(JSON.parse(await f.text())));
      setSel(null);
      setLlmIssues(null);
      setError('');
    } catch {
      setError('프로젝트 파일을 읽지 못했습니다.');
    }
  };

  const onExport = async () => {
    const blob = await zipFiles(files);
    downloadBlob(blob, `agent-studio-${target.id}.zip`);
    setProject({ ...project, review: { ...project.review, passedAt: new Date().toISOString() } });
  };

  const onNew = () => {
    if (!window.confirm('현재 구성을 지우고 새로 시작할까요? (먼저 저장해 두세요)')) return;
    setProject(emptyProject());
    setSel(null);
    setLlmIssues(null);
    setCandidates(null);
  };

  const hasProvider = settings.apiKey.trim().length > 0;

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>에이전트 스튜디오</h1>
          <p className="muted">작업을 입력하면 LLM·Harness·Agent·Skill·Tool·MCP·Connect 구성을 만들고, 검토 후 작업지시서로 내보냅니다.</p>
        </div>
        <div className="row gap wrap">
          <select aria-label="예제 불러오기" value="" onChange={(e) => { const ex = EXAMPLES[Number(e.target.value)]; if (ex) { setProject(ex.project); setSel(null); setLlmIssues(null); } }}>
            <option value="">예제 불러오기…</option>
            {EXAMPLES.map((ex, i) => (
              <option key={ex.title} value={i}>{ex.title}</option>
            ))}
          </select>
          <button type="button" onClick={onSaveFile}>프로젝트 저장</button>
          <button type="button" onClick={() => fileRef.current?.click()}>불러오기</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { onLoadFile(e.target.files?.[0]); e.target.value = ''; }} />
          <button type="button" onClick={onNew}>새로 만들기</button>
          <button type="button" className={hasProvider ? '' : 'attn'} onClick={() => setShowSettings(!showSettings)}>
            LLM 설정{hasProvider ? '' : ' (키 필요)'}
          </button>
        </div>
      </header>

      {showSettings && (
        <section className="panel" aria-label="LLM 설정">
          <h2>LLM 설정</h2>
          <p className="muted">키는 이 브라우저에서 선택한 제공자에게 직접 전송됩니다. 서버로 보내거나 프로젝트 파일에 저장하지 않습니다.</p>
          <div className="grid3">
            <div className="field">
              <label htmlFor="prov">제공자</label>
              <select id="prov" value={settings.provider} onChange={(e) => setSettings({ ...settings, provider: e.target.value as ProviderId, model: MODEL_SUGGESTIONS[e.target.value as ProviderId][0] ?? '' })}>
                <option value="anthropic">Claude API</option>
                <option value="openai">OpenAI API</option>
                <option value="google">Gemini API</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="model">모델</label>
              <input id="model" list="models" value={settings.model} onChange={(e) => setSettings({ ...settings, model: e.target.value })} placeholder="모델 이름 입력" />
              <datalist id="models">
                {MODEL_SUGGESTIONS[settings.provider].map((m) => <option key={m} value={m} />)}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="key">API 키</label>
              <input id="key" type="password" autoComplete="off" value={settings.apiKey} onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })} />
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={settings.remember} onChange={(e) => setSettings({ ...settings, remember: e.target.checked })} />
            이 브라우저에 키 기억하기 (공용 PC에서는 끄세요)
          </label>
          <button type="button" onClick={() => { setSettings({ ...DEFAULT_SETTINGS }); }}>설정 초기화</button>
        </section>
      )}

      {error && <div className="alert" role="alert">{error}</div>}

      {/* 1. 작업 입력 */}
      <section className="panel" aria-label="작업 입력">
        <div className="panel-head">
          <h2><span className="step">1</span> 작업 입력</h2>
          <button type="button" className="primary" disabled={!!busy || !hasProvider} onClick={onPropose} title={hasProvider ? '' : 'LLM 설정에서 API 키를 입력하세요'}>
            {busy === 'propose' ? '구성안 만드는 중…' : 'LLM으로 구성 제안'}
          </button>
        </div>
        <div className="field">
          <label htmlFor="goal">하려는 작업 (목표)</label>
          <textarea id="goal" rows={3} value={project.task.goal} onChange={(e) => setProject({ ...project, task: { ...project.task, goal: e.target.value } })} placeholder="예: 직업교육 컨설팅 기업에서 RFP를 받아 사내 제안서 자료로 제안서 초안을 작성한다." />
        </div>
        <div className="grid3">
          <div className="field">
            <label htmlFor="inputs">입력 자료 (한 줄에 하나)</label>
            <ListArea id="inputs" value={project.task.inputs} onChange={(v) => setProject({ ...project, task: { ...project.task, inputs: v } })} />
          </div>
          <div className="field">
            <label htmlFor="deliv">원하는 결과물</label>
            <ListArea id="deliv" value={project.task.deliverables} onChange={(v) => setProject({ ...project, task: { ...project.task, deliverables: v } })} />
          </div>
          <div className="field">
            <label htmlFor="cons">제약 (보안, 예산, 사용 모델 등)</label>
            <ListArea id="cons" value={project.task.constraints} onChange={(v) => setProject({ ...project, task: { ...project.task, constraints: v } })} />
          </div>
        </div>
        <p className="muted">LLM 없이 시작하려면 예제를 불러오거나 아래 구성도에서 요소를 직접 추가하세요.</p>
      </section>

      {/* 2. 구성도 */}
      <section className="panel" aria-label="구성도">
        <div className="panel-head">
          <h2><span className="step">2</span> 구성도</h2>
          <div className="legend">
            <div className="tabs" role="tablist" aria-label="구성도 보기 방식">
              <button type="button" role="tab" aria-selected={view === 'graph'} className={view === 'graph' ? 'tab on' : 'tab'} onClick={() => setView('graph')}>관계도</button>
              <button type="button" role="tab" aria-selected={view === 'cards'} className={view === 'cards' ? 'tab on' : 'tab'} onClick={() => setView('cards')}>카드 목록</button>
            </div>
            <span className="tag tag-rec">LLM 추천</span>
            <span className="tag">직접 지정</span>
          </div>
        </div>
        {view === 'graph' && (
          <>
            <div className="graph-add" role="group" aria-label="요소 추가">
              <span className="muted">요소 추가</span>
              {LANES.filter((l) => l.kind !== 'harness').map((l) => (
                <button key={l.kind} type="button" className="add" onClick={() => onAddKind(l.kind)}>+ {l.label}</button>
              ))}
            </div>
            <Graph project={project} issues={ruleIssues} sel={sel} onSelect={select} />
          </>
        )}
        <div className="lanes" hidden={view !== 'cards'}>
          {LANES.map((lane) => {
            const items = itemsOf(project, lane.kind);
            return (
              <div key={lane.kind} className="lane">
                <div className="lane-head">
                  <strong>{lane.label}</strong>
                  <span className="muted">{lane.hint}</span>
                </div>
                {items.map((it: Item) => {
                  const active = sel?.kind === lane.kind && sel.id === it.id;
                  const ch = project.choices[it.id];
                  return (
                    <button key={it.id} type="button" className={`card ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => select(lane.kind, it.id)}>
                      <span className="card-title">{nameOf(lane.kind, it)}</span>
                      {describe(project, lane.kind, it).map((d, i) => (
                        <span key={i} className="card-sub">{d}</span>
                      ))}
                      {ch && <span className={`tag ${ch === 'llm-recommended' ? 'tag-rec' : ''}`}>{ch === 'llm-recommended' ? 'LLM 추천' : '직접 지정'}</span>}
                    </button>
                  );
                })}
                {lane.kind !== 'harness' && (
                  <button type="button" className="add" onClick={() => { const r = addElement(project, lane.kind); setProject(r.project); select(lane.kind, r.id); }}>
                    + 추가
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="muted rel">관계: Harness가 Agent를 실행 → Agent가 Skill·Tool 사용 → Tool은 직접 구현하거나 MCP로 제공 → 외부 서비스는 Connect로 연결</p>
      </section>

      {sel && selItem && selLane && (
        <Editor
          key={`${sel.kind}:${sel.id}`}
          kind={sel.kind}
          label={selLane.label}
          item={selItem}
          project={project}
          choice={project.choices[sel.id]}
          busy={busy === 'recommend'}
          candidates={candidates}
          onChange={(patch) => setProject(updateElement(project, sel.kind, sel.id, patch))}
          onRemove={() => { setProject(removeElement(project, sel.kind, sel.id)); setSel(null); }}
          onRecommend={onRecommend}
          onApply={onApply}
          onClose={() => setSel(null)}
        />
      )}

      {/* 3. 검토 */}
      <section className="panel" aria-label="구성 검토">
        <div className="panel-head">
          <h2><span className="step">3</span> 구성 검토</h2>
          <button type="button" disabled={!!busy || !hasProvider} onClick={onReview}>{busy === 'review' ? '검토 중…' : 'LLM 검토 받기'}</button>
        </div>
        <h3>규칙 검사 <span className={`badge ${blocked ? 'bad' : 'ok'}`}>{blocked ? '오류 있음 — 출력 불가' : '오류 없음'}</span></h3>
        <IssueList issues={ruleIssues} onJump={jumpTo} empty="발견된 문제가 없습니다." />
        {llmIssues && (
          <>
            <h3>LLM 검토 <span className="muted">(참고용, 출력을 막지 않음)</span></h3>
            <IssueList issues={llmIssues} onJump={jumpTo} empty="LLM이 지적한 문제가 없습니다." />
          </>
        )}
      </section>

      {/* 4. 출력 */}
      <section className="panel" aria-label="작업지시서 출력">
        <div className="panel-head">
          <h2><span className="step">4</span> 작업지시서 출력</h2>
          <button type="button" className="primary" disabled={blocked || filePaths.length === 0} onClick={onExport}>zip으로 내려받기</button>
        </div>
        <div className="tabs" role="tablist">
          {TARGETS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === targetId} className={t.id === targetId ? 'tab on' : 'tab'} onClick={() => setTargetId(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="muted">{target.note}</p>
        {blocked ? (
          <div className="alert">검토에서 오류를 해결하면 미리보기와 다운로드가 열립니다.</div>
        ) : (
          <div className="preview">
            <ul className="filelist">
              {filePaths.map((fp) => (
                <li key={fp}>
                  <button type="button" className={fp === shownPath ? 'file on' : 'file'} onClick={() => setPreviewPath(fp)}>{fp}</button>
                </li>
              ))}
            </ul>
            <pre className="filebody" tabIndex={0}>{files[shownPath]}</pre>
          </div>
        )}
      </section>
    </div>
  );
}

function IssueList({ issues, onJump, empty }: { issues: Issue[]; onJump: (t: string) => void; empty: string }) {
  if (issues.length === 0) return <p className="muted">{empty}</p>;
  const label = { error: '오류', warn: '경고', info: '참고' } as const;
  return (
    <ul className="issues">
      {issues.map((i, k) => (
        <li key={k} className={`issue ${i.severity}`}>
          <span className="sev">{label[i.severity]}</span>
          <div>
            <div>{i.message}</div>
            {i.suggestion && <div className="muted">{i.suggestion}</div>}
          </div>
          {i.target.includes(':') && <button type="button" onClick={() => onJump(i.target)}>이동</button>}
        </li>
      ))}
    </ul>
  );
}
