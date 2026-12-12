import { createDefaultSettings } from './presets';
import type {
  AppSettings,
  BackupPayload,
  FavoriteRecord,
  HistoryRecord,
  QuoteItem,
} from './types';

const KEYS = {
  SETTINGS: 'quotesnap_settings_v1',
  FAVORITES: 'quotesnap_favorites_v1',
  HISTORY: 'quotesnap_history_v1',
} as const;

const MAX_HISTORY = 40;

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage && chrome.storage.local)
  );
}

async function readStorage<T>(key: string): Promise<T | undefined> {
  if (hasChromeStorage()) {
    const data = await chrome.storage.local.get(key);
    return data[key] as T | undefined;
  }
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

async function writeStorage<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors in preview mode
  }
}

export function mergeWithDefaultSettings(partial?: Partial<AppSettings>): AppSettings {
  const defaults = createDefaultSettings();
  if (!partial) return defaults;

  const profiles =
    Array.isArray(partial.profiles) && partial.profiles.length > 0
      ? partial.profiles
      : defaults.profiles;

  const activeProfileId = profiles.some((p) => p.id === partial.activeProfileId)
    ? (partial.activeProfileId as string)
    : profiles[0].id;

  return {
    ...defaults,
    ...partial,
    profiles,
    activeProfileId,
    search: {
      ...defaults.search,
      ...(partial.search || {}),
    },
  };
}

export async function getSettings(): Promise<AppSettings> {
  const stored = await readStorage<Partial<AppSettings>>(KEYS.SETTINGS);
  return mergeWithDefaultSettings(stored);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await writeStorage(KEYS.SETTINGS, settings);
}

export async function getFavorites(): Promise<FavoriteRecord[]> {
  const stored = await readStorage<FavoriteRecord[]>(KEYS.FAVORITES);
  return Array.isArray(stored) ? stored : [];
}

export async function saveFavorites(favorites: FavoriteRecord[]): Promise<void> {
  await writeStorage(KEYS.FAVORITES, favorites);
}

export async function toggleFavorite(
  quote: QuoteItem,
  originalInput?: string
): Promise<{ favorites: FavoriteRecord[]; saved: boolean }> {
  const list = await getFavorites();
  const normalizedText = quote.text.trim();
  const existingIdx = list.findIndex((item) => item.text.trim() === normalizedText);

  if (existingIdx >= 0) {
    const next = list.filter((_, idx) => idx !== existingIdx);
    await saveFavorites(next);
    return { favorites: next, saved: false };
  }

  const record: FavoriteRecord = {
    ...quote,
    savedAt: Date.now(),
    originalInput,
  };
  const next = [record, ...list];
  await saveFavorites(next);
  return { favorites: next, saved: true };
}

export async function getHistory(): Promise<HistoryRecord[]> {
  const stored = await readStorage<HistoryRecord[]>(KEYS.HISTORY);
  return Array.isArray(stored) ? stored : [];
}

export async function addHistoryRecord(
  record: Omit<HistoryRecord, 'id' | 'createdAt'>
): Promise<HistoryRecord[]> {
  const list = await getHistory();
  const entry: HistoryRecord = {
    ...record,
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  const next = [entry, ...list].slice(0, MAX_HISTORY);
  await writeStorage(KEYS.HISTORY, next);
  return next;
}

export async function clearHistory(): Promise<void> {
  await writeStorage(KEYS.HISTORY, []);
}

export async function deleteHistoryRecord(id: string): Promise<HistoryRecord[]> {
  const list = await getHistory();
  const next = list.filter((item) => item.id !== id);
  await writeStorage(KEYS.HISTORY, next);
  return next;
}

export async function exportBackup(includeApiKeys: boolean): Promise<BackupPayload> {
  const [settings, favorites, history] = await Promise.all([
    getSettings(),
    getFavorites(),
    getHistory(),
  ]);

  const sanitizedSettings: AppSettings = includeApiKeys
    ? settings
    : {
        ...settings,
        profiles: settings.profiles.map((p) => ({ ...p, apiKey: '' })),
        search: {
          ...settings.search,
          serperApiKey: '',
          tavilyApiKey: '',
        },
      };

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    includesApiKeys: includeApiKeys,
    settings: sanitizedSettings,
    favorites,
    history,
  };
}

export async function importBackup(rawJson: string): Promise<{
  profilesCount: number;
  favoritesCount: number;
  historyCount: number;
}> {
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
    throw new Error('不支持的备份文件格式（需要 QuoteSnap v1 JSON）。');
  }

  const currentSettings = await getSettings();
  let mergedSettings = mergeWithDefaultSettings(parsed.settings);

  // If the imported backup stripped API keys, preserve matching local keys by profile ID or preset+baseUrl
  if (!parsed.includesApiKeys) {
    mergedSettings = {
      ...mergedSettings,
      profiles: mergedSettings.profiles.map((p) => {
        if (p.apiKey) return p;
        const match = currentSettings.profiles.find(
          (cp) => cp.id === p.id || (cp.preset === p.preset && cp.baseUrl === p.baseUrl)
        );
        return match?.apiKey ? { ...p, apiKey: match.apiKey } : p;
      }),
      search: {
        ...mergedSettings.search,
        serperApiKey: mergedSettings.search.serperApiKey || currentSettings.search.serperApiKey,
        tavilyApiKey: mergedSettings.search.tavilyApiKey || currentSettings.search.tavilyApiKey,
      },
    };
  }

  const nextFavorites = Array.isArray(parsed.favorites) ? parsed.favorites : [];
  const nextHistory = Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [];

  await Promise.all([
    saveSettings(mergedSettings),
    saveFavorites(nextFavorites),
    writeStorage(KEYS.HISTORY, nextHistory),
  ]);

  return {
    profilesCount: mergedSettings.profiles.length,
    favoritesCount: nextFavorites.length,
    historyCount: nextHistory.length,
  };
}
