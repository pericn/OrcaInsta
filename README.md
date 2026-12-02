# 🌊 OrcaInsta

专为**社交媒体长图**与**小红书 3:4 分页卡片**打造的 Markdown 实时排版与高清导出工具。纯前端运行，零后端依赖，支持桌面端与手机端流畅使用。

- **在线体验**: [https://orca-insta.vercel.app](https://orca-insta.vercel.app)
- **开源仓库**: [https://github.com/pericn/OrcaInsta](https://github.com/pericn/OrcaInsta)

## ✨ 核心功能

- **双模式预览与导出**
  - **长图模式**：实时渲染 Markdown，点击「导出长图」时若 `1080px` 宽下高度未超 `4000px` 则直接无感导出高清 PNG；超过 `4000px` 时渐进式提示可选**「智能分页打包」**（按段落边界无损切分为 `3000~4000px` 微信防糊多图 ZIP，手机端支持一键存入系统相册）或**「继续导出整图」**，同时支持复制剪贴板与导出 A4 PDF。
  - **小红书分页模式 (3:4)**：自动按 1080×1443 尺寸分页（首屏 `# ` 自动居中封面），支持手动插入分页符 `>>--->>` 与同页压缩符 `<<---<<`，一键打包下载 ZIP。
- **零 API Key 的 AI 排版助手（Copy Prompt 工作流）**
  - 内置资深排版师提示词（标准排版 / 分页卡片 / 长文精排三种预设），一键复制「指令 + 原文」发给 DeepSeek、ChatGPT、Claude、Kimi 或豆包。
  - 粘贴回 AI 生成的 Markdown 时自动剥离外层 ```` ```markdown ```` 代码块、检测原文保留度，并支持随时一键撤销。
- **精调视觉主题与中英混排**
  - 内置 5 套预设主题：**昼 / 夜 / 笺 / 林 / 霞**，可自由调节字号与行高。
  - 预览与导出时自动优化中英文与数字间距（跳过代码块与链接），自动隐藏 `[cite_start]` / `[cite: 88]` 类引用标记。
- **移动端优先体验**
  - 顶部单行导航、预览区独立主题与字号条、不遮挡正文的底部编辑工具栏，以及原生 `100dvh` 视口适配，编辑与预览页均可直接稳定导出。

## 🛠️ 本地运行

需要 Node.js 18+：

```bash
npm install
npm run dev
```

构建生产版本：

```bash
npm run build
npm run preview
```

## 📦 技术栈

- React 18 + TypeScript + Vite
- Tailwind CSS + `@tailwindcss/typography`
- `react-markdown` + `remark-gfm` + `remark-breaks`
- `html-to-image` + `jszip` + `html2pdf.js` (按需懒加载)
