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
    badge: '通用',
    description: '一字不改，仅补全标题层级、列表、荧光标记与分布图。',
    extraRules: [],
  },
  {
    id: 'xiaohongshu',
    name: '分页卡片',
    badge: '3:4 友好',
    description: '适配 3:4 分页节奏，按主题合理使用分页符与同页压缩符。',
    extraRules: [
      '优先用一级标题（#）做封面标题，用二级标题（##）和列表梳理主体结构，保持每页信息密度均衡，方便 3:4 卡片分页阅读。',
    ],
  },
  {
    id: 'editorial',
    name: '长文精排',
    badge: '金句突出',
    description: '适合长图阅读，用引用块、荧光高亮与分布图增强视觉节奏。',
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
    '（！非常重要）**确保**不可更改原文本的任何内容，仅增加 Markdown 排版标记符号。',
    '中文**不可以**使用斜体标记。',
    '直接回复我符号标记后的内容，不需要和我交互。',
    [
      '支持特色组件「阶梯引导线分布图」：当原文包含先后步骤、阶段流程或递进方法论时，可使用「二级引用 + 有序列表（>> 1. ）」进行标记（用 `|` 分隔步骤标题与简短副说明；若某一步骤下有细分条目，可在其下方缩进二级无序列表实现独立分行，切勿删改原文）：',
      '  >> 1. 步骤标题 | 简短副说明',
      '  >>    - 子要点一',
      '  >>    - 子要点二',
      '  >> 2. 下一步骤 | 简短副说明',
    ].join('\n'),
  ];

  preset.extraRules.forEach((rule) => rules.push(rule));

  if (options.includePageBreaks) {
    rules.push(
      '支持独立使用的分页控制符（均需单独占一行，可按需单独使用，无需成对搭配）：在主题大转折处可插入强制分页符 `>>--->>` 开启新页；若某一页末尾略微溢出希望收纳在同一张 3:4 卡片内，可在该页结尾单独插入同页压缩符 `<<---<<`（系统会自动压缩当前溢出页而不影响前面页面，按需克制使用）。'
    );
  }

  if (options.wrapInCodeBlock) {
    rules.push('请把最终结果完整放在一个 ```markdown 代码块中输出，方便我一键复制。');
  }

  const numberedRules = rules.map((r, i) => `${i + 1}. ${r}`).join('\n');

  return [
    '你是一个资深文字排版师，擅长使用 Markdown 文案排版。理解下面的文字内容，并增加 Markdown 标记，增加其可读性。',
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
  const embeddedFenceMatch = trimmed.match(
    /^[^\n`]{0,120}\r?\n```(?:markdown|md)[ \t]*\r?\n([\s\S]*?)\r?\n```(?:\s*[\r\n]+[^\n`]{0,120})?$/i
  );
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
