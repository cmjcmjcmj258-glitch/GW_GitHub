import { describe, expect, it } from 'vitest';
import {
  isProfileReady,
  resolveChatEndpoint,
  resolveModelName,
} from '../shared/llm';
import { createProfileFromPreset, formatQuoteForCopy } from '../shared/presets';
import type { QuoteItem } from '../shared/types';

describe('LLM endpoint & model resolution', () => {
  it('normalizes OpenAI-compatible chat endpoints', () => {
    expect(resolveChatEndpoint('https://api.deepseek.com/v1/')).toBe(
      'https://api.deepseek.com/v1/chat/completions'
    );
    expect(
      resolveChatEndpoint('https://proxy.example/v1/chat/completions')
    ).toBe('https://proxy.example/v1/chat/completions');
  });

  it('appends :online suffix for OpenRouter when native web search is enabled', () => {
    const profile = createProfileFromPreset('openrouter');
    profile.model = 'openai/gpt-4o-mini';
    profile.useOpenRouterOnline = true;

    expect(resolveModelName(profile, true)).toBe('openai/gpt-4o-mini:online');
    expect(resolveModelName(profile, false)).toBe('openai/gpt-4o-mini');
  });

  it('allows Ollama without API key while requiring API key for DeepSeek', () => {
    const ollama = createProfileFromPreset('ollama');
    expect(isProfileReady(ollama).ok).toBe(true);

    const deepseek = createProfileFromPreset('deepseek');
    expect(isProfileReady(deepseek).ok).toBe(false);
  });
});

describe('formatQuoteForCopy', () => {
  const sample: QuoteItem = {
    id: '1',
    text: '竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。',
    author: '苏轼',
    source: '定风波',
    category: 'poetry',
    reason: '豁达',
    verified: 'web',
  };

  it('formats quote with different copy templates', () => {
    expect(formatQuoteForCopy(sample, 'quote_only')).toBe(sample.text);
    expect(formatQuoteForCopy(sample, 'quote_author')).toContain('苏轼《定风波》');
    expect(formatQuoteForCopy(sample, 'quote_full')).toContain('苏轼 · 定风波');
  });
});
