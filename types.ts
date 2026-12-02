export type ThemeId = 'print' | 'orca' | 'botanical' | 'indigo' | 'minimal' | 'night-cold';

export type BulletStyle = 'diamond' | 'star' | 'leaf' | 'sparkle' | 'dash' | 'ice';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  swatchDot?: string;
  paperBg: string;
  inkColor: string;
  headingColor: string;
  accentColor: string;
  secondaryAccent: string;
  mutedColor: string;
  borderColor: string;
  frameRgb: string;
  quoteBg: string;
  codeBg: string;
  codeText: string;
  codeBorder: string;
  highlightBg: string;
  shadowClass: string;
  defaultFont: 'sans' | 'print-serif' | 'poetic-serif';
  bulletStyle: BulletStyle;
  hasPaperGrain?: boolean;
  isDark?: boolean;
}

export type PreviewMode = 'long' | 'xh';

export type ExportAction = 'long' | 'long-split' | 'xh' | 'copy' | 'pdf' | null;

export type LayoutDensity = 'compact' | 'balanced' | 'airy';

export type FontStyleChoice = 'auto' | 'sans' | 'serif';

export type FrameStyleChoice = 'none' | 'single' | 'double';

export interface TypographyConfig {
  fontSize: 'sm' | 'base' | 'lg' | 'xl';
  lineHeight: LayoutDensity;
  fontStyle?: FontStyleChoice;
  frameStyle?: FrameStyleChoice;
  enableMotifs?: boolean;
  showPageNumbers?: boolean;
  customFooter?: string;
}

export interface EditorState {
  content: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
}
