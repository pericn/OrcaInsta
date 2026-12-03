import React from 'react';
import { BulletStyle, ThemeConfig } from '../types';
import { ORCA_STARS_DATA_URI, ORCA_WHALE_DATA_URI } from '../services/orcaAssets';

/**
 * Official Phosphor Icons (@phosphor-icons/core v2.1.1, MIT License) vector paths
 * + Authentic OrcaEditor SVG assets.
 */
const PHOSPHOR_PATHS = {
  sparkleFill:
    'M208,144a15.78,15.78,0,0,1-10.42,14.94L146,178l-19,51.62a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.62a15.92,15.92,0,0,1,29.88,0L146,110l51.62,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z',
  sparkleLight:
    'M196.89,130.94,144.4,111.6,125.06,59.11a13.92,13.92,0,0,0-26.12,0L79.6,111.6,27.11,130.94a13.92,13.92,0,0,0,0,26.12L79.6,176.4l19.34,52.49a13.92,13.92,0,0,0,26.12,0L144.4,176.4l52.49-19.34a13.92,13.92,0,0,0,0-26.12Zm-4.15,14.86-55.08,20.3a6,6,0,0,0-3.56,3.56l-20.3,55.08a1.92,1.92,0,0,1-3.6,0L89.9,169.66a6,6,0,0,0-3.56-3.56L31.26,145.8a1.92,1.92,0,0,1,0-3.6l55.08-20.3a6,6,0,0,0,3.56-3.56l20.3-55.08a1.92,1.92,0,0,1,3.6,0l20.3,55.08a6,6,0,0,0,3.56,3.56l55.08,20.3a1.92,1.92,0,0,1,0,3.6ZM146,40a6,6,0,0,1,6-6h18V16a6,6,0,0,1,12,0V34h18a6,6,0,0,1,0,12H182V64a6,6,0,0,1-12,0V46H152A6,6,0,0,1,146,40ZM246,88a6,6,0,0,1-6,6H230v10a6,6,0,0,1-12,0V94H208a6,6,0,0,1,0-12h10V72a6,6,0,0,1,12,0V82h10A6,6,0,0,1,246,88Z',
  leafLight:
    'M221.45,40.19a6,6,0,0,0-5.64-5.64C140.43,30.11,80.14,52.71,54.53,95c-17.44,28.79-16.76,62.8,1.79,96.2L35.76,211.76a6,6,0,1,0,8.48,8.48L64.8,199.68c17.27,9.59,34.7,14.41,51.49,14.41A85.38,85.38,0,0,0,161,201.47C203.29,175.86,225.88,115.57,221.45,40.19Zm-66.66,151c-24.08,14.58-52.64,14.37-81.13-.39l90.59-90.59a6,6,0,0,0-8.48-8.48L65.18,182.34c-14.76-28.49-15-57-.39-81.13,22.68-37.43,76.63-57.8,145-54.95C212.59,114.58,192.22,168.54,154.79,191.21Z',
  plantLight:
    'M245.63,48A6,6,0,0,0,240,42.37c-51-3-91.88,12.42-109.35,41.26-11.63,19.21-11.38,42.68.53,65a69.42,69.42,0,0,0-15.48,30.59L95.9,159.41c8.15-16.1,8.1-32.95-.32-46.85C82.77,91.41,53,80.07,15.9,82.27a6,6,0,0,0-5.63,5.64C8.09,125,19.41,154.77,40.56,167.58A43.75,43.75,0,0,0,63.44,174a53.17,53.17,0,0,0,24-6L114,194.48V224a6,6,0,0,0,12,0V194.51A57.55,57.55,0,0,1,139.76,157c11.21,5.93,22.72,8.91,33.82,8.91a58.9,58.9,0,0,0,30.79-8.57C233.21,139.89,248.63,99,245.63,48ZM46.78,157.31C30.47,147.44,21.39,124,22,94c30-.65,53.41,8.44,63.28,24.75,5.68,9.37,6.16,20.38,1.54,31.59L60.24,123.75a6,6,0,0,0-8.49,8.49l26.62,26.61C67.16,163.47,56.15,163,46.78,157.31Zm151.38-10.22c-14.74,8.92-32.14,9.18-49.67.9l55.76-55.75a6,6,0,0,0-8.49-8.49L140,139.51c-8.28-17.53-8-34.93.9-49.66,14.52-24,49.06-37.18,93-35.75C235.33,98,222.14,132.56,198.16,147.09Z',
  lotusThin:
    'M242.37,123.65a11.54,11.54,0,0,0-7.08-5.46A71.5,71.5,0,0,0,209,116.52c5.48-21.46,2.38-38.36-.75-48a12.16,12.16,0,0,0-14.16-8.19,82.85,82.85,0,0,0-31,14.17,91.06,91.06,0,0,0-27.9-36,11.91,11.91,0,0,0-14.44,0,91.06,91.06,0,0,0-27.9,36,82.92,82.92,0,0,0-31-14.17,12.16,12.16,0,0,0-14.16,8.19c-3.13,9.68-6.23,26.58-.75,48a71.5,71.5,0,0,0-26.26,1.67,11.54,11.54,0,0,0-7.08,5.46,12,12,0,0,0-1.2,9.22c3.24,12,13.2,34.81,43.52,52.92S113.45,204,128,204s41.61,0,72.07-18.21,40.28-40.93,43.52-52.92A12,12,0,0,0,242.37,123.65ZM195.8,68.11A4.2,4.2,0,0,1,200.67,71c4,12.5,8,38.35-10.77,71-10.45,18.19-25.11,32.2-38.11,41.44C162,170,172,149.24,172,119.19a113.35,113.35,0,0,0-5.88-37A75.28,75.28,0,0,1,195.8,68.11ZM55.33,71a4.19,4.19,0,0,1,4.87-2.84A75.28,75.28,0,0,1,89.88,82.19a113.35,113.35,0,0,0-5.88,37c0,30.05,10,50.82,20.21,64.23-13-9.24-27.66-23.25-38.11-41.44C47.32,109.3,51.29,83.45,55.33,71Zm4.72,108c-27.9-16.67-37-37.32-39.9-48.15a4,4,0,0,1,.41-3.13,3.59,3.59,0,0,1,2.21-1.73,64.62,64.62,0,0,1,26.73-1,123.48,123.48,0,0,0,9.66,21c13.28,23.1,32.66,39.67,48.27,49.11A116.34,116.34,0,0,1,60.05,178.93Zm68,16.34a75.75,75.75,0,0,1-17.08-16.4C98.37,162.58,92,142.5,92,119.19c0-44.25,23.49-66.75,33.59-74.36a4,4,0,0,1,4.82,0C140.51,52.44,164,74.94,164,119.19c0,23.31-6.37,43.39-18.92,59.68A75.75,75.75,0,0,1,128,195.27Zm107.85-64.49c-2.92,10.83-12,31.48-39.9,48.15a116.34,116.34,0,0,1-47.38,16.15c15.61-9.44,35-26,48.27-49.11a123.48,123.48,0,0,0,9.66-21,64.45,64.45,0,0,1,26.73,1,3.59,3.59,0,0,1,2.21,1.73A4,4,0,0,1,235.85,130.78Z',
  bookOpenLight:
    'M232,50H160a38,38,0,0,0-32,17.55A38,38,0,0,0,96,50H24a6,6,0,0,0-6,6V200a6,6,0,0,0,6,6H96a26,26,0,0,1,26,26,6,6,0,0,0,12,0,26,26,0,0,1,26-26h72a6,6,0,0,0,6-6V56A6,6,0,0,0,232,50ZM96,194H30V62H96a26,26,0,0,1,26,26V204.31A37.86,37.86,0,0,0,96,194Zm130,0H160a37.87,37.87,0,0,0-26,10.32V88a26,26,0,0,1,26-26h66ZM160,90h40a6,6,0,0,1,0,12H160a6,6,0,0,1,0-12Zm46,38a6,6,0,0,1-6,6H160a6,6,0,0,1,0-12h40A6,6,0,0,1,206,128Zm0,32a6,6,0,0,1-6,6H160a6,6,0,0,1,0-12h40A6,6,0,0,1,206,160Z',
  moonStarsLight:
    'M238,96a6,6,0,0,1-6,6H214v18a6,6,0,0,1-12,0V102H184a6,6,0,0,1,0-12h18V72a6,6,0,0,1,12,0V90h18A6,6,0,0,1,238,96ZM144,54h10V64a6,6,0,0,0,12,0V54h10a6,6,0,0,0,0-12H166V32a6,6,0,0,0-12,0V42H144a6,6,0,0,0,0,12Zm71.25,100.28a6,6,0,0,1,1.07,6A94,94,0,1,1,95.76,39.68a6,6,0,0,1,7.94,6.79A90.11,90.11,0,0,0,192,154a90.9,90.9,0,0,0,17.53-1.7A6,6,0,0,1,215.25,154.28Zm-14.37,11.34q-4.42.38-8.88.38A102.12,102.12,0,0,1,90,64q0-4.45.38-8.88a82,82,0,1,0,110.5,110.5Z',
  featherLight:
    'M238,80A62,62,0,0,0,132.18,36.14L62.1,105.41a13.94,13.94,0,0,0-4.1,9.9v74.21L27.76,219.76a6,6,0,1,0,8.48,8.48L66.48,198h74.21a13.94,13.94,0,0,0,9.9-4.1l0,0,68.83-69.63h0l.39-.4A61.6,61.6,0,0,0,238,80ZM140.64,44.64a50,50,0,0,1,72,69.36H150.48l37.76-37.76a6,6,0,0,0-8.48-8.48l-48,48h0L118,129.52V67ZM70,115.31a2,2,0,0,1,.56-1.39l35.44-35v62.63l-36,36Zm72.09,70.11a2,2,0,0,1-1.4.58H78.48l37.76-37.75h0L138.48,126h62.35Z',
};

const PhosphorIcon: React.FC<{
  path: string;
  color: string;
  sizeEm?: number;
  opacity?: number;
  className?: string;
}> = ({ path, color, sizeEm = 1, opacity = 1, className = '' }) => (
  <svg
    viewBox="0 0 256 256"
    fill={color}
    aria-hidden="true"
    className={`inline-block shrink-0 ${className}`}
    style={{
      width: `${sizeEm}em`,
      height: `${sizeEm}em`,
      opacity,
    }}
  >
    <path d={path} />
  </svg>
);

export const CustomBulletMarker: React.FC<{
  bulletStyle: BulletStyle;
  color: string;
}> = ({ bulletStyle, color }) => {
  switch (bulletStyle) {
    case 'star':
      return <PhosphorIcon path={PHOSPHOR_PATHS.sparkleFill} color={color} sizeEm={0.84} />;
    case 'leaf':
      return <PhosphorIcon path={PHOSPHOR_PATHS.leafLight} color={color} sizeEm={0.86} opacity={0.9} />;
    case 'sparkle':
      return <PhosphorIcon path={PHOSPHOR_PATHS.sparkleLight} color={color} sizeEm={0.84} />;
    case 'ice':
      return <PhosphorIcon path={PHOSPHOR_PATHS.sparkleFill} color={color} sizeEm={0.76} opacity={0.88} />;
    case 'diamond':
      return (
        <span
          aria-hidden="true"
          className="inline-block shrink-0 rotate-45"
          style={{
            width: '0.35em',
            height: '0.35em',
            backgroundColor: color,
            opacity: 0.82,
          }}
        />
      );
    case 'dash':
    default:
      return (
        <span
          aria-hidden="true"
          className="inline-block shrink-0 rounded-full"
          style={{
            width: '0.46em',
            height: '2px',
            backgroundColor: color,
          }}
        />
      );
  }
};

/**
 * Markdown `---` Horizontal Rule Motif — uses em-proportional `dividerGapEm`
 * so spacing harmonizes across all 12 fontSize × density combinations!
 */
export const ThemeDivider: React.FC<{
  theme: ThemeConfig;
  enableMotifs: boolean;
  dividerGapEm: number;
}> = ({ theme, enableMotifs, dividerGapEm }) => {
  const spacingStyle: React.CSSProperties = {
    marginTop: `${dividerGapEm}em`,
    marginBottom: `${dividerGapEm}em`,
  };

  if (!enableMotifs || theme.id === 'minimal') {
    return (
      <hr
        data-orca-divider=""
        className="border-0 h-px w-full"
        style={{
          ...spacingStyle,
          backgroundColor: theme.inkColor,
          opacity: 0.14,
        }}
      />
    );
  }

  if (theme.id === 'orca') {
    return (
      <div
        data-orca-divider=""
        className="flex justify-center select-none"
        style={spacingStyle}
        aria-hidden="true"
      >
        <img
          src={ORCA_STARS_DATA_URI}
          alt=""
          style={{ width: '8.6em', height: 'auto', opacity: 0.88 }}
        />
      </div>
    );
  }

  if (theme.id === 'print') {
    return (
      <div
        data-orca-divider=""
        className="flex items-center justify-center gap-3 select-none"
        style={spacingStyle}
        aria-hidden="true"
      >
        <span className="h-px flex-1" style={{ backgroundColor: theme.inkColor, opacity: 0.18 }} />
        <PhosphorIcon
          path={PHOSPHOR_PATHS.featherLight}
          color={theme.secondaryAccent}
          sizeEm={1.04}
          opacity={0.82}
        />
        <span className="h-px flex-1" style={{ backgroundColor: theme.inkColor, opacity: 0.18 }} />
      </div>
    );
  }

  if (theme.id === 'botanical') {
    return (
      <div
        data-orca-divider=""
        className="flex items-center justify-center gap-3 select-none"
        style={spacingStyle}
        aria-hidden="true"
      >
        <span className="h-px max-w-[4.5em] flex-1" style={{ backgroundColor: theme.mutedColor, opacity: 0.26 }} />
        <PhosphorIcon path={PHOSPHOR_PATHS.plantLight} color={theme.accentColor} sizeEm={1.15} opacity={0.86} />
        <span className="h-px max-w-[4.5em] flex-1" style={{ backgroundColor: theme.mutedColor, opacity: 0.26 }} />
      </div>
    );
  }

  if (theme.id === 'indigo') {
    return (
      <div
        data-orca-divider=""
        className="flex items-center justify-center gap-3 select-none"
        style={spacingStyle}
        aria-hidden="true"
      >
        <span className="h-px flex-1" style={{ backgroundColor: theme.inkColor, opacity: 0.18 }} />
        <PhosphorIcon path={PHOSPHOR_PATHS.sparkleFill} color={theme.secondaryAccent} sizeEm={0.98} />
        <span className="h-px flex-1" style={{ backgroundColor: theme.inkColor, opacity: 0.18 }} />
      </div>
    );
  }

  return (
    <div
      data-orca-divider=""
      className="flex items-center justify-center gap-3 select-none"
      style={spacingStyle}
      aria-hidden="true"
    >
      <span className="h-px flex-1" style={{ backgroundColor: theme.accentColor, opacity: 0.18 }} />
      <PhosphorIcon path={PHOSPHOR_PATHS.moonStarsLight} color={theme.accentColor} sizeEm={1.08} opacity={0.85} />
      <span className="h-px flex-1" style={{ backgroundColor: theme.accentColor, opacity: 0.18 }} />
    </div>
  );
};

export const IndigoBookStamp: React.FC<{ primary: string; secondary: string }> = ({
  primary,
  secondary,
}) => (
  <div className="relative shrink-0 select-none pt-0.5" aria-hidden="true">
    <PhosphorIcon path={PHOSPHOR_PATHS.bookOpenLight} color={primary} sizeEm={2.05} opacity={0.88} />
    <span className="absolute -top-1 -right-1.5">
      <PhosphorIcon path={PHOSPHOR_PATHS.sparkleFill} color={secondary} sizeEm={0.82} />
    </span>
  </div>
);

export const BotanicalHeaderEmblem: React.FC<{ color: string; sizePx: number }> = ({ color, sizePx }) => (
  <svg
    viewBox="0 0 256 256"
    fill={color}
    aria-hidden="true"
    style={{
      width: `${sizePx}px`,
      height: `${sizePx}px`,
      margin: '0 auto 10px',
      opacity: 0.88,
    }}
  >
    <path d={PHOSPHOR_PATHS.plantLight} />
  </svg>
);

export const ThemeSheetBackdrop: React.FC<{
  theme: ThemeConfig;
  enableMotifs: boolean;
}> = ({ theme, enableMotifs }) => {
  if (!enableMotifs) return null;

  if (theme.id === 'orca') {
    return (
      <img
        src={ORCA_WHALE_DATA_URI}
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-3 top-[24%] w-[26%] max-w-[150px] opacity-[0.075]"
      />
    );
  }

  if (theme.id === 'botanical') {
    return (
      <svg
        viewBox="0 0 256 256"
        fill="#FFFFFF"
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-4 top-[14%] w-[36%] max-w-[190px] opacity-[0.58]"
      >
        <path d={PHOSPHOR_PATHS.lotusThin} />
      </svg>
    );
  }

  if (theme.id === 'night-cold') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 h-[320px]"
        style={{
          background:
            'radial-gradient(ellipse at 78% 10%, rgba(126, 178, 232, 0.10) 0%, rgba(72, 116, 168, 0.035) 48%, transparent 75%)',
        }}
      />
    );
  }

  return null;
};

export interface SteppedTrailItem {
  title: string;
  subtitle?: string;
  subItems?: string[];
}

/**
 * Triggered by `>> 1. 标题 | 副标` (Double Blockquote + Ordered List, supporting nested sub-lists):
 * Scales both outer margin (`blockGapEm`) and connector height (`trailConnectorEm`)
 * proportionally with font size and layout density!
 */
export const SteppedTrailBlock: React.FC<{
  items: SteppedTrailItem[];
  theme: ThemeConfig;
  blockGapEm: number;
  trailConnectorEm: number;
  usePrintDisplayFont?: boolean;
}> = ({ items, theme, blockGapEm, trailConnectorEm, usePrintDisplayFont = false }) => {
  if (items.length === 0) return null;

  const offsets = items.length === 2 ? [0, 30] : [0, 22, 42];
  const badgeBg = theme.isDark ? theme.accentColor : theme.headingColor;
  const badgeFg = theme.paperBg;
  const trailStroke = theme.isDark ? theme.accentColor : theme.headingColor;

  return (
    <div
      className="relative flex flex-col text-left select-none not-prose"
      style={{
        marginTop: `${blockGapEm * 0.45}em`,
        marginBottom: `${blockGapEm}em`,
      }}
    >
      {items.map((item, idx) => {
        const cycleIdx = idx % offsets.length;
        const leftPct = offsets[cycleIdx];
        const nextLeftPct = idx < items.length - 1 ? offsets[(idx + 1) % offsets.length] : null;
        const movingRight = nextLeftPct !== null && nextLeftPct > leftPct;

        // When wrapping from item 3 (42%) back to item 4 (0%), span symmetrically between 3 & 4
        const returnLeftPct = nextLeftPct !== null ? nextLeftPct + 11 : 11;
        const returnWidthPct =
          nextLeftPct !== null ? Math.max(24, leftPct - nextLeftPct - 12) : 30;

        return (
          <div key={idx} className="relative">
            <div
              className="flex items-start gap-[0.52em]"
              style={{
                marginLeft: `${leftPct}%`,
                maxWidth: `${100 - leftPct}%`,
              }}
            >
              <span
                className="inline-flex items-center justify-center rounded-full font-bold shrink-0 tabular-nums"
                style={{
                  width: '1.38em',
                  height: '1.38em',
                  fontSize: '0.75em',
                  marginTop: '0.14em',
                  backgroundColor: badgeBg,
                  color: badgeFg,
                  fontFamily: 'var(--font-ui)',
                }}
              >
                {idx + 1}
              </span>
              <div className="min-w-0">
                <div
                  className={usePrintDisplayFont ? 'font-print-display' : ''}
                  style={{
                    fontSize: '1em',
                    fontWeight: 600,
                    lineHeight: 1.34,
                    color: theme.headingColor,
                  }}
                >
                  {item.title}
                </div>
                {item.subtitle && (
                  <div
                    style={{
                      fontSize: '0.78em',
                      lineHeight: 1.44,
                      marginTop: '0.14em',
                      color: theme.mutedColor,
                    }}
                  >
                    {item.subtitle}
                  </div>
                )}
                {item.subItems && item.subItems.length > 0 && (
                  <ul
                    className="flex flex-col list-none p-0 m-0"
                    style={{
                      marginTop: '0.28em',
                      gap: '0.22em',
                      fontSize: '0.82em',
                      lineHeight: 1.48,
                      color: theme.inkColor,
                    }}
                  >
                    {item.subItems.map((sub, subIdx) => (
                      <li key={subIdx} className="flex items-start gap-[0.42em]">
                        <span
                          aria-hidden="true"
                          className="shrink-0 rounded-full"
                          style={{
                            width: '0.28em',
                            height: '0.28em',
                            marginTop: '0.58em',
                            backgroundColor: theme.secondaryAccent || theme.mutedColor,
                            opacity: 0.78,
                          }}
                        />
                        <span className="min-w-0 opacity-90">{sub}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {nextLeftPct !== null && (
              <div
                aria-hidden="true"
                style={{
                  marginLeft: movingRight ? `${leftPct + 3}%` : `${returnLeftPct}%`,
                  width: movingRight ? '21%' : `${returnWidthPct}%`,
                  height: `${trailConnectorEm * (movingRight ? 1 : 1.12)}em`,
                  marginTop: '0.12em',
                  marginBottom: '0.12em',
                }}
              >
                {movingRight ? (
                  <svg
                    viewBox="0 0 100 38"
                    preserveAspectRatio="none"
                    fill="none"
                    className="w-full h-full overflow-visible"
                  >
                    <path
                      d="M 4 2 C 4 26, 36 35, 94 35"
                      stroke={trailStroke}
                      strokeOpacity="0.46"
                      strokeWidth="1.5"
                      strokeDasharray="4.5 4"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 100 38"
                    preserveAspectRatio="none"
                    fill="none"
                    className="w-full h-full overflow-visible"
                  >
                    <path
                      d="M 96 2 C 94 24, 48 30, 4 36"
                      stroke={trailStroke}
                      strokeOpacity="0.46"
                      strokeWidth="1.5"
                      strokeDasharray="4.5 4"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export { ORCA_STARS_DATA_URI };
