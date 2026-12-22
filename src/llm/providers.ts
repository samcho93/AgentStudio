export type ProviderId = 'anthropic' | 'openai' | 'google';

export interface LlmConfig {
  provider: ProviderId;
  model: string;
  apiKey: string;
}

export const MODEL_SUGGESTIONS: Record<ProviderId, string[]> = {
  anthropic: ['claude-sonnet-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'],
  openai: [],
  google: [],
};

async function post(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  const text = await res.text();
  if (!res.ok) throw new Error(`LLM 호출 실패 (${res.status}): ${text.slice(0, 300)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('LLM 응답을 해석하지 못했습니다.');
  }
}

/** 제공자와 관계없이 "시스템 지시 + 사용자 입력 → 텍스트"로 호출한다. 키는 브라우저에서 제공자로 직접 전송된다. */
export async function callLlm(cfg: LlmConfig, system: string, user: string, signal?: AbortSignal): Promise<string> {
  if (!cfg.apiKey.trim()) throw new Error('설정에서 API 키를 입력하세요.');
  if (!cfg.model.trim()) throw new Error('설정에서 모델 이름을 입력하세요.');

  if (cfg.provider === 'anthropic') {
    const r = await post(
      'https://api.anthropic.com/v1/messages',
      {
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      { model: cfg.model, max_tokens: 8000, system, messages: [{ role: 'user', content: user }] },
      signal,
    );
    return (r.content ?? []).map((b: { text?: string }) => b.text ?? '').join('');
  }

  if (cfg.provider === 'openai') {
    const r = await post(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${cfg.apiKey}` },
      { model: cfg.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] },
      signal,
    );
    return r.choices?.[0]?.message?.content ?? '';
  }

  const r = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
    { 'x-goog-api-key': cfg.apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
    },
    signal,
  );
  return (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
}
