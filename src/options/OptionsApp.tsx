import React, { useEffect, useRef, useState } from 'react';
import { SealMarkIcon } from '../components/icons';
import { runConnectionTest } from '../shared/bridge';
import {
  PROVIDER_PRESETS,
  createProfileFromPreset,
} from '../shared/presets';
import {
  exportBackup,
  getSettings,
  importBackup,
  saveSettings,
} from '../shared/storage';
import type {
  AiProfile,
  AppSettings,
  CopyFormat,
  MatchMode,
  ProviderPresetId,
  ThemeMode,
} from '../shared/types';

type SectionId = 'ai' | 'search' | 'preferences' | 'backup';

interface OptionsAppProps {
  embedded?: boolean;
}

export const OptionsApp: React.FC<OptionsAppProps> = ({ embedded = false }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [section, setSection] = useState<SectionId>('ai');
  const [editingProfileId, setEditingProfileId] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string>('');

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [includeKeysOnExport, setIncludeKeysOnExport] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getSettings().then((s) => {
      setSettings(s);
      setEditingProfileId(s.activeProfileId);
    });
  }, []);

  const persist = async (next: AppSettings, notice = '已自动保存') => {
    setSettings(next);
    await saveSettings(next);
    setSaveNotice(notice);
    setTimeout(() => setSaveNotice((prev) => (prev === notice ? '' : prev)), 1800);
  };

  if (!settings) {
    return null;
  }

  const editingProfile =
    settings.profiles.find((p) => p.id === editingProfileId) || settings.profiles[0];
  const presetMeta = PROVIDER_PRESETS[editingProfile.preset];

  const updateEditingProfile = (patch: Partial<AiProfile>) => {
    const nextProfiles = settings.profiles.map((p) =>
      p.id === editingProfile.id ? { ...p, ...patch } : p
    );
    setTestResult(null);
    void persist({ ...settings, profiles: nextProfiles });
  };

  const handlePresetChange = (presetId: ProviderPresetId) => {
    const preset = PROVIDER_PRESETS[presetId];
    updateEditingProfile({
      preset: presetId,
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
      useOpenRouterOnline: presetId === 'openrouter' ? true : undefined,
    });
  };

  const handleAddProfile = (presetId: ProviderPresetId) => {
    const created = createProfileFromPreset(presetId);
    const next: AppSettings = {
      ...settings,
      profiles: [...settings.profiles, created],
    };
    setEditingProfileId(created.id);
    setTestResult(null);
    void persist(next, '已新增配置方案');
  };

  const handleDeleteProfile = () => {
    if (settings.profiles.length <= 1) return;
    const remaining = settings.profiles.filter((p) => p.id !== editingProfile.id);
    const nextActive =
      settings.activeProfileId === editingProfile.id
        ? remaining[0].id
        : settings.activeProfileId;
    setEditingProfileId(remaining[0].id);
    setTestResult(null);
    void persist(
      { ...settings, profiles: remaining, activeProfileId: nextActive },
      '已删除配置方案'
    );
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await runConnectionTest(editingProfile);
    setTesting(false);
    setTestResult({ ok: res.ok, message: res.message });
  };

  const handleExport = async () => {
    const payload = await exportBackup(includeKeysOnExport);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quotesnap-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({
      ok: true,
      message: includeKeysOnExport
        ? '已导出完整备份（包含 API Key，请妥善保管）。'
        : '已导出分享安全备份（已自动脱敏剔除 API Key）。',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importBackup(text);
      const reloaded = await getSettings();
      setSettings(reloaded);
      setEditingProfileId(reloaded.activeProfileId);
      setBackupNotice({
        ok: true,
        message: `导入成功：${summary.profilesCount} 个接口配置、${summary.favoritesCount} 条收藏、${summary.historyCount} 条历史。`,
      });
    } catch (err) {
      setBackupNotice({
        ok: false,
        message: (err as Error)?.message || '导入失败，请确认文件为合法 JSON。',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className={`qs-options-page ${embedded ? 'is-embedded' : ''}`}
      data-theme={settings.theme}
    >
      <div className="qs-options-container">
        <header className="qs-options-topbar">
          <div className="qs-options-brand">
            <span style={{ color: 'var(--qs-accent)', display: 'inline-flex' }}>
              <SealMarkIcon size={30} />
            </span>
            <div>
              <h1>觅句 · QuoteSnap 设置</h1>
              <p>所有 API Key、收藏与历史仅保存在你的本地浏览器，不经过任何第三方中转服务器。</p>
            </div>
          </div>

          {saveNotice && <span className="qs-save-indicator">✓ {saveNotice}</span>}
        </header>

        <div className="qs-options-grid">
          <aside className="qs-nav-sidebar" aria-label="设置分组">
            <button
              type="button"
              className={`qs-nav-item ${section === 'ai' ? 'is-active' : ''}`}
              onClick={() => setSection('ai')}
            >
              AI 模型接口
            </button>
            <button
              type="button"
              className={`qs-nav-item ${section === 'search' ? 'is-active' : ''}`}
              onClick={() => setSection('search')}
            >
              联网检索引擎
            </button>
            <button
              type="button"
              className={`qs-nav-item ${section === 'preferences' ? 'is-active' : ''}`}
              onClick={() => setSection('preferences')}
            >
              偏好与提示词
            </button>
            <button
              type="button"
              className={`qs-nav-item ${section === 'backup' ? 'is-active' : ''}`}
              onClick={() => setSection('backup')}
            >
              备份与分享
            </button>
          </aside>

          <div>
            {/* Section 1: AI Profiles */}
            {section === 'ai' && (
              <section className="qs-section-card">
                <h2 className="qs-section-title">AI 模型接口方案（OpenAI 兼容协议）</h2>
                <p className="qs-section-desc">
                  支持保存多个配置方案，可在悬浮窗与 Popup 里一键切换。兼容 DeepSeek、OpenRouter、OpenAI、硅基流动、各类中转站以及本地 Ollama / LM Studio。
                </p>

                <div className="qs-profile-bar">
                  {settings.profiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`qs-profile-chip ${
                        p.id === editingProfile.id ? 'is-selected' : ''
                      }`}
                      onClick={() => {
                        setEditingProfileId(p.id);
                        setTestResult(null);
                      }}
                    >
                      <span>{p.name}</span>
                      {p.id === settings.activeProfileId && (
                        <span className="qs-default-dot">当前使用</span>
                      )}
                    </button>
                  ))}

                  <select
                    className="qs-select"
                    style={{ width: 'auto', height: 32, padding: '0 10px' }}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddProfile(e.target.value as ProviderPresetId);
                      }
                    }}
                  >
                    <option value="">+ 新增方案…</option>
                    {Object.values(PROVIDER_PRESETS).map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="qs-form-grid">
                  <label className="qs-field">
                    <span className="qs-label">方案名称</span>
                    <input
                      type="text"
                      className="qs-input"
                      value={editingProfile.name}
                      onChange={(e) => updateEditingProfile({ name: e.target.value })}
                    />
                  </label>

                  <label className="qs-field">
                    <span className="qs-label">接口预设类型</span>
                    <select
                      className="qs-select"
                      value={editingProfile.preset}
                      onChange={(e) =>
                        handlePresetChange(e.target.value as ProviderPresetId)
                      }
                    >
                      {Object.values(PROVIDER_PRESETS).map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="qs-field is-full">
                    <span className="qs-label">
                      Base URL
                      <span className="qs-label-hint">自动拼接 /chat/completions</span>
                    </span>
                    <input
                      type="url"
                      className="qs-input"
                      value={editingProfile.baseUrl}
                      onChange={(e) => updateEditingProfile({ baseUrl: e.target.value })}
                      placeholder="https://api.deepseek.com/v1"
                    />
                  </label>

                  <label className="qs-field is-full">
                    <span className="qs-label">
                      API Key
                      <span className="qs-label-hint">
                        {presetMeta.requiresApiKey ? '必填，仅存本地' : '本地模型可留空'}
                      </span>
                    </span>
                    <div className="qs-input-row">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        className="qs-input"
                        value={editingProfile.apiKey}
                        onChange={(e) => updateEditingProfile({ apiKey: e.target.value })}
                        placeholder={
                          presetMeta.requiresApiKey ? 'sk-...' : '本地模型无需填写（可选）'
                        }
                      />
                      <button
                        type="button"
                        className="qs-btn"
                        onClick={() => setShowApiKey((v) => !v)}
                      >
                        {showApiKey ? '隐藏' : '显示'}
                      </button>
                    </div>
                  </label>

                  <label className="qs-field is-full">
                    <span className="qs-label">模型名称（Model ID）</span>
                    <input
                      type="text"
                      className="qs-input"
                      value={editingProfile.model}
                      onChange={(e) => updateEditingProfile({ model: e.target.value })}
                      placeholder="例如 deepseek-chat / openai/gpt-4o-mini / qwen2.5:7b"
                    />
                    {presetMeta.suggestedModels.length > 0 && (
                      <div className="qs-suggested-models">
                        {presetMeta.suggestedModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            className="qs-model-chip"
                            onClick={() => updateEditingProfile({ model: m })}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </label>

                  {editingProfile.preset === 'openrouter' && (
                    <div className="qs-field is-full">
                      <div className="qs-toggle-row" style={{ padding: '6px 0' }}>
                        <div>
                          <div className="qs-toggle-title">
                            启用 OpenRouter 原生联网（自动附加 :online）
                          </div>
                          <div className="qs-toggle-desc">
                            开启后，在「联网核验」模式下会直接请求{' '}
                            <code>{editingProfile.model || 'model'}:online</code>，由模型自带实时联网核验出处，一步到位。
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          className="qs-checkbox"
                          checked={Boolean(editingProfile.useOpenRouterOnline)}
                          onChange={(e) =>
                            updateEditingProfile({
                              useOpenRouterOnline: e.target.checked,
                            })
                          }
                        />
                      </div>
                    </div>
                  )}

                  <div className="qs-field is-full">
                    <div className="qs-hint-callout">{presetMeta.hint}</div>
                  </div>
                </div>

                <div className="qs-btn-row">
                  <button
                    type="button"
                    className="qs-btn is-primary"
                    onClick={() => void handleTestConnection()}
                    disabled={testing}
                  >
                    {testing ? '测试中…' : '测试连接'}
                  </button>

                  {editingProfile.id !== settings.activeProfileId && (
                    <button
                      type="button"
                      className="qs-btn"
                      onClick={() =>
                        void persist(
                          { ...settings, activeProfileId: editingProfile.id },
                          `已切换默认方案为「${editingProfile.name}」`
                        )
                      }
                    >
                      设为当前默认方案
                    </button>
                  )}

                  {settings.profiles.length > 1 && (
                    <button
                      type="button"
                      className="qs-btn is-danger"
                      onClick={handleDeleteProfile}
                      style={{ marginLeft: 'auto' }}
                    >
                      删除此方案
                    </button>
                  )}
                </div>

                {testResult && (
                  <div
                    className={`qs-test-result ${
                      testResult.ok ? 'is-ok' : 'is-fail'
                    }`}
                  >
                    {testResult.message}
                  </div>
                )}
              </section>
            )}

            {/* Section 2: Search Providers */}
            {section === 'search' && (
              <section className="qs-section-card">
                <h2 className="qs-section-title">联网检索引擎（先搜后答 · 防伪名言）</h2>
                <p className="qs-section-desc">
                  在「联网核验」模式下，插件会先用 AI 将你的闲聊拆解为精准检索词，再并发搜索下方启用的数据源，最后强约束 AI 基于真实网页结果筛选金句并附上来源链接。
                </p>

                <div className="qs-toggle-row">
                  <div>
                    <div className="qs-toggle-title">
                      维基语录（Wikiquote 中 / 英官方 API）
                      <span className="qs-free-badge">免 Key · 推荐</span>
                    </div>
                    <div className="qs-toggle-desc">
                      直连 zh.wikiquote.org 与 en.wikiquote.org 官方 JSON 接口，零验证码、出处严谨，非常适合中外名人名言、书摘与经典影视台词。
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="qs-checkbox"
                    checked={settings.search.enableWikiquote}
                    onChange={(e) =>
                      void persist({
                        ...settings,
                        search: {
                          ...settings.search,
                          enableWikiquote: e.target.checked,
                        },
                      })
                    }
                  />
                </div>

                <div className="qs-toggle-row">
                  <div>
                    <div className="qs-toggle-title">
                      DuckDuckGo 公开网页检索兜底
                      <span className="qs-free-badge">免 Key</span>
                    </div>
                    <div className="qs-toggle-desc">
                      未配置专业搜索 API 时作为免 Key 泛网页检索源，补充古诗词、歌词与电影对白结果。
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="qs-checkbox"
                    checked={settings.search.enableDuckDuckGo}
                    onChange={(e) =>
                      void persist({
                        ...settings,
                        search: {
                          ...settings.search,
                          enableDuckDuckGo: e.target.checked,
                        },
                      })
                    }
                  />
                </div>

                <div className="qs-form-grid" style={{ marginTop: 18 }}>
                  <label className="qs-field is-full">
                    <span className="qs-label">
                      Serper.dev API Key（可选 · 中文搜索最强）
                      <span className="qs-label-hint">Google 搜索结果，注册送 2500 次</span>
                    </span>
                    <input
                      type="password"
                      className="qs-input"
                      value={settings.search.serperApiKey}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          search: {
                            ...settings.search,
                            serperApiKey: e.target.value,
                          },
                        })
                      }
                      placeholder="留空则不启用（推荐用于豆瓣书摘、古诗文与中文台词）"
                    />
                  </label>

                  <label className="qs-field is-full">
                    <span className="qs-label">
                      Tavily API Key（可选 · AI 专优正文提取）
                      <span className="qs-label-hint">每月免费 1000 次</span>
                    </span>
                    <input
                      type="password"
                      className="qs-input"
                      value={settings.search.tavilyApiKey}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          search: {
                            ...settings.search,
                            tavilyApiKey: e.target.value,
                          },
                        })
                      }
                      placeholder="tvly-..."
                    />
                  </label>

                  <label className="qs-field is-full">
                    <span className="qs-label">
                      自定义 SearXNG 实例地址（可选 · 极客免 Key 聚合）
                      <span className="qs-label-hint">需开启 format=json</span>
                    </span>
                    <input
                      type="url"
                      className="qs-input"
                      value={settings.search.searxngUrl}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          search: {
                            ...settings.search,
                            searxngUrl: e.target.value,
                          },
                        })
                      }
                      placeholder="例如 http://localhost:8080 或自建实例 URL"
                    />
                  </label>
                </div>
              </section>
            )}

            {/* Section 3: Preferences */}
            {section === 'preferences' && (
              <section className="qs-section-card">
                <h2 className="qs-section-title">使用偏好与自定义提示词</h2>
                <p className="qs-section-desc">
                  调整默认匹配模式、复制格式、主题以及属于你自己的文学审美偏好。
                </p>

                <div className="qs-form-grid">
                  <label className="qs-field">
                    <span className="qs-label">默认匹配模式</span>
                    <select
                      className="qs-select"
                      value={settings.defaultMode}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          defaultMode: e.target.value as MatchMode,
                        })
                      }
                    >
                      <option value="search_first">联网核验（先搜后答 · 推荐）</option>
                      <option value="fast_ai">极速纯 AI（跳过联网）</option>
                    </select>
                  </label>

                  <label className="qs-field">
                    <span className="qs-label">每次返回金句数量</span>
                    <select
                      className="qs-select"
                      value={settings.defaultCount}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          defaultCount: Number(e.target.value),
                        })
                      }
                    >
                      <option value={3}>3 条（更紧凑）</option>
                      <option value={4}>4 条（推荐）</option>
                      <option value={5}>5 条（更多候选）</option>
                    </select>
                  </label>

                  <label className="qs-field">
                    <span className="qs-label">一键复制格式</span>
                    <select
                      className="qs-select"
                      value={settings.copyFormat}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          copyFormat: e.target.value as CopyFormat,
                        })
                      }
                    >
                      <option value="quote_author">正文 + 作者（默认）</option>
                      <option value="quote_full">正文 + 作者与完整出处</option>
                      <option value="quote_only">仅金句正文</option>
                    </select>
                  </label>

                  <label className="qs-field">
                    <span className="qs-label">界面主题</span>
                    <select
                      className="qs-select"
                      value={settings.theme}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          theme: e.target.value as ThemeMode,
                        })
                      }
                    >
                      <option value="auto">跟随系统</option>
                      <option value="light">纸白浅色</option>
                      <option value="dark">墨黑深色</option>
                    </select>
                  </label>

                  <div className="qs-field is-full">
                    <div className="qs-toggle-row" style={{ padding: '4px 0' }}>
                      <div>
                        <div className="qs-toggle-title">悬浮窗复制后自动关闭</div>
                        <div className="qs-toggle-desc">
                          在网页按 Alt+Q 呼出悬浮窗，点选或按数字键 1–5 复制后立即退回原页面。
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        className="qs-checkbox"
                        checked={settings.autoCloseOnCopy}
                        onChange={(e) =>
                          void persist({
                            ...settings,
                            autoCloseOnCopy: e.target.checked,
                          })
                        }
                      />
                    </div>
                  </div>

                  <label className="qs-field is-full">
                    <span className="qs-label">
                      自定义审美 / 补充系统提示词（可选）
                    </span>
                    <textarea
                      className="qs-textarea-field"
                      rows={3}
                      value={settings.customSystemInstruction}
                      onChange={(e) =>
                        void persist({
                          ...settings,
                          customSystemInstruction: e.target.value,
                        })
                      }
                      placeholder="例如：偏好克制冷静的文字风格，多考虑唐宋诗词、港片台词和存在主义哲学家的原话，避免鸡汤。"
                    />
                  </label>

                  <div className="qs-field is-full">
                    <div className="qs-hint-callout">
                      <strong>快捷键提示：</strong>默认按 <code>Alt + Q</code> 在任意网页呼出悬浮窗；如需更改，请在浏览器地址栏打开{' '}
                      <code>chrome://extensions/shortcuts</code> 自定义。
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Section 4: Backup & Share */}
            {section === 'backup' && (
              <section className="qs-section-card">
                <h2 className="qs-section-title">本地备份与分享给朋友</h2>
                <p className="qs-section-desc">
                  你可以把接口模板、自定义审美提示词、收藏夹和历史打包为 JSON 文件备份；默认导出时自动剔除所有 API Key，方便直接发给朋友导入。
                </p>

                <div className="qs-toggle-row">
                  <div>
                    <div className="qs-toggle-title">导出时包含 API Key</div>
                    <div className="qs-toggle-desc">
                      仅用于你自己跨设备迁移时勾选；分享给朋友请保持关闭。
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="qs-checkbox"
                    checked={includeKeysOnExport}
                    onChange={(e) => setIncludeKeysOnExport(e.target.checked)}
                  />
                </div>

                <div className="qs-btn-row">
                  <button
                    type="button"
                    className="qs-btn is-primary"
                    onClick={() => void handleExport()}
                  >
                    导出 JSON 备份
                  </button>
                  <button
                    type="button"
                    className="qs-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    导入 JSON 备份
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleImportFile(e)}
                  />
                </div>

                {backupNotice && (
                  <div
                    className={`qs-test-result ${
                      backupNotice.ok ? 'is-ok' : 'is-fail'
                    }`}
                  >
                    {backupNotice.message}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
