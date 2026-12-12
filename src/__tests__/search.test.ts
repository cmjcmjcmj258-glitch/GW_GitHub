import { describe, expect, it } from 'vitest';
import {
  parseDuckDuckGoHtml,
  rankAndDeduplicateHits,
} from '../shared/search';
import type { SearchHit } from '../shared/types';

describe('parseDuckDuckGoHtml', () => {
  it('extracts unwrapped target URLs, titles, and clean snippets without DOMParser', () => {
    const sampleHtml = `
      <div class="result">
        <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fzh.wikiquote.org%2Fwiki%2F%E9%B2%81%E8%BF%85">鲁迅 - <b>维基语录</b></a>
        <a class="result__snippet">其实地上本没有路，走的人多了，也便成了路。&quot;故乡&quot;</a>
      </div>
    `;
    const hits = parseDuckDuckGoHtml(sampleHtml, '鲁迅 路 名言');
    expect(hits).toHaveLength(1);
    expect(hits[0].url).toBe('https://zh.wikiquote.org/wiki/%E9%B2%81%E8%BF%85');
    expect(hits[0].title).toBe('鲁迅 - 维基语录');
    expect(hits[0].snippet).toContain('其实地上本没有路');
    expect(hits[0].snippet).toContain('"故乡"');
  });
});

describe('rankAndDeduplicateHits', () => {
  it('prioritizes authoritative quote/literature domains and removes duplicate URLs', () => {
    const hits: SearchHit[] = [
      {
        title: 'Random blog',
        snippet: 'short',
        url: 'https://random-blog.example/post/1',
        provider: 'duckduckgo',
        query: 'q',
      },
      {
        title: 'Wikiquote entry',
        snippet: '这是一条长度足够且来自权威语录库的详细摘录内容，包含原著出处与年代说明。',
        url: 'https://zh.wikiquote.org/wiki/Albert_Camus',
        provider: 'wikiquote_zh',
        query: 'q',
      },
      {
        title: 'Duplicate Wikiquote',
        snippet: 'dup',
        url: 'https://zh.wikiquote.org/wiki/Albert_Camus/',
        provider: 'serper',
        query: 'q',
      },
    ];

    const ranked = rankAndDeduplicateHits(hits);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].url).toContain('wikiquote.org');
  });
});
