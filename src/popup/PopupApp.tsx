import React, { useCallback, useEffect, useState } from 'react';
import { SealMarkIcon, SettingsIcon, TrashIcon } from '../components/icons';
import { MatcherPanel } from '../components/MatcherPanel';
import { QuoteCard } from '../components/QuoteCard';
import { openExtensionOptions } from '../shared/bridge';
import { isProfileReady } from '../shared/llm';
import { formatQuoteForCopy } from '../shared/presets';
import {
  clearHistory,
  deleteHistoryRecord,
  getFavorites,
  getHistory,
  getSettings,
  toggleFavorite,
} from '../shared/storage';
import type {
  AppSettings,
  FavoriteRecord,
  HistoryRecord,
  QuoteItem,
} from '../shared/types';

type PopupTab = 'match' | 'favorites' | 'history';

interface PopupAppProps {
  embedded?: boolean;
  onOpenOptionsFallback?: () => void;
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export const PopupApp: React.FC<PopupAppProps> = ({
  embedded = false,
  onOpenOptionsFallback,
}) => {
  const [tab, setTab] = useState<PopupTab>('match');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [favorites, setFavorites] = useState<FavoriteRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [favFilter, setFavFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [replayText, setReplayText] = useState('');
  const [replayToken, setReplayToken] = useState(0);

  const loadData = useCallback(async () => {
    const [s, f, h] = await Promise.all([getSettings(), getFavorites(), getHistory()]);
    setSettings(s);
    setFavorites(f);
    setHistory(h);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (tab === 'history') {
      void getHistory().then(setHistory);
    } else if (tab === 'favorites') {
      void getFavorites().then(setFavorites);
    }
  }, [tab]);

  const activeProfile = settings?.profiles.find(
    (p) => p.id === settings.activeProfileId
  );
  const profileStatus = settings ? isProfileReady(activeProfile) : { ok: true };

  const copyQuote = async (quote: QuoteItem) => {
    const formatted = formatQuoteForCopy(quote, settings?.copyFormat || 'quote_author');
    await navigator.clipboard.writeText(formatted).catch(() => {});
    setCopiedId(quote.id);
    setTimeout(() => setCopiedId((prev) => (prev === quote.id ? null : prev)), 1500);
  };

  const handleToggleFav = async (quote: QuoteItem) => {
    const res = await toggleFavorite(quote);
    setFavorites(res.favorites);
  };

  const filteredFavorites = favorites.filter((item) => {
    const q = favFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.text.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.source.toLowerCase().includes(q) ||
      (item.translation || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      className={`qs-popup-shell ${embedded ? 'is-embedded' : ''}`}
      data-theme={settings?.theme || 'auto'}
    >
      <header className="qs-popup-header">
        <div className="qs-popup-brand">
          <span className="qs-popup-seal">
            <SealMarkIcon size={20} />
          </span>
          <h1 className="qs-popup-title">觅句</h1>
        </div>

        <nav className="qs-popup-tabs" aria-label="主导航">
          <button
            type="button"
            className={`qs-tab-btn ${tab === 'match' ? 'is-active' : ''}`}
            onClick={() => setTab('match')}
          >
            速配
          </button>
          <button
            type="button"
            className={`qs-tab-btn ${tab === 'favorites' ? 'is-active' : ''}`}
            onClick={() => setTab('favorites')}
          >
            收藏{favorites.length > 0 ? ` (${favorites.length})` : ''}
          </button>
          <button
            type="button"
            className={`qs-tab-btn ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => setTab('history')}
          >
            历史
          </button>
        </nav>

        <button
          type="button"
          className="qs-popup-icon-btn"
          title="打开设置（API 配置与联网检索源）"
          onClick={() => openExtensionOptions(onOpenOptionsFallback)}
        >
          <SettingsIcon size={15} />
        </button>
      </header>

      {!profileStatus.ok && tab === 'match' && (
        <div className="qs-setup-banner">
          <span>尚未配置当前模型的 API Key</span>
          <button
            type="button"
            className="qs-link-btn"
            onClick={() => openExtensionOptions(onOpenOptionsFallback)}
          >
            前往设置
          </button>
        </div>
      )}

      <main className="qs-popup-body">
        {tab === 'match' && (
          <MatcherPanel
            initialText={replayText}
            autoRunToken={replayToken}
            autoFocus={!embedded}
            onFavoritesChange={setFavorites}
            onSettingsLoaded={setSettings}
            onOpenOptionsFallback={onOpenOptionsFallback}
          />
        )}

        {tab === 'favorites' && (
          <div>
            <div className="qs-list-toolbar">
              <input
                type="search"
                className="qs-search-input"
                value={favFilter}
                onChange={(e) => setFavFilter(e.target.value)}
                placeholder="检索已收藏的金句、作者或出处…"
              />
            </div>

            {filteredFavorites.length === 0 ? (
              <div className="qs-empty-state">
                <p className="qs-empty-title">
                  {favorites.length === 0 ? '还没有收藏的金句' : '没有找到匹配的收藏'}
                </p>
                <p className="qs-empty-sub">
                  在匹配结果卡片点击「收藏」，精彩句子就会保存在本地
                </p>
              </div>
            ) : (
              <div className="qs-results">
                {filteredFavorites.map((fav) => (
                  <QuoteCard
                    key={fav.id + fav.savedAt}
                    quote={fav}
                    copied={copiedId === fav.id}
                    saved={true}
                    onCopy={(q) => void copyQuote(q)}
                    onToggleSave={(q) => void handleToggleFav(q)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div>
            <div className="qs-list-toolbar">
              <span style={{ fontSize: 12, color: 'var(--qs-ink-muted)' }}>
                最近 {history.length} 条记录（仅存本地）
              </span>
              {history.length > 0 && (
                <button
                  type="button"
                  className="qs-action-btn"
                  onClick={() => void clearHistory().then(() => setHistory([]))}
                >
                  <TrashIcon size={12} />
                  清空历史
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="qs-empty-state">
                <p className="qs-empty-title">暂无匹配历史</p>
                <p className="qs-empty-sub">每次觅句后的灵感都会自动归档在这里</p>
              </div>
            ) : (
              history.map((item) => (
                <section key={item.id} className="qs-history-item">
                  <div className="qs-history-head">
                    <p className="qs-history-input">「{item.input}」</p>
                    <span className="qs-history-time">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <div className="qs-history-quotes">
                    {item.quotes.slice(0, 3).map((q) => (
                      <div
                        key={q.id}
                        className="qs-mini-quote"
                        onClick={() => void copyQuote(q)}
                        title="点击复制这条金句"
                      >
                        <div className="qs-mini-quote-text">
                          {copiedId === q.id ? '✓ 已复制：' : ''}
                          {q.text}
                        </div>
                        <div className="qs-mini-quote-attr">
                          —— {[q.author, q.source].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: 6,
                      marginTop: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="qs-action-btn"
                      onClick={() => {
                        setReplayText(item.input);
                        setReplayToken((n) => n + 1);
                        setTab('match');
                      }}
                    >
                      重新匹配
                    </button>
                    <button
                      type="button"
                      className="qs-action-btn"
                      onClick={() =>
                        void deleteHistoryRecord(item.id).then(setHistory)
                      }
                    >
                      删除
                    </button>
                  </div>
                </section>
              ))
            )}
          </div>
        )}
      </main>

      <footer className="qs-popup-footer-bar">
        <span>任意网页按 Alt + Q 呼出悬浮速配窗</span>
        <span>划词右键亦可直接匹配</span>
      </footer>
    </div>
  );
};
