import { useMemo, useState, type KeyboardEvent } from 'react';
import { APPROVAL_COLOR, buildGraph, clip, EDGE_STYLE, neighborKeys, NODE_H, NODE_STYLE, NODE_W, type EdgeType, type GNode } from '../core/graph';
import type { Issue, Kind, Project } from '../core/schema';

interface Props {
  project: Project;
  issues: Issue[];
  sel: { kind: Kind; id: string } | null;
  onSelect: (kind: Kind, id: string) => void;
}

const SEVERITY_MARK = { error: { text: '✕', fill: '#a31d1d', name: '오류' }, warn: { text: '!', fill: '#9a3f00', name: '경고' } } as const;

/** 7개 요소의 관계를 노드와 링크로 보여 주는 관계도. 노드를 누르면 편집 패널이 열린다. */
export function Graph({ project, issues, sel, onSelect }: Props) {
  const g = useMemo(() => buildGraph(project, issues), [project, issues]);
  const [hot, setHot] = useState<string | null>(null);
  const selKey = sel ? `${sel.kind}:${sel.id}` : null;
  const focusKey = hot ?? selKey;
  const near = useMemo(() => (focusKey ? neighborKeys(g.edges, focusKey) : null), [g.edges, focusKey]);
  const nodeByKey = useMemo(() => new Map(g.nodes.map((n) => [n.key, n])), [g.nodes]);

  const edgeOn = (from: string, to: string) => !focusKey || from === focusKey || to === focusKey;
  const press = (e: KeyboardEvent, n: GNode) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(n.kind, n.id);
    }
  };

  return (
    <div>
      <ul className="graph-legend" aria-label="선 종류">
        {(Object.keys(EDGE_STYLE) as EdgeType[]).map((t) => (
          <li key={t}>
            <svg width="30" height="10" aria-hidden="true">
              <line x1="1" y1="5" x2="29" y2="5" stroke={EDGE_STYLE[t].color} strokeWidth="2.5" strokeDasharray={EDGE_STYLE[t].dash} />
            </svg>
            <span><strong>{EDGE_STYLE[t].label}</strong> <span className="muted">{EDGE_STYLE[t].hint}</span></span>
          </li>
        ))}
        <li>
          <svg width="30" height="10" aria-hidden="true">
            <line x1="1" y1="5" x2="29" y2="5" stroke={APPROVAL_COLOR} strokeWidth="4" />
          </svg>
          <span><strong>승인</strong> <span className="muted">사람 승인이 필요한 Tool 사용</span></span>
        </li>
      </ul>

      <div className="graph-wrap">
        <svg
          viewBox={`0 0 ${g.width} ${g.height}`}
          width="100%"
          style={{ minWidth: 900, display: 'block' }}
          role="group"
          aria-label="구성 관계도"
          onMouseLeave={() => setHot(null)}
        >
          <defs>
            {(Object.keys(EDGE_STYLE) as EdgeType[]).map((t) => (
              <marker key={t} id={`arrow-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={EDGE_STYLE[t].color} />
              </marker>
            ))}
            <marker id="arrow-approval" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="11" markerHeight="11" orient="auto" markerUnits="userSpaceOnUse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={APPROVAL_COLOR} />
            </marker>
          </defs>

          {/* 열 안의 요소 종류 이름 */}
          {g.bands.map((b) => (
            <g key={b.kind}>
              <text x={b.x} y={b.y + 15} className="g-band">{b.label}</text>
              {b.count === 0 && (
                <text x={b.x + 4} y={b.y + 26 + NODE_H / 2 + 4} className="g-empty">(없음)</text>
              )}
            </g>
          ))}

          {/* 링크 */}
          {g.edges.map((e) => {
            const st = EDGE_STYLE[e.type];
            const on = edgeOn(e.from, e.to);
            const color = e.approval ? APPROVAL_COLOR : st.color;
            return (
              <g key={e.key} opacity={on ? 1 : 0.1}>
                <path
                  d={e.d}
                  fill="none"
                  stroke={color}
                  strokeWidth={e.approval ? 3.5 : on && focusKey ? 2.6 : 1.8}
                  strokeDasharray={e.approval ? undefined : st.dash}
                  markerEnd={`url(#arrow-${e.approval ? 'approval' : e.type})`}
                />
                {e.approval && (
                  <g>
                    <rect x={e.mid.x - 15} y={e.mid.y - 9} width="30" height="18" rx="9" fill="#fff" stroke={APPROVAL_COLOR} />
                    <text x={e.mid.x} y={e.mid.y + 4} textAnchor="middle" className="g-approval">승인</text>
                  </g>
                )}
              </g>
            );
          })}

          {/* 노드 */}
          {g.nodes.map((n) => {
            const st = NODE_STYLE[n.kind];
            const active = n.key === selKey;
            const dim = near ? !near.has(n.key) : false;
            const mark = n.severity ? SEVERITY_MARK[n.severity] : null;
            const label = `${n.label} (${n.kind}) ${n.sub}`.trim();
            return (
              <g
                key={n.key}
                className="gnode"
                transform={`translate(${n.x} ${n.y})`}
                opacity={dim ? 0.3 : 1}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={mark ? `${label} — ${mark.name} 있음` : label}
                onClick={() => onSelect(n.kind, n.id)}
                onKeyDown={(e) => press(e, n)}
                onMouseEnter={() => setHot(n.key)}
                onFocus={() => setHot(n.key)}
                onBlur={() => setHot(null)}
              >
                <title>{`${n.label}\n${n.sub}`}</title>
                <rect className="box" width={NODE_W} height={NODE_H} rx="9" fill={st.fill} stroke={active ? '#1b2430' : st.stroke} strokeWidth={active ? 3.5 : 1.6} />
                <text x="10" y="19" className="g-title">{clip(n.label, 21)}</text>
                <text x="10" y="35" className="g-sub">{clip(n.sub, 25)}</text>
                {n.recommended && (
                  <g>
                    <rect x={NODE_W - 38} y="-8" width="34" height="15" rx="7.5" fill="#ffe7d1" stroke={APPROVAL_COLOR} />
                    <text x={NODE_W - 21} y="3" textAnchor="middle" className="g-rec">추천</text>
                  </g>
                )}
                {mark && (
                  <g>
                    <circle cx="0" cy="0" r="9" fill={mark.fill} stroke="#fff" strokeWidth="2" />
                    <text x="0" y="4" textAnchor="middle" className="g-mark">{mark.text}</text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <details className="graph-list">
        <summary>관계 목록으로 보기 ({g.edges.length}개)</summary>
        {g.edges.length === 0 ? (
          <p className="muted">아직 이어진 요소가 없습니다. 요소를 추가하고 Agent에서 LLM·Skill·Tool을 지정하면 선이 생깁니다.</p>
        ) : (
          <ul>
            {g.edges.map((e) => {
              const a = nodeByKey.get(e.from)!;
              const b = nodeByKey.get(e.to)!;
              return (
                <li key={e.key}>
                  {a.label} <span className="muted">({a.kind})</span> → {b.label} <span className="muted">({b.kind})</span> · {EDGE_STYLE[e.type].label}
                  {e.approval ? ' · 사람 승인 필요' : ''}
                </li>
              );
            })}
          </ul>
        )}
      </details>
    </div>
  );
}
