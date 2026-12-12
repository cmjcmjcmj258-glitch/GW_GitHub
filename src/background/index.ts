import { executeQuoteMatch } from '../shared/engine';
import { testProfileConnection } from '../shared/llm';
import type { AiProfile, MatchRequest, MatchStreamEvent } from '../shared/types';

const CONTEXT_MENU_ID = 'quotesnap-match-selection';

function registerContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: '用「觅句」匹配金句',
      contexts: ['selection'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenu();
});

async function sendToTabWithInjection(
  tabId: number,
  message: Record<string, unknown>
): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // Content script might not be loaded yet on pre-existing tabs; inject dynamically
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content.js'],
      });
      await chrome.tabs.sendMessage(tabId, message);
    } catch {
      // Restricted pages like chrome:// or Chrome Web Store cannot run content scripts
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab?.id) return;
  const selectedText = (info.selectionText || '').trim();
  if (!selectedText) return;
  void sendToTabWithInjection(tab.id, {
    type: 'QUOTESNAP_OPEN_WITH_TEXT',
    text: selectedText,
    autoRun: true,
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-spotlight') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  await sendToTabWithInjection(tab.id, {
    type: 'QUOTESNAP_TOGGLE_SPOTLIGHT',
  });
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'quotesnap-match') return;

  const activeControllers = new Map<string, AbortController>();
  let disconnected = false;

  const safePost = (event: MatchStreamEvent) => {
    if (disconnected) return;
    try {
      port.postMessage(event);
    } catch {
      disconnected = true;
    }
  };

  port.onDisconnect.addListener(() => {
    disconnected = true;
    for (const controller of activeControllers.values()) {
      controller.abort();
    }
    activeControllers.clear();
  });

  port.onMessage.addListener((msg: { type: string; payload?: MatchRequest; requestId?: string }) => {
    if (msg.type === 'cancel' && msg.requestId) {
      const controller = activeControllers.get(msg.requestId);
      if (controller) {
        controller.abort();
        activeControllers.delete(msg.requestId);
      }
      return;
    }

    if (msg.type === 'match' && msg.payload) {
      const request = msg.payload;
      // Abort any previous in-flight request on this port
      for (const controller of activeControllers.values()) {
        controller.abort();
      }
      activeControllers.clear();

      const controller = new AbortController();
      activeControllers.set(request.requestId, controller);

      void executeQuoteMatch({
        request,
        emit: safePost,
        signal: controller.signal,
      }).finally(() => {
        activeControllers.delete(request.requestId);
      });
    }
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'TEST_PROFILE_CONNECTION' && message.profile) {
    void testProfileConnection(message.profile as AiProfile).then(sendResponse);
    return true;
  }

  if (message?.type === 'OPEN_OPTIONS') {
    void chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
