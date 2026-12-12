import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import tokensCss from '../styles/tokens.css?inline';
import matcherCss from '../styles/matcher.css?inline';
import spotlightCss from './spotlight.css?inline';
import { SpotlightApp } from './SpotlightApp';

const HOST_ID = 'quotesnap-spotlight-host';

interface CapturedEditable {
  element: HTMLElement;
  selectionStart?: number | null;
  selectionEnd?: number | null;
  range?: Range;
}

class SpotlightController {
  private root: Root | null = null;
  private isOpen = false;
  private initialText = '';
  private autoRunToken = 0;
  private capturedEditable: CapturedEditable | null = null;

  private ensureMounted(): void {
    if (this.root) return;

    let host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_ID;
      host.style.all = 'initial';
      document.documentElement.appendChild(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';

    const styleEl = document.createElement('style');
    styleEl.textContent = `${tokensCss}\n${matcherCss}\n${spotlightCss}`;
    shadow.appendChild(styleEl);

    const mountPoint = document.createElement('div');
    shadow.appendChild(mountPoint);
    this.root = createRoot(mountPoint);
  }

  private captureActiveEditable(): void {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active.id === HOST_ID) {
      this.capturedEditable = null;
      return;
    }

    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
      const supportedTypes = ['text', 'search', 'url', 'email', ''];
      if (active instanceof HTMLInputElement && !supportedTypes.includes(active.type)) {
        this.capturedEditable = null;
        return;
      }
      this.capturedEditable = {
        element: active,
        selectionStart: active.selectionStart,
        selectionEnd: active.selectionEnd,
      };
      return;
    }

    if (active.isContentEditable) {
      const sel = window.getSelection();
      const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : undefined;
      this.capturedEditable = { element: active, range };
      return;
    }

    this.capturedEditable = null;
  }

  private insertIntoCapturedEditable = (text: string): void => {
    const captured = this.capturedEditable;
    if (!captured) return;

    const { element } = captured;
    element.focus();

    if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
      const start = captured.selectionStart ?? element.value.length;
      const end = captured.selectionEnd ?? element.value.length;
      const nextVal = element.value.slice(0, start) + text + element.value.slice(end);

      // Use native value setter so React-controlled inputs on host pages pick up the change
      const proto =
        element instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) {
        setter.call(element, nextVal);
      } else {
        element.value = nextVal;
      }

      const cursorPos = start + text.length;
      element.setSelectionRange(cursorPos, cursorPos);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    if (element.isContentEditable) {
      const sel = window.getSelection();
      if (sel && captured.range) {
        sel.removeAllRanges();
        sel.addRange(captured.range);
      }
      document.execCommand('insertText', false, text);
    }
  };

  public open(text?: string, autoRun = false): void {
    this.ensureMounted();
    if (!this.isOpen) {
      this.captureActiveEditable();
    }

    const selectionText = text ?? (window.getSelection()?.toString().trim() || '');
    if (selectionText) {
      this.initialText = selectionText;
    }
    if (autoRun && selectionText) {
      this.autoRunToken += 1;
    }
    this.isOpen = true;
    this.render();
  }

  public close = (): void => {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.render();
    this.capturedEditable?.element.focus();
  };

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  private render(): void {
    if (!this.root) return;
    this.root.render(
      <React.StrictMode>
        <SpotlightApp
          open={this.isOpen}
          initialText={this.initialText}
          autoRunToken={this.autoRunToken}
          canInsert={Boolean(this.capturedEditable)}
          onClose={this.close}
          onInsertText={this.insertIntoCapturedEditable}
        />
      </React.StrictMode>
    );
  }
}

declare global {
  interface Window {
    __QUOTESNAP_CONTROLLER__?: SpotlightController;
  }
}

if (!window.__QUOTESNAP_CONTROLLER__) {
  const controller = new SpotlightController();
  window.__QUOTESNAP_CONTROLLER__ = controller;

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'QUOTESNAP_TOGGLE_SPOTLIGHT') {
        controller.toggle();
        sendResponse({ ok: true });
        return false;
      }
      if (message?.type === 'QUOTESNAP_OPEN_WITH_TEXT') {
        controller.open(String(message.text || ''), Boolean(message.autoRun));
        sendResponse({ ok: true });
        return false;
      }
      return false;
    });
  }
}
