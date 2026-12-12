import { executeQuoteMatch } from './engine';
import { testProfileConnection } from './llm';
import type { AiProfile, MatchRequest, MatchStreamEvent } from './types';

export interface MatchStreamHandle {
  cancel: () => void;
}

function isChromeExtensionRuntime(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime && typeof chrome.runtime.connect === 'function' && chrome.runtime.id)
  );
}

/**
 * Starts a quote matching stream.
 * - In Chrome Extension runtime: streams via MV3 Background Service Worker port (bypasses CORS cleanly).
 * - In local preview.html workbench: runs the shared engine directly (or delegates to an optional preview handler).
 */
export function startMatchStream(
  request: MatchRequest,
  onEvent: (event: MatchStreamEvent) => void
): MatchStreamHandle {
  const previewHandler = (
    globalThis as unknown as {
      __QUOTESNAP_PREVIEW_MATCH__?: (
        req: MatchRequest,
        emit: (ev: MatchStreamEvent) => void,
        signal: AbortSignal
      ) => Promise<void>;
    }
  ).__QUOTESNAP_PREVIEW_MATCH__;

  if (previewHandler) {
    const controller = new AbortController();
    void previewHandler(request, onEvent, controller.signal);
    return { cancel: () => controller.abort() };
  }

  if (isChromeExtensionRuntime()) {
    const port = chrome.runtime.connect({ name: 'quotesnap-match' });
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        port.disconnect();
      } catch {
        // ignore
      }
    };

    port.onMessage.addListener((event: MatchStreamEvent) => {
      if (event.requestId !== request.requestId) return;
      onEvent(event);
      if (event.type === 'done' || event.type === 'error') {
        cleanup();
      }
    });

    port.onDisconnect.addListener(() => {
      closed = true;
    });

    port.postMessage({ type: 'match', payload: request });

    return {
      cancel: () => {
        if (!closed) {
          try {
            port.postMessage({ type: 'cancel', requestId: request.requestId });
          } catch {
            // ignore
          }
          cleanup();
        }
      },
    };
  }

  // Fallback for direct browser dev mode
  const controller = new AbortController();
  void executeQuoteMatch({
    request,
    emit: onEvent,
    signal: controller.signal,
  });
  return { cancel: () => controller.abort() };
}

export async function runConnectionTest(profile: AiProfile): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}> {
  if (isChromeExtensionRuntime()) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { type: 'TEST_PROFILE_CONNECTION', profile },
        (res) => {
          if (chrome.runtime.lastError || !res) {
            resolve({
              ok: false,
              latencyMs: 0,
              model: profile.model,
              message: chrome.runtime.lastError?.message || '后台服务无响应',
            });
            return;
          }
          resolve(res);
        }
      );
    });
  }
  return testProfileConnection(profile);
}

export function openExtensionOptions(onPreviewFallback?: () => void): void {
  if (isChromeExtensionRuntime()) {
    if (chrome.runtime.openOptionsPage) {
      void chrome.runtime.openOptionsPage();
    } else {
      chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' });
    }
    return;
  }
  onPreviewFallback?.();
}
