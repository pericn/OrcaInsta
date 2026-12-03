import { ThemeConfig, TypographyConfig, LayoutDensity } from './types';

export const DEFAULT_MARKDOWN = `# 纸页与屏幕之间的慢阅读

在信息如潮水般涌过的手机屏幕上，我们依然怀念翻开一本实体书时的从容感。1950 年代的铅印译丛之所以耐读，并非因为繁复的装饰，而在于**字怀的舒展、油墨压入棉纸的微弱呼吸**，以及==恰到好处的版心留白==。

当传统书籍排印法则遇上现代移动端的 Typography 规范，长文便重新拥有了值得停留的节奏：

>> 1. 字面与气口 | 段距始终大于行距，在留白中建立阅读秩序
>> 2. 油墨与纸感 | 微米级低饱和纸底，消除纯白屏幕的刺眼眩光
>> 3. 连续的视线 | 严守避头尾与防孤断禁则，让翻页如纸书顺滑

---

## 一、看不见的排版细节

好的版式往往是「隐形」的。读者很少会刻意注意到某一行字为什么顺眼，但一旦段尾掉下孤零零的一个字，或是翻页时标题与正文首段被生硬劈开，阅读的沉浸感便会在瞬间被打断。

> 真正克制的排版应当像一只透明的水晶杯——所有的分寸与工艺，都是为了盛放文字本身的光泽，绝不喧宾夺主。

在日常写作与笔记整理中，清晰的层级能够让复杂的思绪自然舒展：

* **节奏控制**：紧凑档适合高密度知识清单，呼吸档则为随笔与诗行留出充沛余韵。
* **视觉锚点**：用克制的符号与半高标记替代满篇刺眼的高饱和红字。
* **克制留白**：摒弃~~生硬拥挤的满版堆砌~~，让眼睛在段落转折处得以小憩。

而在梳理严谨的方法论或步骤时，编号序列能建立明确的先后逻辑：

1. 先定全文主基调与行长，使每行维持在 18 至 28 字的舒适视幅内。
2. 用二级标题划分叙事章节，保持标题「上松下紧」的视觉亲密性。
3. 将核心论据沉淀为精炼的表格或代码片段，方便读者随时回溯核对。

---

## 二、结构化数据与代码排印

### 1. 传统铅印与现代屏读参数对照

| 排版维度 | 传统纸质书籍 | 移动端电子长图 / 3:4 卡片 |
| :--- | :--- | :--- |
| **最佳行长** | 28 – 38 字 | 18 – 28 字（减少横向扫视疲劳） |
| **正文行高** | 1.55 – 1.75 倍 | 1.66 – 2.04 倍（适配高字面率汉字） |
| **换页禁则** | 严禁孤行、背题 | 标题自动绑定首段，跨页上下至少留 2 行 |

### 2. 版心规则声明示例

当文章包含技术笔记或配置片段时，行内标记如 \`line-break: strict\` 与独立代码块会自动匹配当前纸面的同色系柔和底色，避免突兀的明暗割裂：

\`\`\`typescript
const editorialRules = {
  punctuation: 'strict-cjk',
  preventOrphanChar: true,
  keepHeadingWithNext: true,
};
\`\`\`

*—— 愿每一段认真写下的文字，都能被温柔地阅读*`;

export const THEMES: ThemeConfig[] = [
  {
    id: 'print',
    name: '印',
    subtitle: '原石棉纸 · 汇文明朝 × 屏显臻宋',
    swatch: 'bg-[#ECE6DB] border border-[#9E8F7B]',
    swatchDot: '#3E3224',
    paperBg: '#EFEAE1',
    inkColor: '#3D3123',
    headingColor: '#33271A',
    accentColor: '#3D3123',
    secondaryAccent: '#6E5D47',
    mutedColor: '#7E7365',
    borderColor: '#DAD1C2',
    frameRgb: '61, 49, 35',
    quoteBg: 'rgba(67, 54, 39, 0.045)',
    codeBg: '#E6E0D4',
    codeText: '#382D20',
    codeBorder: 'rgba(62, 50, 36, 0.15)',
    highlightBg: 'rgba(196, 154, 92, 0.34)',
    shadowClass: 'shadow-[0_18px_40px_-16px_rgba(48,36,22,0.2)]',
    defaultFont: 'print-serif',
    bulletStyle: 'diamond',
    hasPaperGrain: true,
    isDark: false,
  },
  {
    id: 'orca',
    name: '鲸',
    subtitle: '公众号星光 · 叠影编号与虎鲸衬底',
    swatch: 'bg-[#FCFBF9] border border-[#DCD6CA]',
    swatchDot: '#E8B84B',
    paperBg: '#FCFBF9',
    inkColor: '#353228',
    headingColor: '#24211B',
    accentColor: '#353228',
    secondaryAccent: '#E2B24A',
    mutedColor: '#8A8478',
    borderColor: '#EAE5DC',
    frameRgb: '53, 50, 40',
    quoteBg: '#FFFFFF',
    codeBg: '#F4F1EB',
    codeText: '#353228',
    codeBorder: 'rgba(53, 50, 40, 0.11)',
    highlightBg: 'rgba(147, 218, 231, 0.62)',
    shadowClass: 'shadow-[0_18px_40px_-16px_rgba(32,30,24,0.13)]',
    defaultFont: 'sans',
    bulletStyle: 'star',
    hasPaperGrain: false,
    isDark: false,
  },
  {
    id: 'botanical',
    name: '野',
    subtitle: '东方植物志 · 茶苔题头与莲影衬底',
    swatch: 'bg-[#84906B] border border-[#687451]',
    swatchDot: '#F4F5EE',
    paperBg: '#F5F6F0',
    inkColor: '#3C4234',
    headingColor: '#2E3526',
    accentColor: '#4A563B',
    secondaryAccent: '#7C8863',
    mutedColor: '#757C6A',
    borderColor: '#DCE0D2',
    frameRgb: '60, 66, 52',
    quoteBg: 'rgba(132, 144, 107, 0.08)',
    codeBg: '#ECEEE5',
    codeText: '#353B2D',
    codeBorder: 'rgba(74, 86, 59, 0.15)',
    highlightBg: 'rgba(181, 196, 149, 0.44)',
    shadowClass: 'shadow-[0_18px_40px_-16px_rgba(45,54,36,0.16)]',
    defaultFont: 'poetic-serif',
    bulletStyle: 'leaf',
    hasPaperGrain: false,
    isDark: false,
  },
  {
    id: 'indigo',
    name: '靛',
    subtitle: '独立书店 · 浓郁靛蓝油墨与微暖棉纸',
    swatch: 'bg-[#FAF9F5] border border-[#1E3580]',
    swatchDot: '#26439E',
    paperBg: '#FAF9F5',
    inkColor: '#21367A',
    headingColor: '#192C6B',
    accentColor: '#26439E',
    secondaryAccent: '#3B56B0',
    mutedColor: '#6373A1',
    borderColor: '#E2E5EE',
    frameRgb: '27, 49, 122',
    quoteBg: '#F4F6FB',
    codeBg: '#F0F3FA',
    codeText: '#1D3173',
    codeBorder: 'rgba(33, 54, 122, 0.14)',
    highlightBg: 'rgba(66, 104, 214, 0.20)',
    shadowClass: 'shadow-[0_18px_40px_-16px_rgba(27,49,122,0.16)]',
    defaultFont: 'sans',
    bulletStyle: 'sparkle',
    hasPaperGrain: false,
    isDark: false,
  },
  {
    id: 'minimal',
    name: '素',
    subtitle: '纯粹黑白 · 高反差留白与空间呼吸感',
    swatch: 'bg-[#FFFFFF] border border-[#CCCCCC]',
    swatchDot: '#111111',
    paperBg: '#FFFFFF',
    inkColor: '#121212',
    headingColor: '#000000',
    accentColor: '#0A0A0A',
    secondaryAccent: '#1A1A1A',
    mutedColor: '#737373',
    borderColor: '#E6E6E6',
    frameRgb: '17, 17, 17',
    quoteBg: '#F8F8F8',
    codeBg: '#F6F6F6',
    codeText: '#141414',
    codeBorder: 'rgba(0, 0, 0, 0.09)',
    highlightBg: 'rgba(0, 0, 0, 0.11)',
    shadowClass: 'shadow-[0_16px_38px_-14px_rgba(0,0,0,0.10)]',
    defaultFont: 'sans',
    bulletStyle: 'dash',
    hasPaperGrain: false,
    isDark: false,
  },
  {
    id: 'night-cold',
    name: '曜',
    subtitle: '极夜深海 · 冷岩板蓝与冰川柔银',
    swatch: 'bg-[#131923] border border-[#324158]',
    swatchDot: '#8AB8E6',
    paperBg: '#131923',
    inkColor: '#DAE3EE',
    headingColor: '#EEF3FA',
    accentColor: '#9AC4EE',
    secondaryAccent: '#6C9FD4',
    mutedColor: '#8394AA',
    borderColor: '#253142',
    frameRgb: '154, 196, 238',
    quoteBg: 'rgba(138, 184, 230, 0.07)',
    codeBg: '#1A2230',
    codeText: '#DCE6F2',
    codeBorder: 'rgba(154, 196, 238, 0.15)',
    highlightBg: 'rgba(92, 148, 206, 0.34)',
    shadowClass: 'shadow-[0_20px_44px_-14px_rgba(6,10,18,0.58)]',
    defaultFont: 'sans',
    bulletStyle: 'ice',
    hasPaperGrain: false,
    isDark: true,
  },
];

export interface DensitySpec {
  lineHeight: number;
  letterSpacingEm: number;
  paragraphGapEm: number;
  listItemGapEm: number;
  blockGapEm: number;
  dividerGapEm: number;
  trailConnectorEm: number;
  headingTopEm: number;
  headingBottomEm: number;
  longPaddingClass: string;
  longExportPaddingPx: string;
  longFrameInsetPx: number;
  xhPaddingX: number;
  xhPaddingTop: number;
  xhFrameInsetPx: number;
}

export const DENSITY_SPECS: Record<LayoutDensity, DensitySpec> = {
  compact: {
    lineHeight: 1.68,
    letterSpacingEm: 0,
    paragraphGapEm: 0.8,
    listItemGapEm: 0.34,
    blockGapEm: 0.92,
    dividerGapEm: 1.1,
    trailConnectorEm: 1.05,
    headingTopEm: 1.32,
    headingBottomEm: 0.5,
    longPaddingClass: 'px-7 py-7 sm:px-9 sm:py-8',
    longExportPaddingPx: '34px 38px',
    longFrameInsetPx: 10,
    xhPaddingX: 90,
    xhPaddingTop: 88,
    xhFrameInsetPx: 26,
  },
  balanced: {
    lineHeight: 1.85,
    letterSpacingEm: 0.025,
    paragraphGapEm: 1.12,
    listItemGapEm: 0.48,
    blockGapEm: 1.25,
    dividerGapEm: 1.5,
    trailConnectorEm: 1.45,
    headingTopEm: 1.64,
    headingBottomEm: 0.62,
    longPaddingClass: 'px-8 py-9 sm:px-10 sm:py-11',
    longExportPaddingPx: '46px 46px',
    longFrameInsetPx: 12,
    xhPaddingX: 104,
    xhPaddingTop: 102,
    xhFrameInsetPx: 30,
  },
  airy: {
    lineHeight: 2.02,
    letterSpacingEm: 0.055,
    paragraphGapEm: 1.42,
    listItemGapEm: 0.64,
    blockGapEm: 1.58,
    dividerGapEm: 1.9,
    trailConnectorEm: 1.82,
    headingTopEm: 1.92,
    headingBottomEm: 0.74,
    longPaddingClass: 'px-8 py-10 sm:px-12 sm:py-14',
    longExportPaddingPx: '56px 52px',
    longFrameInsetPx: 14,
    xhPaddingX: 118,
    xhPaddingTop: 116,
    xhFrameInsetPx: 34,
  },
};

export const FONT_SIZE_SPECS: Record<
  TypographyConfig['fontSize'],
  {
    longFontPx: number;
    xhBasePx: number;
    h1Ratio: number;
    h2Ratio: number;
    h3Ratio: number;
  }
> = {
  sm: {
    longFontPx: 14.5,
    xhBasePx: 29,
    h1Ratio: 1.72,
    h2Ratio: 1.32,
    h3Ratio: 1.12,
  },
  base: {
    longFontPx: 16.2,
    xhBasePx: 33.5,
    h1Ratio: 1.68,
    h2Ratio: 1.3,
    h3Ratio: 1.12,
  },
  lg: {
    longFontPx: 18,
    xhBasePx: 38,
    h1Ratio: 1.6,
    h2Ratio: 1.26,
    h3Ratio: 1.1,
  },
  xl: {
    longFontPx: 20,
    xhBasePx: 42.5,
    h1Ratio: 1.52,
    h2Ratio: 1.22,
    h3Ratio: 1.08,
  },
};

export const TYPOGRAPHY_CONFIGS: Record<string, TypographyConfig> = {
  base: {
    fontSize: 'base',
    lineHeight: 'airy',
    fontStyle: 'auto',
    frameStyle: 'single',
    enableMotifs: true,
    showPageNumbers: true,
    customFooter: '',
  },
};

export const APP_VERSION = '2.1.0';
