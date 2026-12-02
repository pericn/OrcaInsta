// Prompt builder and AI response cleanup for the zero-API-key Markdown formatting workflow

export type PromptPresetId = 'standard' | 'xiaohongshu' | 'editorial';

export interface PromptPreset {
  id: PromptPresetId;
  name: string;
  badge: string;
  description: string;
  extraRules: string[];
}

export interface PromptBuildOptions {
  preset: PromptPresetId;
  wrapInCodeBlock: boolean;
  includePageBreaks: boolean;
}

export const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: 'standard',
    name: '标准排版',
    badge: '原版指令',
    description: '沿用经典排版师提示词，严格保留原文一字不改，仅补全清晰的标题、列表与强调标记。',
    extraRules: [],
  },
  {
    id: 'xiaohongshu',
    name: '分页卡片',
    badge: '3:4 友好',
    description: '适合小红书分页阅读，层级更鲜明、段落更有节奏，依然严格保留原文内容。',
    extraRules: [
      '优先提炼出清晰的一级标题（#）作为封面，用二级标题（##）和无序列表梳理主体结构，方便 3:4 卡片分页阅读。',
    ],
  },
  {
    id: 'editorial',
    name: '长文精排',
    badge: '金句突出',
    description: '适合公众号、长微博或笔记长图，适度使用引用块突出观点金句与核心结论。',
    extraRules: [
      '对于适合高亮的观点、总结或提示性句子，可使用引用块（> ）、加粗（**）或半高荧光标记（==关键词==）增强层次感，避免整段大面积加粗。',
    ],
  },
];

export const AI_CHATBOT_LINKS = [
  { name: 'DeepSeek', url: 'https://chat.deepseek.com/' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/' },
  { name: 'Kimi', url: 'https://kimi.moonshot.cn/' },
  { name: '豆包', url: 'https://www.doubao.com/chat/' },
];

export function buildFormattingPrompt(sourceText: string, options: PromptBuildOptions): string {
  const preset = PROMPT_PRESETS.find((p) => p.id === options.preset) || PROMPT_PRESETS[0];

  const rules: string[] = [
    '（！非常重要）**确保**不可更改原文本的任何内容，仅增加标记符号。',
    '中文**不可以**使用斜体标记。',
    '直接回复我符号标记后的内容，不需要和我交互。',
  ];

  preset.extraRules.forEach((rule) => rules.push(rule));

  if (options.includePageBreaks) {
    rules.push('如需在主题大转折处手动分页，可单独占一行插入 `>>--->>` 分页符（切勿过度使用）。');
  }

  if (options.wrapInCodeBlock) {
    rules.push('请把最终结果完整放在一个 ```markdown 代码块中输出，方便我一键复制。');
  }

  const numberedRules = rules.map((r, i) => `${i + 1}. ${r}`).join('\n');

  return [
    '你是一个资深文字排版师，擅长使用 markdown 文案排版。理解下面的文字内容，并增加 markdown 标记，增加其可读性。',
    '',
    '# 原则：',
    numberedRules,
    '',
    '# 内容：',
    sourceText.trim(),
  ].join('\n');
}

export interface CleanedAIResult {
  markdown: string;
  strippedCodeFence: boolean;
}

/**
 * Extracts clean Markdown from an AI chatbot response.
 * Automatically unwraps an outer ```markdown ... ``` fence if present.
 */
export function extractMarkdownFromAIResponse(raw: string): CleanedAIResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { markdown: '', strippedCodeFence: false };
  }

  // Case 1: Entire response is wrapped in a single markdown/md/plain code fence
  const exactFenceMatch = trimmed.match(/^```(?:markdown|md|text)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  if (exactFenceMatch) {
    return {
      markdown: exactFenceMatch[1].trim(),
      strippedCodeFence: true,
    };
  }

  // Case 2: Short conversational lead-in followed by a markdown code fence
  const embeddedFenceMatch = trimmed.match(/^[^\n`]{0,120}\r?\n```(?:markdown|md)[ \t]*\r?\n([\s\S]*?)\r?\n```(?:\s*[\r\n]+[^\n`]{0,120})?$/i);
  if (embeddedFenceMatch) {
    return {
      markdown: embeddedFenceMatch[1].trim(),
      strippedCodeFence: true,
    };
  }

  return {
    markdown: trimmed,
    strippedCodeFence: false,
  };
}

/**
 * Strips common Markdown markers to compare plain content preservation.
 */
function stripMarkdownToPlainText(text: string): string {
  return text
    .replace(/>>--->>|<<---<</g, '')
    .replace(/```[\w-]*\n?/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^(?:>\s?)+/gm, '')
    .replace(/^[\s]*([-*+]|\d+\.)\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^-{3,}$/gm, '')
    .replace(/\s+/g, '');
}

/**
 * Estimates how faithfully the formatted output preserves original characters (0-100).
 */
export function computePreservationScore(original: string, formatted: string): number {
  const a = stripMarkdownToPlainText(original);
  const b = stripMarkdownToPlainText(formatted);
  if (!a || !b) return 0;

  // Character multiset overlap (fast, order-tolerant, ideal for non-rewrite sanity check)
  const counts = new Map<string, number>();
  for (const ch of a) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }

  let matched = 0;
  for (const ch of b) {
    const c = counts.get(ch) || 0;
    if (c > 0) {
      matched++;
      counts.set(ch, c - 1);
    }
  }

  const maxLen = Math.max(a.length, b.length);
  return Math.round((matched / maxLen) * 100);
}
