import React from 'react';
import { CATEGORY_LABEL_MAP } from '../shared/presets';
import type { QuoteItem } from '../shared/types';
import {
  BookmarkIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  InsertIcon,
} from './icons';

interface QuoteCardProps {
  quote: QuoteItem;
  index?: number;
  copied?: boolean;
  saved?: boolean;
  canInsert?: boolean;
  onCopy: (quote: QuoteItem) => void;
  onInsert?: (quote: QuoteItem) => void;
  onToggleSave?: (quote: QuoteItem) => void;
}

export const QuoteCard: React.FC<QuoteCardProps> = ({
  quote,
  index,
  copied = false,
  saved = false,
  canInsert = false,
  onCopy,
  onInsert,
  onToggleSave,
}) => {
  const attribution = [quote.author, quote.source].filter(Boolean).join(' · ');

  const renderVerification = () => {
    if (quote.verified === 'web' && quote.sourceUrl) {
      return (
        <a
          className="qs-verify-badge is-verified"
          href={quote.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={quote.sourceTitle || quote.sourceUrl}
        >
          <CheckIcon size={11} />
          已联网核验
          <ExternalLinkIcon size={10} />
        </a>
      );
    }
    if (quote.verified === 'model_web') {
      return quote.sourceUrl ? (
        <a
          className="qs-verify-badge is-verified"
          href={quote.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={quote.sourceTitle || quote.sourceUrl}
        >
          <CheckIcon size={11} />
          模型联网
          <ExternalLinkIcon size={10} />
        </a>
      ) : (
        <span className="qs-verify-badge is-verified">
          <CheckIcon size={11} />
          模型联网
        </span>
      );
    }
    return (
      <span className="qs-verify-badge is-unverified" title="未经过外部网页核验，正式引用建议再确认出处">
        AI 匹配 · 出处待核
      </span>
    );
  };

  return (
    <article className="qs-quote-card">
      <div className="qs-card-head">
        <div className="qs-card-meta-left">
          {typeof index === 'number' && (
            <kbd className="qs-kbd" title={`按 ${index + 1} 或 Alt+${index + 1} 快捷复制`}>
              {index + 1}
            </kbd>
          )}
          <span className="qs-cat-tag">{CATEGORY_LABEL_MAP[quote.category]}</span>
          {renderVerification()}
        </div>
      </div>

      <blockquote
        className="qs-quote-body"
        onClick={() => onCopy(quote)}
        title="点击直接复制"
      >
        「{quote.text}」
      </blockquote>

      {quote.translation && (
        <p className="qs-quote-translation">{quote.translation}</p>
      )}

      {attribution && <div className="qs-quote-attribution">—— {attribution}</div>}

      {quote.reason && <div className="qs-quote-reason">{quote.reason}</div>}

      <div className="qs-card-actions">
        {onToggleSave && (
          <button
            type="button"
            className={`qs-action-btn ${saved ? 'is-saved' : ''}`}
            onClick={() => onToggleSave(quote)}
          >
            <BookmarkIcon size={12} filled={saved} />
            {saved ? '已收藏' : '收藏'}
          </button>
        )}

        {canInsert && onInsert && (
          <button
            type="button"
            className="qs-action-btn"
            onClick={() => onInsert(quote)}
            title="直接插入到刚才的网页输入框"
          >
            <InsertIcon size={12} />
            插入
          </button>
        )}

        <button
          type="button"
          className="qs-action-btn is-primary"
          onClick={() => onCopy(quote)}
        >
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
    </article>
  );
};
