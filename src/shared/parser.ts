import type { ConcreteCategory, QuoteItem, VerificationLevel } from './types';

const VALID_CATEGORIES = new Set<ConcreteCategory>([
  'quote',
  'poetry',
  'film',
  'lyrics',
  'book',
]);

function normalizeCategory(raw: unknown): ConcreteCategory {
  if (typeof raw !== 'string') return 'quote';
  const lowered = raw.trim().toLowerCase();
  if (VALID_CATEGORIES.has(lowered as ConcreteCategory)) {
    return lowered as ConcreteCategory;
  }
  if (lowered.includes('诗') || lowered.includes('词') || lowered.includes('poem')) {
    return 'poetry';
  }
  if (lowered.includes('影') || lowered.includes('剧') || lowered.includes('台词') || lowered.includes('movie')) {
    return 'film';
  }
  if (lowered.includes('歌') || lowered.includes('lyric') || lowered.includes('song')) {
    return 'lyrics';
  }
  if (lowered.includes('书') || lowered.includes('小说') || lowered.includes('book') || lowered.includes('excerpt')) {
    return 'book';
  }
  return 'quote';
}

function sanitizeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeVerification(
  raw: unknown,
  sourceUrl: string | undefined,
  defaultVerified: VerificationLevel
): VerificationLevel {
  if (raw === 'web' && sourceUrl) return 'web';
  if (raw === 'model_web') return 'model_web';
  if (raw === 'unverified') return 'unverified';
  if (sourceUrl) return defaultVerified === 'model_web' ? 'model_web' : 'web';
  return defaultVerified === 'model_web' ? 'model_web' : 'unverified';
}

function makeQuoteId(text: string, author: string, idx: number): string {
  let hash = 2166136261;
  const seed = `${text}|${author}|${idx}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `q_${(hash >>> 0).toString(36)}`;
}

function normalizeQuoteObject(
  raw: Record<string, unknown>,
  idx: number,
  defaultVerified: VerificationLevel
): QuoteItem | null {
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;

  const author = typeof raw.author === 'string' ? raw.author.trim() : '佚名';
  const source = typeof raw.source === 'string' ? raw.source.trim() : '';
  const translation =
    typeof raw.translation === 'string' && raw.translation.trim()
      ? raw.translation.trim()
      : undefined;
  const reason =
    typeof raw.reason === 'string' && raw.reason.trim()
      ? raw.reason.trim()
      : '';
  const sourceUrl = sanitizeUrl(raw.sourceUrl);
  const sourceTitle =
    typeof raw.sourceTitle === 'string' && raw.sourceTitle.trim()
      ? raw.sourceTitle.trim()
      : undefined;

  return {
    id: makeQuoteId(text, author, idx),
    text,
    translation,
    author: author || '佚名',
    source,
    category: normalizeCategory(raw.category),
    reason,
    sourceUrl,
    sourceTitle,
    verified: normalizeVerification(raw.verified, sourceUrl, defaultVerified),
  };
}

function stripMarkdownFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Extracts completed top-level JSON objects from a potentially incomplete
 * streaming JSON array (e.g. `[{"text": "..."}, {"text": "partial...`).
 * Allows the UI to render Quote Card #1 immediately while #2-#4 are still streaming.
 */
export function extractStreamingQuotes(
  rawBuffer: string,
  defaultVerified: VerificationLevel = 'unverified'
): QuoteItem[] {
  const cleaned = stripMarkdownFences(rawBuffer);
  if (!cleaned) return [];

  // Fast path: if the whole payload already parses as valid JSON
  try {
    const parsed = JSON.parse(cleaned);
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.quotes)
        ? parsed.quotes
        : [];
    if (arr.length > 0) {
      return deduplicateQuotes(
        arr
          .map((item: unknown, i: number) =>
            item && typeof item === 'object'
              ? normalizeQuoteObject(item as Record<string, unknown>, i, defaultVerified)
              : null
          )
          .filter((item: QuoteItem | null): item is QuoteItem => item !== null)
      );
    }
  } catch {
    // Continue to incremental brace-matching extraction
  }

  const extracted: QuoteItem[] = [];
  let depth = 0;
  let inString = false;
  let escapeNext = false;
  let objStart = -1;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escapeNext) {
        escapeNext = false;
      } else if (ch === '\\') {
        escapeNext = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') {
      if (depth === 0) {
        objStart = i;
      }
      depth++;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        if (depth === 0 && objStart !== -1) {
          const slice = cleaned.slice(objStart, i + 1);
          objStart = -1;
          try {
            const obj = JSON.parse(slice) as Record<string, unknown>;
            const normalized = normalizeQuoteObject(obj, extracted.length, defaultVerified);
            if (normalized) {
              extracted.push(normalized);
            }
          } catch {
            // Try fixing minor trailing commas inside object
            try {
              const repaired = slice.replace(/,\s*}/g, '}');
              const obj = JSON.parse(repaired) as Record<string, unknown>;
              const normalized = normalizeQuoteObject(obj, extracted.length, defaultVerified);
              if (normalized) {
                extracted.push(normalized);
              }
            } catch {
              // ignore malformed fragment
            }
          }
        }
      }
    }
  }

  return deduplicateQuotes(extracted);
}

export function deduplicateQuotes(quotes: QuoteItem[]): QuoteItem[] {
  const seen = new Set<string>();
  const result: QuoteItem[] = [];
  for (const q of quotes) {
    const key = q.text.replace(/[\s「」『』“”"'‘’。，、！？!?,.;:：；]/g, '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(q);
  }
  return result;
}

export function parseExpandedQueries(raw: string, fallbackInput: string): string[] {
  const cleaned = stripMarkdownFences(raw);
  try {
    const parsed = JSON.parse(cleaned) as { queries?: unknown } | unknown[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.queries)
        ? parsed.queries
        : [];
    const valid = list
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2)
      .slice(0, 4);
    if (valid.length > 0) return valid;
  } catch {
    // Try regex extraction for JSON object inside noisy output
    const match = cleaned.match(/\[[\s\S]*?\]/);
    if (match) {
      try {
        const arr = JSON.parse(match[0]) as unknown[];
        const valid = arr
          .filter((item): item is string => typeof item === 'string')
          .map((s) => s.trim())
          .filter((s) => s.length >= 2)
          .slice(0, 4);
        if (valid.length > 0) return valid;
      } catch {
        // fall through
      }
    }
  }

  // Deterministic fallback if model ignored JSON instruction
  const compact = fallbackInput.trim().slice(0, 40);
  return [`${compact} 名言`, `${compact} 古诗词 台词`];
}
