import type { Project } from '../core/schema';
import type { LlmConfig } from '../llm/providers';

const KEY_SETTINGS = 'agent-studio.settings';
const KEY_PROJECT = 'agent-studio.project';

export interface Settings extends LlmConfig {
  remember: boolean;
}

export const DEFAULT_SETTINGS: Settings = { provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: '', remember: false };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* 저장소를 쓸 수 없는 환경 */
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(s: Settings) {
  try {
    // 키는 사용자가 "기억하기"를 켠 경우에만 이 브라우저에 저장한다.
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(s.remember ? s : { ...s, apiKey: '' }));
  } catch {
    /* 무시 */
  }
}

export function loadDraft(): unknown | null {
  try {
    const raw = localStorage.getItem(KEY_PROJECT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(p: Project) {
  try {
    localStorage.setItem(KEY_PROJECT, JSON.stringify(p));
  } catch {
    /* 무시 */
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
