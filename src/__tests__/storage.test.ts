import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportBackup,
  getSettings,
  importBackup,
  saveSettings,
  toggleFavorite,
} from '../shared/storage';
import type { QuoteItem } from '../shared/types';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
    },
  });
}

describe('storage backup & favorites', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('strips API keys on share-safe export and preserves local keys on import', async () => {
    const settings = await getSettings();
    settings.profiles[0].apiKey = 'sk-secret-local-key';
    settings.search.serperApiKey = 'serper-secret';
    await saveSettings(settings);

    const sampleQuote: QuoteItem = {
      id: 'q1',
      text: '念念不忘，必有回响。',
      author: '王家卫',
      source: '一代宗师',
      category: 'film',
      reason: '执着与回响',
      verified: 'web',
    };
    await toggleFavorite(sampleQuote, '坚持的意义');

    const safeBackup = await exportBackup(false);
    expect(safeBackup.includesApiKeys).toBe(false);
    expect(safeBackup.settings.profiles[0].apiKey).toBe('');
    expect(safeBackup.settings.search.serperApiKey).toBe('');
    expect(safeBackup.favorites).toHaveLength(1);

    // Importing a stripped backup should keep existing local API keys intact
    const imported = await importBackup(JSON.stringify(safeBackup));
    expect(imported.favoritesCount).toBe(1);

    const after = await getSettings();
    expect(after.profiles[0].apiKey).toBe('sk-secret-local-key');
    expect(after.search.serperApiKey).toBe('serper-secret');
  });
});
