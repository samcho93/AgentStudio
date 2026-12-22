import { useState, type ReactElement } from 'react';
import type { Candidate } from '../llm/studio';
import { itemsOf, nameOf, type Item } from '../core/model';
import type { Kind, Project } from '../core/schema';
import { FIELDS, type Field } from './fields';

interface Props {
  kind: Kind;
  label: string;
  item: Item;
  project: Project;
  choice: string | undefined;
  busy: boolean;
  candidates: Candidate[] | null;
  onChange: (patch: Item) => void;
  onRemove: () => void;
  onRecommend: () => void;
  onApply: (c: Candidate) => void;
  onClose: () => void;
}

function FieldInput({ f, item, project, onChange }: { f: Field; item: Item; project: Project; onChange: (patch: Item) => void }) {
  const v = item[f.key];
  const id = `f-${item.id}-${f.key}`;
  const refs = f.refKind ? itemsOf(project, f.refKind).filter((x) => x.id !== item.id) : [];

  let input: ReactElement;
  if (f.type === 'text') input = <input id={id} value={v ?? ''} onChange={(e) => onChange({ [f.key]: e.target.value })} />;
  else if (f.type === 'area') input = <textarea id={id} rows={3} value={v ?? ''} onChange={(e) => onChange({ [f.key]: e.target.value })} />;
  else if (f.type === 'select')
    input = (
      <select id={id} value={v} onChange={(e) => onChange({ [f.key]: e.target.value })}>
        {f.options!.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  else if (f.type === 'list')
    input = <textarea id={id} rows={3} value={(v as string[]).join('\n')} onChange={(e) => onChange({ [f.key]: e.target.value.split('\n') })} onBlur={(e) => onChange({ [f.key]: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />;
  else if (f.type === 'ref')
    input = (
      <select id={id} value={v ?? ''} onChange={(e) => onChange({ [f.key]: e.target.value || (f.key === 'llm' ? '' : null) })}>
        <option value="">(없음)</option>
        {refs.map((r) => (
          <option key={r.id} value={r.id}>
            {nameOf(f.refKind!, r)}
          </option>
        ))}
      </select>
    );
  else
    input = (
      <div className="checks" id={id}>
        {refs.length === 0 && <span className="muted">추가된 항목이 없습니다.</span>}
        {refs.map((r) => (
          <label key={r.id} className="check">
            <input
              type="checkbox"
              checked={(v as string[]).includes(r.id)}
              onChange={(e) => onChange({ [f.key]: e.target.checked ? [...v, r.id] : (v as string[]).filter((x) => x !== r.id) })}
            />
            {nameOf(f.refKind!, r)}
          </label>
        ))}
      </div>
    );

  return (
    <div className="field">
      <label htmlFor={id}>{f.label}</label>
      {input}
      {f.help && <div className="help">{f.help}</div>}
    </div>
  );
}

export function Editor(p: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <section className="panel editor" aria-label={`${p.label} 편집`}>
      <div className="panel-head">
        <h2>
          {p.label} · {nameOf(p.kind, p.item)}
        </h2>
        <div className="row">
          {p.choice && <span className={`tag ${p.choice === 'llm-recommended' ? 'tag-rec' : ''}`}>{p.choice === 'llm-recommended' ? 'LLM 추천 반영' : '직접 지정'}</span>}
          <button type="button" onClick={p.onClose}>닫기</button>
        </div>
      </div>

      <div className="fields">
        {FIELDS[p.kind].map((f) => (
          <FieldInput key={f.key} f={f} item={p.item} project={p.project} onChange={p.onChange} />
        ))}
      </div>

      <div className="row gap">
        <button type="button" className="primary" disabled={p.busy} onClick={p.onRecommend}>
          {p.busy ? '추천 받는 중…' : 'LLM 추천 받기'}
        </button>
        {p.kind !== 'harness' &&
          (confirmDelete ? (
            <>
              <button type="button" className="danger" onClick={p.onRemove}>정말 삭제</button>
              <button type="button" onClick={() => setConfirmDelete(false)}>취소</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)}>삭제</button>
          ))}
      </div>

      {p.candidates && (
        <div className="cands">
          <h3>추천 후보</h3>
          {p.candidates.map((c, i) => (
            <div key={i} className="cand">
              <div className="row between">
                <strong>{c.label || `후보 ${i + 1}`}</strong>
                <button type="button" onClick={() => p.onApply(c)}>이 후보 적용</button>
              </div>
              <p>{c.description}</p>
              <div className="pc">
                <ul>{c.pros.map((x, j) => <li key={j} className="pro">{x}</li>)}</ul>
                <ul>{c.cons.map((x, j) => <li key={j} className="con">{x}</li>)}</ul>
              </div>
              <pre className="patch">{JSON.stringify(c.patch, null, 2)}</pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
