import React, { useCallback, useEffect, useState } from 'react';
import { CloseIcon, SealMarkIcon, SettingsIcon } from '../components/icons';
import { MatcherPanel } from '../components/MatcherPanel';
import { openExtensionOptions } from '../shared/bridge';
import type { AppSettings, ThemeMode } from '../shared/types';

export interface SpotlightAppProps {
  open: boolean;
  initialText: string;
  autoRunToken: number;
  canInsert: boolean;
  onClose: () => void;
  onInsertText: (formattedText: string) => void;
  onOpenOptionsFallback?: () => void;
}

export const SpotlightApp: React.FC<SpotlightAppProps> = ({
  open,
  initialText,
  autoRunToken,
  canInsert,
  onClose,
  onInsertText,
  onOpenOptionsFallback,
}) => {
  const [theme, setTheme] = useState<ThemeMode>('auto');
  const [autoCloseOnCopy, setAutoCloseOnCopy] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const handleSettingsLoaded = useCallback((settings: AppSettings) => {
    setTheme(settings.theme);
    setAutoCloseOnCopy(settings.autoCloseOnCopy);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 1500);
  }, []);

  const handleCopied = useCallback(() => {
    showToast('已复制到剪贴板');
    if (autoCloseOnCopy) {
      setTimeout(() => onClose(), 220);
    }
  }, [autoCloseOnCopy, onClose, showToast]);

  const handleInsert = useCallback(
    (formattedText: string) => {
      onInsertText(formattedText);
      showToast('已插入到输入框');
      onClose();
    },
    [onInsertText, onClose, showToast]
  );

  if (!open && !toast) return null;

  return (
    <div data-theme={theme}>
      {open && (
        <div
          className="qs-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="觅句 QuoteSnap 速配浮窗"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          onKeyDown={(e) => {
            // Prevent host webpage shortcuts (e.g. GitHub '/', YouTube 'k') from firing while typing
            e.stopPropagation();
          }}
        >
          <div className="qs-dialog">
            <header className="qs-dialog-header">
              <div className="qs-brand">
                <span className="qs-brand-seal">
                  <SealMarkIcon size={20} />
                </span>
                <span className="qs-brand-title">觅句</span>
                <span className="qs-brand-sub">QuoteSnap</span>
              </div>

              <div className="qs-header-tools">
                <kbd className="qs-kbd" title="按 Esc 关闭浮窗">
                  ESC
                </kbd>
                <button
                  type="button"
                  className="qs-icon-btn"
                  title="打开设置（API 与联网搜索源）"
                  onClick={() => openExtensionOptions(onOpenOptionsFallback)}
                >
                  <SettingsIcon size={15} />
                </button>
                <button
                  type="button"
                  className="qs-icon-btn"
                  title="关闭"
                  onClick={onClose}
                >
                  <CloseIcon size={15} />
                </button>
              </div>
            </header>

            <div className="qs-dialog-body">
              <MatcherPanel
                initialText={initialText}
                autoRunToken={autoRunToken}
                canInsert={canInsert}
                autoFocus={true}
                onCopied={handleCopied}
                onInsertText={handleInsert}
                onOpenOptionsFallback={onOpenOptionsFallback}
                onSettingsLoaded={handleSettingsLoaded}
              />
            </div>
          </div>
        </div>
      )}

      {toast && <div className="qs-toast">{toast}</div>}
    </div>
  );
};
