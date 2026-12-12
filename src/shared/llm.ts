import { PROVIDER_PRESETS } from './presets';
import type { ChatMessage } from './prompts';
import type { AiProfile } from './types';

export function resolveChatEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('未填写 API Base URL，请先在设置页配置模型接口。');
  }
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export function resolveModelName(profile: AiProfile, enableNativeWeb: boolean): string {
  const model = profile.model.trim();
  if (!model) {
    throw new Error(`配置「${profile.name}」未填写模型名称（Model）。`);
  }
  if (
    enableNativeWeb &&
    profile.preset === 'openrouter' &&
    profile.useOpenRouterOnline &&
    !model.endsWith(':online')
  ) {
    return `${model}:online`;
  }
  return model;
}

export function isProfileReady(profile: AiProfile | undefined): {
  ok: boolean;
  reason?: string;
} {
  if (!profile) {
    return { ok: false, reason: '未找到可用的 AI 接口配置，请先前往设置页配置。' };
  }
  if (!profile.baseUrl.trim()) {
    return { ok: false, reason: `配置「${profile.name}」缺少 Base URL。` };
  }
  if (!profile.model.trim()) {
    return { ok: false, reason: `配置「${profile.name}」缺少模型名称（Model）。` };
  }
  const preset = PROVIDER_PRESETS[profile.preset];
  if (preset?.requiresApiKey && !profile.apiKey.trim()) {
    return {
      ok: false,
      reason: `配置「${profile.name}」尚未填写 API Key，请点击右上角设置图标填入你的密钥（或切换至本地 Ollama）。`,
    };
  }
  return { ok: true };
}

function buildHeaders(profile: AiProfile): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (profile.apiKey.trim()) {
    headers.Authorization = `Bearer ${profile.apiKey.trim()}`;
  }
  if (profile.preset === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/cmjcmjcmj258-glitch/GW_GitHub';
    headers['X-Title'] = 'QuoteSnap';
  }
  return headers;
}

function formatHttpError(status: number, bodyText: string, profile: AiProfile): string {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string }; message?: string };
    detail = parsed?.error?.message || parsed?.message || '';
  } catch {
    detail = bodyText.slice(0, 180);
  }

  if (status === 401) {
    return `认证失败 (401)：请检查「${profile.name}」的 API Key 是否正确或已过期。${detail ? ` (${detail})` : ''}`;
  }
  if (status === 403 && (profile.preset === 'ollama' || profile.baseUrl.includes('localhost'))) {
    return `本地模型拒绝访问 (403)：请在启动 Ollama 时设置环境变量 OLLAMA_ORIGINS="*" 后重试。`;
  }
  if (status === 404) {
    return `接口或模型不存在 (404)：请检查 Base URL (${profile.baseUrl}) 与模型名 (${profile.model})。${detail ? ` (${detail})` : ''}`;
  }
  if (status === 429) {
    return `请求触发限流或余额不足 (429)：${detail || '请稍后再试或检查账户额度。'}`;
  }
  return `AI 接口返回错误 (${status})：${detail || '请检查网络与接口配置。'}`;
}

export async function callChatCompletion(params: {
  profile: AiProfile;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  enableNativeWeb?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const {
    profile,
    messages,
    temperature = profile.temperature ?? 0.5,
    maxTokens = 600,
    enableNativeWeb = false,
    signal,
  } = params;

  const endpoint = resolveChatEndpoint(profile.baseUrl);
  const model = resolveModelName(profile, enableNativeWeb);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(profile),
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    const hint =
      profile.preset === 'ollama' || profile.preset === 'lmstudio'
        ? '请确认本地模型服务已启动，且端口正确。'
        : '请检查网络连接或 Base URL 是否可访问。';
    throw new Error(`无法连接到 ${endpoint}：${hint}`);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(formatHttpError(response.status, text, profile));
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content || '';
}

export async function streamChatCompletion(params: {
  profile: AiProfile;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  enableNativeWeb?: boolean;
  signal?: AbortSignal;
  onDelta: (chunk: string, fullText: string) => void;
}): Promise<string> {
  const {
    profile,
    messages,
    temperature = profile.temperature ?? 0.7,
    maxTokens = 2200,
    enableNativeWeb = false,
    signal,
    onDelta,
  } = params;

  const endpoint = resolveChatEndpoint(profile.baseUrl);
  const model = resolveModelName(profile, enableNativeWeb);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(profile),
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      }),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    const hint =
      profile.preset === 'ollama' || profile.preset === 'lmstudio'
        ? '请确认本地模型服务已启动。'
        : '请检查网络连接或 Base URL。';
    throw new Error(`无法连接到 ${endpoint}：${hint}`);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(formatHttpError(response.status, text, profile));
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.body || contentType.includes('application/json')) {
    // Some OpenAI-compatible relays ignore stream=true and return plain JSON
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const full = data.choices?.[0]?.message?.content || '';
    if (full) onDelta(full, full);
    return full;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    sseBuffer += decoder.decode(value, { stream: true });
    const lines = sseBuffer.split('\n');
    sseBuffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{
            delta?: { content?: string };
            message?: { content?: string };
          }>;
        };
        const delta =
          parsed.choices?.[0]?.delta?.content ??
          parsed.choices?.[0]?.message?.content ??
          '';
        if (delta) {
          fullText += delta;
          onDelta(delta, fullText);
        }
      } catch {
        // ignore partial SSE JSON frames
      }
    }
  }

  return fullText;
}

export async function testProfileConnection(profile: AiProfile): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}> {
  const check = isProfileReady(profile);
  if (!check.ok) {
    return {
      ok: false,
      latencyMs: 0,
      model: profile.model,
      message: check.reason || '配置不完整',
    };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const content = await callChatCompletion({
      profile,
      messages: [
        { role: 'system', content: 'Reply with OK only.' },
        { role: 'user', content: 'ping' },
      ],
      maxTokens: 12,
      temperature: 0,
      enableNativeWeb: false,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    return {
      ok: true,
      latencyMs,
      model: profile.model,
      message: `连接成功（${latencyMs} ms）${content.trim() ? ` · 响应: ${content.trim().slice(0, 24)}` : ''}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    return {
      ok: false,
      latencyMs,
      model: profile.model,
      message: (err as Error)?.message || '连接测试失败',
    };
  } finally {
    clearTimeout(timeout);
  }
}
