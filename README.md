# 觅句 · QuoteSnap

一款面向写作、表达与日常灵感共鸣的浏览器扩展（Chrome / Edge / Arc / Brave · Manifest V3）。
输入一段描述、关键词，或只是随口一段闲聊，通过 **AI 理解 + 联网检索核验（先搜后答）**，快速匹配真实出处的**名人名言、古诗词、影视台词、歌词与书摘**。

---

## 核心特性

- **极速三入口**
  - **全局快捷键悬浮窗（Spotlight）**：任意网页按 `Alt + Q` 呼出（可在 `chrome://extensions/shortcuts` 自定义），Shadow DOM 彻底样式隔离；支持按数字键 `1–5` 或 `Alt + 1–5` 一键复制并自动关闭；如果在网页输入框中呼出，还支持**一键插入**到光标位置。
  - **网页划词匹配**：选中任意网页文字 → 右键菜单「用「觅句」匹配金句」，直接拉起悬浮窗并开始匹配。
  - **工具栏 Popup + 独立设置页**：随时速配、检索收藏夹、回放历史记录、管理多套 API 与联网配置。
- **联网核验「先搜后答」（防 AI 编造假名言）**
  - **Step 1**：LLM 将闲聊拆解为 2~3 组跨类别精准检索词；
  - **Step 2**：Background Service Worker 并发查询启用的搜索源（无浏览器 CORS 限制）；
  - **Step 3**：强约束 LLM 基于真实网页片段精筛金句，**增量流式渲染卡片**并附带可点击的出处核验链接。
  - 也可一键切至「极速 AI」模式跳过外部检索。
- **开箱免 Key 检索 + 高配搜索源扩展**
  - **内置免 Key**：中/英文维基语录（Wikiquote 官方 API）+ DuckDuckGo 公开检索兜底；
  - **可选高配**：Serper.dev（Google 搜索）、Tavily API、自建/公开 SearXNG 实例；
  - **模型原生联网**：OpenRouter 方案支持一键开启 `:online` 后缀。
- **统一 OpenAI 兼容协议 + 本地优先隐私**
  - 开箱预设：DeepSeek、OpenRouter、OpenAI / 各类中转站、硅基流动、本地 Ollama、LM Studio 与自定义接口；
  - 所有 API Key、收藏与历史仅保存在本地 `chrome.storage.local`，支持 **JSON 一键导出/导入**（导出默认自动剔除 API Key，方便直接分享配置给朋友）。

---

## 安装到 Chrome / Edge / Arc

### 方式一：直接下载安装包（免敲命令，推荐）

1. 打开本仓库的 [Releases 页面](https://github.com/cmjcmjcmj258-glitch/GW_GitHub/releases/latest)，下载最新的 `quotesnap-extension.zip` 并解压到一个文件夹；
2. 在浏览器地址栏打开 `chrome://extensions`（Edge 为 `edge://extensions`）；
3. 开启右上角的 **「开发者模式」**；
4. 点击 **「加载已解压的扩展程序」**，选择刚刚解压出来的文件夹；
5. 点击扩展图标 → 右上角齿轮打开设置页，填入你的 AI API Key（或直接选用本地 Ollama），点击 **「测试连接」** 即可使用！

### 方式二：从源码本地构建

```bash
npm install
npm run build
```

构建完成后会在项目根目录生成 `dist/` 文件夹，按上述第 2~5 步选择 `dist/` 目录加载即可。

### 打包分享与自动构建

```bash
npm run zip
```

会在根目录生成 `quotesnap-extension.zip`。仓库同时配置了 GitHub Actions（`.github/workflows/release.yml`）：每次推送到 `main` 会自动运行测试并打包上传 `.zip` 产物；推送 `v*` 版本标签时会自动发布新的 GitHub Release。

---

## 本地开发与 UI 预览

```bash
# 运行单元测试
npm test

# 启动交互式预览台（可直接在普通浏览器预览 Spotlight / Popup / Options）
npm run dev
```

### 使用本地 Ollama 的小提示

如果在测试连接或匹配时收到 `403` 错误，说明 Ollama 默认拒绝了浏览器扩展来源头。启动 Ollama 前设置环境变量即可：

```bash
OLLAMA_ORIGINS="*" ollama serve
```