import type {
  AiProfile,
  AppSettings,
  ConcreteCategory,
  CopyFormat,
  ProviderPresetId,
  QuoteCategory,
  QuoteItem,
} from './types';

export interface ProviderPreset {
  id: ProviderPresetId;
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresApiKey: boolean;
  supportsOpenRouterOnline?: boolean;
  hint: string;
}

export const PROVIDER_PRESETS: Record<ProviderPresetId, ProviderPreset> = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    requiresApiKey: true,
    hint: '性价比极高，中文文学与语境理解优秀。',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: [
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324',
    ],
    requiresApiKey: true,
    supportsOpenRouterOnline: true,
    hint: '可一键启用 :online 后缀，让模型原生自带实时联网能力。',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI / 兼容中转',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    requiresApiKey: true,
    hint: '支持官方 OpenAI 及任意 One-API / New-API 等中转站地址。',
  },
  siliconflow: {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    suggestedModels: [
      'Qwen/Qwen2.5-72B-Instruct',
      'deepseek-ai/DeepSeek-V3',
      'THUDM/glm-4-9b-chat',
    ],
    requiresApiKey: true,
    hint: '国内直连速度快，聚合 Qwen / DeepSeek 等开源模型。',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama（本地模型）',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    suggestedModels: ['qwen2.5:7b', 'qwen2.5:14b', 'llama3.1:8b', 'gemma2:9b'],
    requiresApiKey: false,
    hint: 'API Key 可留空。如遇 403，请启动 Ollama 时设置环境变量 OLLAMA_ORIGINS="*"。',
  },
  lmstudio: {
    id: 'lmstudio',
    label: 'LM Studio（本地模型）',
    defaultBaseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    suggestedModels: ['local-model'],
    requiresApiKey: false,
    hint: '在 LM Studio 中开启 Local Server 后即可直连，API Key 可留空。',
  },
  custom: {
    id: 'custom',
    label: '自定义 OpenAI 兼容接口',
    defaultBaseUrl: 'https://your-api-endpoint.example/v1',
    defaultModel: '',
    suggestedModels: [],
    requiresApiKey: false,
    hint: '填写任意兼容 /chat/completions 的服务地址。',
  },
};

export const CATEGORY_OPTIONS: Array<{
  id: QuoteCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: '全部混搭', shortLabel: '全部' },
  { id: 'quote', label: '名人名言', shortLabel: '名言' },
  { id: 'poetry', label: '古诗词', shortLabel: '诗词' },
  { id: 'film', label: '影视台词', shortLabel: '台词' },
  { id: 'lyrics', label: '歌词', shortLabel: '歌词' },
  { id: 'book', label: '书摘', shortLabel: '书摘' },
];

export const CATEGORY_LABEL_MAP: Record<ConcreteCategory, string> = {
  quote: '名言',
  poetry: '古诗词',
  film: '影视台词',
  lyrics: '歌词',
  book: '书摘',
};

export interface QuickRefineAction {
  id: string;
  label: string;
  category?: QuoteCategory;
  instruction: string;
  excludePrevious?: boolean;
}

export const QUICK_REFINE_ACTIONS: QuickRefineAction[] = [
  {
    id: 'refresh',
    label: '换一批',
    instruction: '请完全避开上一批已经出现过的句子，换一批不同角度但同样贴切的金句。',
    excludePrevious: true,
  },
  {
    id: 'only_poetry',
    label: '只要古诗词',
    category: 'poetry',
    instruction: '本次只推荐中国古典诗词名句，注重意境契合。',
  },
  {
    id: 'only_quote',
    label: '只要名言',
    category: 'quote',
    instruction: '本次只推荐中外名人名言与思想家格言。',
  },
  {
    id: 'film_lyrics',
    label: '影视 / 歌词',
    category: 'film',
    instruction: '本次优先推荐经典的电影台词、剧集对白或打动人心的歌词。',
  },
  {
    id: 'shorter',
    label: '更简短',
    instruction: '每条金句尽量短小精悍（25字以内优先），适合发朋友圈、标题或签名。',
  },
  {
    id: 'witty',
    label: '更犀利 / 幽默',
    instruction: '偏向清醒、犀利、带一点黑色幽默或反鸡汤的表达，不要说教。',
  },
  {
    id: 'bilingual',
    label: '中英双语',
    instruction: '优先挑选经典的英文原句（名人名言、英文电影台词或英文歌），正文放英文原句，translation 字段放优雅精准的中文译文。',
  },
];

export function createProfileFromPreset(
  presetId: ProviderPresetId,
  customName?: string
): AiProfile {
  const preset = PROVIDER_PRESETS[presetId];
  return {
    id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: customName || preset.label,
    preset: presetId,
    baseUrl: preset.defaultBaseUrl,
    apiKey: '',
    model: preset.defaultModel,
    useOpenRouterOnline: presetId === 'openrouter' ? false : undefined,
    temperature: 0.7,
  };
}

export function createDefaultSettings(): AppSettings {
  const defaultDeepSeek: AiProfile = {
    id: 'default_deepseek',
    name: 'DeepSeek（推荐）',
    preset: 'deepseek',
    baseUrl: PROVIDER_PRESETS.deepseek.defaultBaseUrl,
    apiKey: '',
    model: PROVIDER_PRESETS.deepseek.defaultModel,
    temperature: 0.7,
  };

  const defaultOpenRouter: AiProfile = {
    id: 'default_openrouter',
    name: 'OpenRouter（支持 :online）',
    preset: 'openrouter',
    baseUrl: PROVIDER_PRESETS.openrouter.defaultBaseUrl,
    apiKey: '',
    model: PROVIDER_PRESETS.openrouter.defaultModel,
    useOpenRouterOnline: true,
    temperature: 0.7,
  };

  const defaultOllama: AiProfile = {
    id: 'default_ollama',
    name: '本地 Ollama',
    preset: 'ollama',
    baseUrl: PROVIDER_PRESETS.ollama.defaultBaseUrl,
    apiKey: '',
    model: PROVIDER_PRESETS.ollama.defaultModel,
    temperature: 0.7,
  };

  return {
    profiles: [defaultDeepSeek, defaultOpenRouter, defaultOllama],
    activeProfileId: defaultDeepSeek.id,
    search: {
      enableWikiquote: true,
      enableDuckDuckGo: true,
      serperApiKey: '',
      tavilyApiKey: '',
      searxngUrl: '',
    },
    defaultMode: 'search_first',
    defaultCount: 4,
    theme: 'auto',
    copyFormat: 'quote_author',
    autoCloseOnCopy: true,
    customSystemInstruction: '',
  };
}

export function formatQuoteForCopy(quote: QuoteItem, format: CopyFormat): string {
  const body = quote.translation
    ? `${quote.text}\n${quote.translation}`
    : quote.text;

  if (format === 'quote_only') {
    return body;
  }

  const authorPart = quote.author?.trim();
  const sourcePart = quote.source?.trim();

  if (format === 'quote_full') {
    const attribution = [authorPart, sourcePart].filter(Boolean).join(' · ');
    return attribution ? `${body}\n—— ${attribution}` : body;
  }

  // Default: quote_author
  if (authorPart && sourcePart && quote.category === 'poetry') {
    return `${body}\n—— ${authorPart}《${sourcePart.replace(/[《》]/g, '')}》`;
  }
  const attribution = authorPart || sourcePart;
  return attribution ? `${body}\n—— ${attribution}` : body;
}
