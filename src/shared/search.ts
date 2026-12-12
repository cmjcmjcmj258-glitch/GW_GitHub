import type { SearchConfig, SearchHit, SearchProviderSummary } from './types';

const PROVIDER_TIMEOUT_MS = 5000;

const PREFERRED_DOMAINS = [
  'wikiquote.org',
  'wikipedia.org',
  'gushiwen',
  'shicimingju',
  'douban.com',
  'goodreads.com',
  'poetryfoundation.org',
  'genius.com',
  'mojim.com',
  'imdb.com',
];

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  outerSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

export async function searchWikiquote(
  query: string,
  lang: 'zh' | 'en',
  signal?: AbortSignal
): Promise<SearchHit[]> {
  const host = lang === 'zh' ? 'zh.wikiquote.org' : 'en.wikiquote.org';
  const endpoint = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=4&srprop=snippet&format=json&origin=*`;

  const res = await fetchWithTimeout(endpoint, { method: 'GET' }, PROVIDER_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new Error(`Wikiquote(${lang}) HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  const rows = data.query?.search || [];
  return rows.map((row) => ({
    title: `${row.title} - 维基语录`,
    snippet: stripHtmlTags(row.snippet || ''),
    url: `https://${host}/wiki/${encodeURIComponent(row.title.replace(/ /g, '_'))}`,
    provider: lang === 'zh' ? 'wikiquote_zh' : 'wikiquote_en',
    query,
  }));
}

export function parseDuckDuckGoHtml(html: string, query: string): SearchHit[] {
  const hits: SearchHit[] = [];
  const linkRegex =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex =
    /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i;

  const linkMatches = Array.from(html.matchAll(linkRegex));

  for (let i = 0; i < linkMatches.length && hits.length < 5; i++) {
    const match = linkMatches[i];
    const startIdx = (match.index ?? 0) + match[0].length;
    const endIdx =
      i + 1 < linkMatches.length
        ? (linkMatches[i + 1].index ?? startIdx + 1500)
        : startIdx + 1500;
    const windowSlice = html.slice(startIdx, Math.min(endIdx, startIdx + 2000));

    let href = match[1] || '';
    try {
      const normalized = href.startsWith('//') ? `https:${href}` : href;
      const parsed = new URL(normalized, 'https://duckduckgo.com');
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) {
        const target = new URL(uddg);
        href = target.toString();
      } else if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        href = parsed.toString();
      }
    } catch {
      continue;
    }

    if (!href.startsWith('http://') && !href.startsWith('https://')) continue;

    const title = stripHtmlTags(match[2] || '');
    const snippetMatch = windowSlice.match(snippetRegex);
    const snippet = stripHtmlTags(snippetMatch?.[1] || '');
    if (!title && !snippet) continue;

    hits.push({
      title,
      snippet,
      url: href,
      provider: 'duckduckgo',
      query,
    });
  }

  return hits;
}

export async function searchDuckDuckGo(
  query: string,
  signal?: AbortSignal
): Promise<SearchHit[]> {
  const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    },
    PROVIDER_TIMEOUT_MS,
    signal
  );
  if (!res.ok) {
    throw new Error(`DuckDuckGo HTTP ${res.status}`);
  }
  const html = await res.text();
  return parseDuckDuckGoHtml(html, query);
}

export async function searchSerper(
  query: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<SearchHit[]> {
  const hasCjk = /[\u4e00-\u9fff]/.test(query);
  const res = await fetchWithTimeout(
    'https://google.serper.dev/search',
    {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: query,
        num: 5,
        hl: hasCjk ? 'zh-cn' : 'en',
        gl: hasCjk ? 'cn' : 'us',
      }),
    },
    PROVIDER_TIMEOUT_MS,
    signal
  );

  if (!res.ok) {
    throw new Error(`Serper HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    organic?: Array<{ title?: string; snippet?: string; link?: string }>;
  };

  return (data.organic || [])
    .filter((item) => item.link && (item.title || item.snippet))
    .map((item) => ({
      title: item.title || '',
      snippet: item.snippet || '',
      url: item.link || '',
      provider: 'serper',
      query,
    }));
}

export async function searchTavily(
  query: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<SearchHit[]> {
  const res = await fetchWithTimeout(
    'https://api.tavily.com/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey.trim(),
        query,
        search_depth: 'basic',
        max_results: 5,
        include_answer: false,
      }),
    },
    PROVIDER_TIMEOUT_MS,
    signal
  );

  if (!res.ok) {
    throw new Error(`Tavily HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    results?: Array<{ title?: string; content?: string; url?: string }>;
  };

  return (data.results || [])
    .filter((item) => item.url && (item.title || item.content))
    .map((item) => ({
      title: item.title || '',
      snippet: (item.content || '').slice(0, 320),
      url: item.url || '',
      provider: 'tavily',
      query,
    }));
}

export async function searchSearXNG(
  query: string,
  baseUrl: string,
  signal?: AbortSignal
): Promise<SearchHit[]> {
  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');
  const endpoint = `${normalizedBase}/search?q=${encodeURIComponent(
    query
  )}&format=json&language=auto`;

  const res = await fetchWithTimeout(endpoint, { method: 'GET' }, PROVIDER_TIMEOUT_MS, signal);
  if (!res.ok) {
    throw new Error(`SearXNG HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    results?: Array<{ title?: string; content?: string; url?: string }>;
  };

  return (data.results || [])
    .slice(0, 5)
    .filter((item) => item.url && (item.title || item.content))
    .map((item) => ({
      title: item.title || '',
      snippet: stripHtmlTags(item.content || '').slice(0, 320),
      url: item.url || '',
      provider: 'searxng',
      query,
    }));
}

function scoreHit(hit: SearchHit): number {
  let score = 0;
  const lowerUrl = hit.url.toLowerCase();
  for (const domain of PREFERRED_DOMAINS) {
    if (lowerUrl.includes(domain)) {
      score += 5;
      break;
    }
  }
  if (hit.provider === 'serper' || hit.provider === 'tavily') score += 3;
  if (hit.provider === 'wikiquote_zh' || hit.provider === 'wikiquote_en') score += 2;
  if (hit.snippet.length >= 40) score += 1;
  return score;
}

export function rankAndDeduplicateHits(hits: SearchHit[]): SearchHit[] {
  const seenUrls = new Set<string>();
  const unique: SearchHit[] = [];

  for (const hit of hits) {
    const key = hit.url.trim().replace(/\/$/, '').toLowerCase();
    if (!key || seenUrls.has(key)) continue;
    seenUrls.add(key);
    unique.push(hit);
  }

  return unique.sort((a, b) => scoreHit(b) - scoreHit(a));
}

export async function runMultiSourceSearch(params: {
  queries: string[];
  config: SearchConfig;
  signal?: AbortSignal;
}): Promise<{
  hits: SearchHit[];
  summaries: SearchProviderSummary[];
}> {
  const { queries, config, signal } = params;
  const trimmedQueries = queries.map((q) => q.trim()).filter(Boolean).slice(0, 3);
  if (trimmedQueries.length === 0) {
    return { hits: [], summaries: [] };
  }

  const tasks: Array<{ provider: string; run: () => Promise<SearchHit[]> }> = [];

  const hasSerper = Boolean(config.serperApiKey.trim());
  const hasTavily = Boolean(config.tavilyApiKey.trim());
  const hasSearxng = Boolean(config.searxngUrl.trim());

  if (hasSerper) {
    for (const q of trimmedQueries) {
      tasks.push({
        provider: 'Serper',
        run: () => searchSerper(q, config.serperApiKey, signal),
      });
    }
  }

  if (hasTavily) {
    for (const q of trimmedQueries) {
      tasks.push({
        provider: 'Tavily',
        run: () => searchTavily(q, config.tavilyApiKey, signal),
      });
    }
  }

  if (hasSearxng) {
    for (const q of trimmedQueries) {
      tasks.push({
        provider: 'SearXNG',
        run: () => searchSearXNG(q, config.searxngUrl, signal),
      });
    }
  }

  if (config.enableWikiquote) {
    // Run Wikiquote ZH on up to 2 queries and EN on any ASCII-heavy or first query
    const cjkQueries = trimmedQueries.filter((q) => /[\u4e00-\u9fff]/.test(q)).slice(0, 2);
    const enQueries = trimmedQueries.filter((q) => /[a-zA-Z]{3,}/.test(q)).slice(0, 1);

    for (const q of cjkQueries.length > 0 ? cjkQueries : trimmedQueries.slice(0, 1)) {
      tasks.push({
        provider: '维基语录',
        run: () => searchWikiquote(q, 'zh', signal),
      });
    }
    for (const q of enQueries) {
      tasks.push({
        provider: 'Wikiquote EN',
        run: () => searchWikiquote(q, 'en', signal),
      });
    }
  }

  if (config.enableDuckDuckGo && !hasSerper && !hasTavily) {
    // Use DuckDuckGo free fallback when no paid search API is configured
    for (const q of trimmedQueries.slice(0, 2)) {
      tasks.push({
        provider: 'DuckDuckGo',
        run: () => searchDuckDuckGo(q, signal),
      });
    }
  } else if (config.enableDuckDuckGo && (hasSerper || hasTavily)) {
    // Light supplementary pass on first query only
    tasks.push({
      provider: 'DuckDuckGo',
      run: () => searchDuckDuckGo(trimmedQueries[0], signal),
    });
  }

  if (tasks.length === 0) {
    return { hits: [], summaries: [] };
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));

  const summaryMap = new Map<string, SearchProviderSummary>();
  const allHits: SearchHit[] = [];

  settled.forEach((result, idx) => {
    const provider = tasks[idx].provider;
    const current = summaryMap.get(provider) || { provider, count: 0 };

    if (result.status === 'fulfilled') {
      allHits.push(...result.value);
      current.count += result.value.length;
    } else if (!current.error && result.reason?.name !== 'AbortError') {
      current.error = (result.reason as Error)?.message || '请求超时或失败';
    }
    summaryMap.set(provider, current);
  });

  return {
    hits: rankAndDeduplicateHits(allHits).slice(0, 15),
    summaries: Array.from(summaryMap.values()),
  };
}

export function hasAnySearchProviderEnabled(config: SearchConfig): boolean {
  return Boolean(
    config.enableWikiquote ||
      config.enableDuckDuckGo ||
      config.serperApiKey.trim() ||
      config.tavilyApiKey.trim() ||
      config.searxngUrl.trim()
  );
}
