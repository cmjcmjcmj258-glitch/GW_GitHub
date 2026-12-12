export type QuoteCategory = 'all' | 'quote' | 'poetry' | 'film' | 'lyrics' | 'book';

export type ConcreteCategory = Exclude<QuoteCategory, 'all'>;

export type VerificationLevel = 'web' | 'model_web' | 'unverified';

export interface QuoteItem {
  id: string;
  text: string;
  translation?: string;
  author: string;
  source: string;
  category: ConcreteCategory;
  reason: string;
  sourceUrl?: string;
  sourceTitle?: string;
  verified: VerificationLevel;
}

export type ProviderPresetId =
  | 'openai'
  | 'deepseek'
  | 'openrouter'
  | 'siliconflow'
  | 'ollama'
  | 'lmstudio'
  | 'custom';

export interface AiProfile {
  id: string;
  name: string;
  preset: ProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  useOpenRouterOnline?: boolean;
  temperature?: number;
}

export interface SearchConfig {
  enableWikiquote: boolean;
  enableDuckDuckGo: boolean;
  serperApiKey: string;
  tavilyApiKey: string;
  searxngUrl: string;
}

export type MatchMode = 'search_first' | 'fast_ai';
export type ThemeMode = 'auto' | 'light' | 'dark';
export type CopyFormat = 'quote_author' | 'quote_only' | 'quote_full';

export interface AppSettings {
  profiles: AiProfile[];
  activeProfileId: string;
  search: SearchConfig;
  defaultMode: MatchMode;
  defaultCount: number;
  theme: ThemeMode;
  copyFormat: CopyFormat;
  autoCloseOnCopy: boolean;
  customSystemInstruction: string;
}

export interface HistoryRecord {
  id: string;
  input: string;
  category: QuoteCategory;
  mode: MatchMode;
  followUp?: string;
  quotes: QuoteItem[];
  createdAt: number;
}

export interface FavoriteRecord extends QuoteItem {
  savedAt: number;
  originalInput?: string;
}

export interface SearchHit {
  title: string;
  snippet: string;
  url: string;
  provider: 'wikiquote_zh' | 'wikiquote_en' | 'duckduckgo' | 'serper' | 'tavily' | 'searxng';
  query: string;
}

export interface SearchProviderSummary {
  provider: string;
  count: number;
  error?: string;
}

export interface MatchRequest {
  requestId: string;
  input: string;
  category: QuoteCategory;
  mode: MatchMode;
  count?: number;
  followUp?: string;
  previousQuotes?: QuoteItem[];
  excludeTexts?: string[];
  profileId?: string;
}

export type MatchStage =
  | 'analyzing'
  | 'searching'
  | 'synthesizing'
  | 'streaming'
  | 'done';

export type MatchStreamEvent =
  | {
      type: 'stage';
      requestId: string;
      stage: MatchStage;
      message: string;
    }
  | {
      type: 'queries';
      requestId: string;
      queries: string[];
    }
  | {
      type: 'search_done';
      requestId: string;
      totalHits: number;
      providers: SearchProviderSummary[];
    }
  | {
      type: 'partial';
      requestId: string;
      quotes: QuoteItem[];
      rawText: string;
    }
  | {
      type: 'done';
      requestId: string;
      quotes: QuoteItem[];
      usedWebSearch: boolean;
      searchHitsCount: number;
      queries: string[];
      profileName: string;
      model: string;
    }
  | {
      type: 'error';
      requestId: string;
      error: string;
      needsConfig?: boolean;
    };

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  includesApiKeys: boolean;
  settings: AppSettings;
  favorites: FavoriteRecord[];
  history: HistoryRecord[];
}
