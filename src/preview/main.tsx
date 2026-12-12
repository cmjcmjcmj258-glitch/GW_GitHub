import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import '../styles/matcher.css';
import '../content/spotlight.css';
import '../popup/popup.css';
import '../options/options.css';
import { SpotlightApp } from '../content/SpotlightApp';
import { PopupApp } from '../popup/PopupApp';
import { OptionsApp } from '../options/OptionsApp';
import { addHistoryRecord } from '../shared/storage';
import type { MatchRequest, MatchStreamEvent, QuoteItem } from '../shared/types';

const DEMO_QUOTES: QuoteItem[] = [
  {
    id: 'demo_1',
    text: '世界上只有一种真正的英雄主义，那就是在认清生活的真相之后依然热爱生活。',
    author: '罗曼·罗兰',
    source: '《米开朗琪罗传》',
    category: 'quote',
    reason: '加班后的虚无感正是看清现实的瞬间，而“不想认输”就是这份清醒里的热忱。',
    sourceUrl: 'https://zh.wikiquote.org/wiki/%E7%BD%97%E6%9B%BC%C2%B7%E7%BD%97%E5%85%B0',
    sourceTitle: '罗曼·罗兰 - 维基语录',
    verified: 'web',
  },
  {
    id: 'demo_2',
    text: '竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。',
    author: '苏轼',
    source: '《定风波·莫听穿林打叶声》',
    category: 'poetry',
    reason: '深夜归途的风雨虽冷，把脚步放轻一点，本身就是一种不向疲惫低头的从容。',
    sourceUrl: 'https://zh.wikiquote.org/wiki/%E8%8B%8F%E8%BD%BC',
    sourceTitle: '苏轼 - 维基语录',
    verified: 'web',
  },
  {
    id: 'demo_3',
    text: 'We are all in the gutter, but some of us are looking at the stars.',
    translation: '我们都身处阴沟，但仍有人仰望星空。',
    author: '奥斯卡·王尔德',
    source: '《温夫人的扇子》',
    category: 'book',
    reason: '地铁车窗外掠过的夜色，恰像疲惫日常里抬头望见的一点微光。',
    sourceUrl: 'https://en.wikiquote.org/wiki/Oscar_Wilde',
    sourceTitle: 'Oscar Wilde - Wikiquote',
    verified: 'web',
  },
  {
    id: 'demo_4',
    text: '念念不忘，必有回响。',
    author: '王家卫',
    source: '《一代宗师》',
    category: 'film',
    reason: '此刻觉得努力没有立刻兑现，但真正放不下的那份执着，迟早会在时间里回应你。',
    sourceUrl: 'https://zh.wikiquote.org/wiki/%E4%B8%80%E4%BB%A3%E5%AE%97%E5%B8%88',
    sourceTitle: '一代宗师 - 维基语录',
    verified: 'web',
  },
];

async function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

const PreviewWorkbench: React.FC = () => {
  const [view, setView] = useState<'popup' | 'options'>('popup');
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [spotlightText, setSpotlightText] = useState('');
  const [spotlightToken, setSpotlightToken] = useState(0);
  const [demoMode, setDemoMode] = useState(true);
  const [draftText, setDraftText] = useState(
    '今天加班到十点在地铁上看窗外，突然想在文案末尾补一句克制但有力量的名言：\n'
  );

  useEffect(() => {
    const host = globalThis as unknown as {
      __QUOTESNAP_PREVIEW_MATCH__?: (
        req: MatchRequest,
        emit: (ev: MatchStreamEvent) => void,
        signal: AbortSignal
      ) => Promise<void>;
    };

    if (!demoMode) {
      delete host.__QUOTESNAP_PREVIEW_MATCH__;
      return;
    }

    host.__QUOTESNAP_PREVIEW_MATCH__ = async (req, emit, signal) => {
      try {
        const queries = [
          '努力 意义 坚持 不认输 名言',
          '深夜 疲惫 豁达 古诗词',
          '电影台词 坚持 回响',
        ];
        if (req.mode === 'search_first') {
          emit({
            type: 'stage',
            requestId: req.requestId,
            stage: 'analyzing',
            message: '正在理解语境并提炼检索关键词…',
          });
          await sleep(320, signal);
          emit({ type: 'queries', requestId: req.requestId, queries });
          emit({
            type: 'stage',
            requestId: req.requestId,
            stage: 'searching',
            message: '正在并发联网检索（维基语录 + DuckDuckGo）…',
          });
          await sleep(480, signal);
          emit({
            type: 'stage',
            requestId: req.requestId,
            stage: 'synthesizing',
            message: '已抓取 11 条真实网页资料，正在精筛金句…',
          });
        } else {
          emit({
            type: 'stage',
            requestId: req.requestId,
            stage: 'streaming',
            message: '正在极速匹配贴切金句…',
          });
        }

        const filtered =
          req.category === 'all'
            ? DEMO_QUOTES
            : DEMO_QUOTES.filter((q) => q.category === req.category);
        const list = filtered.length > 0 ? filtered : DEMO_QUOTES;

        const streamed: QuoteItem[] = [];
        for (const q of list) {
          await sleep(220, signal);
          streamed.push(q);
          emit({
            type: 'partial',
            requestId: req.requestId,
            quotes: [...streamed],
            rawText: JSON.stringify(streamed),
          });
        }

        await addHistoryRecord({
          input: req.input,
          category: req.category,
          mode: req.mode,
          followUp: req.followUp,
          quotes: list,
        });

        emit({
          type: 'done',
          requestId: req.requestId,
          quotes: list,
          usedWebSearch: req.mode === 'search_first',
          searchHitsCount: req.mode === 'search_first' ? 11 : 0,
          queries,
          profileName: '演示模式（无需 Key）',
          model: 'demo-stream-v1',
        });
      } catch {
        // aborted
      }
    };

    return () => {
      delete host.__QUOTESNAP_PREVIEW_MATCH__;
    };
  }, [demoMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setSpotlightOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      data-theme="light"
      style={{
        minHeight: '100vh',
        background: 'var(--qs-bg)',
        color: 'var(--qs-ink)',
        fontFamily: 'var(--qs-font-sans)',
        padding: '24px 20px 64px',
      }}
    >
      <div style={{ maxWidth: 1020, margin: '0 auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20,
            paddingBottom: 16,
            borderBottom: '1px solid var(--qs-border)',
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--qs-font-serif)',
                fontSize: 21,
              }}
            >
              觅句 · QuoteSnap 本地交互预览台
            </h1>
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 13,
                color: 'var(--qs-ink-secondary)',
              }}
            >
              预览 Spotlight 悬浮窗（按 Alt+Q 呼出）、Popup 工具栏弹窗与 Options 设置页
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12.5,
                padding: '6px 10px',
                borderRadius: 999,
                background: 'var(--qs-surface)',
                border: '1px solid var(--qs-border)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
              />
              模拟联网流式演示
            </label>

            <button
              type="button"
              className="qs-btn is-primary"
              onClick={() => {
                setSpotlightText('加班到十点在地铁上看窗外，觉得努力有点虚无，但还是不想认输');
                setSpotlightToken((n) => n + 1);
                setSpotlightOpen(true);
              }}
            >
              打开 Spotlight 悬浮窗 (Alt+Q)
            </button>

            <button
              type="button"
              className={`qs-btn ${view === 'popup' ? 'is-primary' : ''}`}
              onClick={() => setView('popup')}
            >
              Popup 视图
            </button>

            <button
              type="button"
              className={`qs-btn ${view === 'options' ? 'is-primary' : ''}`}
              onClick={() => setView('options')}
            >
              设置页视图
            </button>
          </div>
        </div>

        {view === 'popup' ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(320px, 460px) minmax(280px, 1fr)',
              gap: 24,
              alignItems: 'start',
            }}
          >
            <PopupApp
              embedded={true}
              onOpenOptionsFallback={() => setView('options')}
            />

            <div className="qs-section-card">
              <h2 className="qs-section-title">模拟宿主网页草稿箱（测试「一键插入」）</h2>
              <p className="qs-section-desc">
                点击右上角「打开 Spotlight 悬浮窗」或按 <code>Alt + Q</code>，匹配完成后点击卡片上的「插入」，金句会直接写入下方草稿箱。
              </p>
              <textarea
                className="qs-textarea-field"
                rows={8}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <OptionsApp embedded={true} />
        )}
      </div>

      <SpotlightApp
        open={spotlightOpen}
        initialText={spotlightText}
        autoRunToken={spotlightToken}
        canInsert={true}
        onClose={() => setSpotlightOpen(false)}
        onInsertText={(text) => setDraftText((prev) => `${prev}${text}\n`)}
        onOpenOptionsFallback={() => {
          setSpotlightOpen(false);
          setView('options');
        }}
      />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PreviewWorkbench />
  </React.StrictMode>
);
