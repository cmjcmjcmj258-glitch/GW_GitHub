import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  openExtensionOptions,
  startMatchStream,
  type MatchStreamHandle,
} from '../shared/bridge';
import {
  CATEGORY_OPTIONS,
  QUICK_REFINE_ACTIONS,
  formatQuoteForCopy,
  type QuickRefineAction,
} from '../shared/presets';
import {
  getFavorites,
  getSettings,
  saveSettings,
  toggleFavorite,
} from '../shared/storage';
import type {
  AppSettings,
  FavoriteRecord,
  MatchMode,
  MatchStreamEvent,
  QuoteCategory,
  QuoteItem,
} from '../shared/types';
import { BoltIcon, GlobeIcon, SendIcon } from './icons';
import { QuoteCard } from './QuoteCard';

const EXAMPLE_PROMPTS = [
  '加班到十点在地铁上看窗外，觉得努力有点虚无，但还是不想认输',
  '给一段遗憾错过但彼此成全的旧感情配一句体面的话',
  '想发一条不矫情、带点松弛感的朋友圈文案，刚辞职去海边放空',
];

interface MatcherPanelProps {
  initialText?: string;
  autoRunToken?: number;
  canInsert?: boolean;
  autoFocus?: boolean;
  onInsertText?: (formattedText: string) => void;
  onCopied?: (formattedText: string) => void;
  onOpenOptionsFallback?: () => void;
  onFavoritesChange?: (favorites: FavoriteRecord[]) => void;
  onSettingsLoaded?: (settings: AppSettings) => void;
}

export const MatcherPanel: React.FC<MatcherPanelProps> = ({
  initialText = '',
  autoRunToken = 0,
  canInsert = false,
  autoFocus = true,
  onInsertText,
  onCopied,
  onOpenOptionsFallback,
  onFavoritesChange,
  onSettingsLoaded,
}) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [input, setInput] = useState(initialText);
  const [category, setCategory] = useState<QuoteCategory>('all');
  const [mode, setMode] = useState<MatchMode>('search_first');
  const [followUp, setFollowUp] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [queries, setQueries] = useState<string[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [needsConfig, setNeedsConfig] = useState(false);
  const [lastMeta, setLastMeta] = useState<{
    usedWebSearch: boolean;
    searchHitsCount: number;
    profileName: string;
    model: string;
  } | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedTexts, setSavedTexts] = useState<Set<string>>(new Set());

  const streamRef = useRef<MatchStreamHandle | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const seenTextsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([getSettings(), getFavorites()]).then(([s, favs]) => {
      if (!active) return;
      setSettings(s);
      setMode(s.defaultMode);
      setSavedTexts(new Set(favs.map((f) => f.text.trim())));
      onSettingsLoaded?.(s);
    });
    return () => {
      active = false;
      streamRef.current?.cancel();
    };
  }, [onSettingsLoaded]);

  useEffect(() => {
    if (autoFocus) {
      setTimeout(() => textareaRef.current?.focus(), 30);
    }
  }, [autoFocus]);

  const runMatch = useCallback(
    (opts?: {
      overrideInput?: string;
      overrideCategory?: QuoteCategory;
      overrideMode?: MatchMode;
      followUpInstruction?: string;
      excludePrevious?: boolean;
    }) => {
      const queryText = (opts?.overrideInput ?? input).trim();
      if (!queryText) {
        setError('先输入一段描述、心情或随口闲聊吧。');
        setNeedsConfig(false);
        return;
      }

      const targetCategory = opts?.overrideCategory ?? category;
      const targetMode = opts?.overrideMode ?? mode;

      streamRef.current?.cancel();
      setIsLoading(true);
      setError(null);
      setNeedsConfig(false);
      setStageMessage(
        targetMode === 'search_first' ? '正在理解语境并准备联网检索…' : '正在极速匹配金句…'
      );
      setQueries([]);
      setQuotes([]);
      setLastMeta(null);

      if (!opts?.excludePrevious) {
        seenTextsRef.current = [];
      }

      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      streamRef.current = startMatchStream(
        {
          requestId,
          input: queryText,
          category: targetCategory,
          mode: targetMode,
          followUp: opts?.followUpInstruction,
          excludeTexts: opts?.excludePrevious ? seenTextsRef.current : undefined,
        },
        (event: MatchStreamEvent) => {
          switch (event.type) {
            case 'stage':
              setStageMessage(event.message);
              break;
            case 'queries':
              setQueries(event.queries);
              break;
            case 'search_done':
              break;
            case 'partial':
              setQuotes(event.quotes);
              break;
            case 'done':
              setQuotes(event.quotes);
              seenTextsRef.current = Array.from(
                new Set([...seenTextsRef.current, ...event.quotes.map((q) => q.text)])
              );
              setLastMeta({
                usedWebSearch: event.usedWebSearch,
                searchHitsCount: event.searchHitsCount,
                profileName: event.profileName,
                model: event.model,
              });
              setIsLoading(false);
              setStageMessage('');
              break;
            case 'error':
              setError(event.error);
              setNeedsConfig(Boolean(event.needsConfig));
              setIsLoading(false);
              setStageMessage('');
              break;
          }
        }
      );
    },
    [input, category, mode]
  );

  // Sync external initialText (e.g., from context menu selection) and auto-run if requested
  useEffect(() => {
    if (initialText) {
      setInput(initialText);
    }
    if (autoRunToken > 0 && initialText.trim()) {
      runMatch({ overrideInput: initialText });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialText, autoRunToken]);

  const handleCopy = useCallback(
    async (quote: QuoteItem) => {
      const formatted = formatQuoteForCopy(quote, settings?.copyFormat || 'quote_author');
      try {
        await navigator.clipboard.writeText(formatted);
      } catch {
        // Fallback copy for restricted HTTP pages
        const el = document.createElement('textarea');
        el.value = formatted;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedId(quote.id);
      setTimeout(() => setCopiedId((prev) => (prev === quote.id ? null : prev)), 1600);
      onCopied?.(formatted);
    },
    [settings?.copyFormat, onCopied]
  );

  const handleInsert = useCallback(
    (quote: QuoteItem) => {
      const formatted = formatQuoteForCopy(quote, settings?.copyFormat || 'quote_author');
      onInsertText?.(formatted);
    },
    [settings?.copyFormat, onInsertText]
  );

  const handleToggleSave = useCallback(
    async (quote: QuoteItem) => {
      const res = await toggleFavorite(quote, input.trim());
      setSavedTexts(new Set(res.favorites.map((f) => f.text.trim())));
      onFavoritesChange?.(res.favorites);
    },
    [input, onFavoritesChange]
  );

  // Keyboard shortcuts: 1-5 (outside inputs) or Alt+1-5 (anywhere) to instant-copy
  useEffect(() => {
    if (quotes.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const keyNum = Number(e.key);
      if (!Number.isInteger(keyNum) || keyNum < 1 || keyNum > Math.min(9, quotes.length)) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.altKey || (!inEditable && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        void handleCopy(quotes[keyNum - 1]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quotes, handleCopy]);

  const handleProfileSwitch = async (profileId: string) => {
    if (!settings) return;
    const next: AppSettings = { ...settings, activeProfileId: profileId };
    setSettings(next);
    await saveSettings(next);
  };

  const handleQuickRefine = (action: QuickRefineAction) => {
    const nextCategory = action.category ?? category;
    if (action.category) {
      setCategory(action.category);
    }
    runMatch({
      overrideCategory: nextCategory,
      followUpInstruction: action.instruction,
      excludePrevious: action.excludePrevious,
    });
  };

  const handleFollowUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const note = followUp.trim();
    if (!note) return;
    setFollowUp('');
    runMatch({ followUpInstruction: note, excludePrevious: true });
  };

  const handleCancel = () => {
    streamRef.current?.cancel();
    setIsLoading(false);
    setStageMessage('');
  };

  return (
    <div className="qs-matcher">
      {/* Main Input Composer */}
      <div className="qs-composer">
        <textarea
          ref={textareaRef}
          className="qs-textarea"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              runMatch();
            }
          }}
          placeholder="写下你的想法、此刻心情、或者随便粘贴一段闲聊…（Enter 立即匹配，Shift+Enter 换行）"
          rows={2}
        />

        <div className="qs-composer-footer">
          <div className="qs-mode-group" role="group" aria-label="匹配模式">
            <button
              type="button"
              className={`qs-mode-btn ${mode === 'search_first' ? 'is-active' : ''}`}
              onClick={() => setMode('search_first')}
              title="先联网检索真实出处再筛选（防假名言）"
            >
              <GlobeIcon size={12} />
              联网核验
            </button>
            <button
              type="button"
              className={`qs-mode-btn ${mode === 'fast_ai' ? 'is-active' : ''}`}
              onClick={() => setMode('fast_ai')}
              title="跳过外部搜索，纯 AI 极速流式直出"
            >
              <BoltIcon size={12} />
              极速 AI
            </button>
          </div>

          <div className="qs-composer-actions">
            {settings && settings.profiles.length > 0 && (
              <select
                className="qs-profile-select"
                value={settings.activeProfileId}
                onChange={(e) => void handleProfileSwitch(e.target.value)}
                title="切换当前 AI 接口配置"
              >
                {settings.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            {isLoading ? (
              <button type="button" className="qs-stop-btn" onClick={handleCancel}>
                停止
              </button>
            ) : (
              <button
                type="button"
                className="qs-submit-btn"
                onClick={() => runMatch()}
                disabled={!input.trim()}
              >
                觅句
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="qs-categories" role="tablist" aria-label="金句类别">
        {CATEGORY_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={category === opt.id}
            className={`qs-pill ${category === opt.id ? 'is-active' : ''}`}
            onClick={() => setCategory(opt.id)}
          >
            {opt.shortLabel}
          </button>
        ))}
      </div>

      {/* Live Search & Streaming Stage Indicator */}
      {isLoading && (
        <div className="qs-status-bar">
          <div className="qs-status-row">
            <span className="qs-spinner" />
            <span>{stageMessage || '匹配中…'}</span>
          </div>
          {queries.length > 0 && (
            <div className="qs-query-chips">
              {queries.map((q) => (
                <span key={q} className="qs-query-chip">
                  搜：{q}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Error Box */}
      {error && (
        <div className="qs-error-box" role="alert">
          <span>{error}</span>
          <div className="qs-error-actions">
            {needsConfig && (
              <button
                type="button"
                className="qs-link-btn"
                onClick={() => openExtensionOptions(onOpenOptionsFallback)}
              >
                去配置 API
              </button>
            )}
            <button type="button" className="qs-link-btn" onClick={() => runMatch()}>
              重试
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {quotes.length > 0 && (
        <div className="qs-results">
          {quotes.map((quote, idx) => (
            <QuoteCard
              key={quote.id}
              quote={quote}
              index={idx}
              copied={copiedId === quote.id}
              saved={savedTexts.has(quote.text.trim())}
              canInsert={canInsert}
              onCopy={handleCopy}
              onInsert={handleInsert}
              onToggleSave={handleToggleSave}
            />
          ))}
        </div>
      )}

      {/* Quick Refinement Pills & Lightweight Follow-up */}
      {quotes.length > 0 && !isLoading && (
        <div className="qs-refine-section">
          <div className="qs-refine-pills">
            {QUICK_REFINE_ACTIONS.map((action) => (
              <button
                key={action.id}
                type="button"
                className="qs-refine-pill"
                onClick={() => handleQuickRefine(action)}
                disabled={isLoading}
              >
                {action.label}
              </button>
            ))}
          </div>

          <form className="qs-followup-row" onSubmit={handleFollowUpSubmit}>
            <input
              type="text"
              className="qs-followup-input"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              placeholder="再补一句微调方向，例如：换句没那么丧的 / 有没有王家卫电影里的？"
            />
            <button
              type="submit"
              className="qs-action-btn is-primary"
              disabled={!followUp.trim()}
            >
              <SendIcon size={12} />
              微调
            </button>
          </form>

          {lastMeta && (
            <div className="qs-meta-footnote">
              <span>
                {lastMeta.profileName} · {lastMeta.model}
                {lastMeta.usedWebSearch
                  ? lastMeta.searchHitsCount > 0
                    ? ` · 联网参考 ${lastMeta.searchHitsCount} 条`
                    : ' · 联网模式'
                  : ' · 极速纯 AI'}
              </span>
              <span>按 1–{quotes.length} 或 Alt+数字 快捷复制</span>
            </div>
          )}
        </div>
      )}

      {/* Initial Empty State with Clickable Examples */}
      {!isLoading && quotes.length === 0 && !error && (
        <div className="qs-empty-state">
          <p className="qs-empty-title">给此刻的念头，找一句恰如其分的回响</p>
          <p className="qs-empty-sub">
            覆盖中外名言、古诗词、影视台词、歌词与书摘，默认先联网核验出处
          </p>
          <div className="qs-example-chips">
            {EXAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                className="qs-example-chip"
                onClick={() => {
                  setInput(sample);
                  runMatch({ overrideInput: sample });
                }}
              >
                “{sample}”
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
