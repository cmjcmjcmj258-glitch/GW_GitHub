import { describe, expect, it } from 'vitest';
import {
  deduplicateQuotes,
  extractStreamingQuotes,
  parseExpandedQueries,
} from '../shared/parser';

describe('extractStreamingQuotes', () => {
  it('extracts completed quote objects from an incomplete streaming JSON array', () => {
    const partialStream = `[
      {
        "text": "竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。",
        "translation": "",
        "author": "苏轼",
        "source": "《定风波》",
        "category": "poetry",
        "reason": "在风雨里保持松弛与笃定。",
        "sourceUrl": "https://zh.wikiquote.org/wiki/%E8%8B%8F%E8%BD%BC",
        "sourceTitle": "苏轼 - 维基语录",
        "verified": "web"
      },
      {
        "text": "世界上只有一种真正的英雄主义`;

    const quotes = extractStreamingQuotes(partialStream, 'web');
    expect(quotes).toHaveLength(1);
    expect(quotes[0].author).toBe('苏轼');
    expect(quotes[0].category).toBe('poetry');
    expect(quotes[0].verified).toBe('web');
    expect(quotes[0].sourceUrl).toContain('wikiquote.org');
  });

  it('handles markdown code fences, normalizes categories, and rejects non-http URLs', () => {
    const raw = `\`\`\`json
    [
      {
        "text": "Stay hungry, stay foolish.",
        "translation": "求知若饥，虚心若愚。",
        "author": "Steve Jobs",
        "source": "Stanford Commencement",
        "category": "名人名言",
        "reason": "保持好奇心。",
        "sourceUrl": "javascript:alert(1)",
        "verified": "web"
      }
    ]
    \`\`\``;

    const quotes = extractStreamingQuotes(raw, 'unverified');
    expect(quotes).toHaveLength(1);
    expect(quotes[0].category).toBe('quote');
    expect(quotes[0].sourceUrl).toBeUndefined();
    expect(quotes[0].verified).toBe('unverified');
    expect(quotes[0].translation).toBe('求知若饥，虚心若愚。');
  });

  it('deduplicates quotes ignoring punctuation differences', () => {
    const quotes = extractStreamingQuotes(
      JSON.stringify([
        { text: '念念不忘，必有回响。', author: '王家卫', source: '一代宗师', category: 'film', reason: 'a' },
        { text: '「念念不忘，必有回响」', author: '王家卫', source: '一代宗师', category: 'film', reason: 'b' },
      ])
    );
    expect(deduplicateQuotes(quotes)).toHaveLength(1);
  });
});

describe('parseExpandedQueries', () => {
  it('parses JSON object queries cleanly', () => {
    const queries = parseExpandedQueries(
      '{"queries":["加缪 荒诞 反抗 名言","深夜 坚持 古诗词","电影台词 不放弃"]}',
      '好累'
    );
    expect(queries).toEqual([
      '加缪 荒诞 反抗 名言',
      '深夜 坚持 古诗词',
      '电影台词 不放弃',
    ]);
  });

  it('falls back deterministically when output is malformed', () => {
    const queries = parseExpandedQueries('sorry I cannot output json', '雨夜失眠想找一句诗');
    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries[0]).toContain('雨夜失眠想找一句诗');
  });
});
