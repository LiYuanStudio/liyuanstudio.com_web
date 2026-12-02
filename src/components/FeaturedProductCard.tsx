import type { CSSProperties } from 'react';
import './FeaturedProductCard.css';

export interface ProductCardMaterial {
  id: string;
  label: string;
  src: string;
  hue: number;
  saturation: number;
  lightness: number;
}

/**
 * Fixed static material generated locally by scripts/art-generator/index.ts (v3)
 * with manifest.appearance HSL tokens for seamless same-hue left-side blending.
 * 由本地 scripts/art-generator 生成的固定静态材质及其色相参数，用于左侧同色渐变无缝融合。
 */
export const PAPYRUS_CARD_MATERIAL: Readonly<ProductCardMaterial> = {
  id: '01-brushed-jade',
  label: '灰绿拉丝金属',
  src: '/images/papyrus-card/01-brushed-jade.webp',
  hue: 162,
  saturation: 15,
  lightness: 53,
};

export const RATINGS_CARD_MATERIAL: Readonly<ProductCardMaterial> = {
  id: '02-etched-cobalt',
  label: '雾蓝蚀纹金属',
  src: '/images/ratings-card/02-etched-cobalt.webp',
  hue: 210,
  saturation: 17,
  lightness: 63,
};

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  const h = ((hue % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, saturation)) / 100;
  const l = Math.max(0, Math.min(100, lightness)) / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

function rgbCss(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Derives continuous same-hue shadow-to-surface tokens so the left 0.618 info card
 * transitions from the material's own deep pigment rather than neutral black.
 * 按材质自身色相推导连续明度色阶，确保左侧 0.618 暗部与右侧纹理无纯黑割裂。
 */
export function buildCardSurfaceStyle(material: ProductCardMaterial): CSSProperties {
  const { hue, saturation, lightness } = material;
  const sLeft = Math.max(10, Math.min(34, saturation + 4));
  const sMid = Math.max(10, Math.min(34, saturation + 2));

  const leftRgb = hslToRgb(hue, sLeft, Math.max(11, lightness * 0.34));
  const midRgb = hslToRgb(hue, sMid, Math.max(16, lightness * 0.48));
  const seamRgb = hslToRgb(hue, saturation, Math.max(24, lightness * 0.72));
  const baseRgb = hslToRgb(hue, saturation, lightness);
  const rimRgb = hslToRgb(hue, Math.min(36, saturation + 8), 78);

  return {
    '--ly-card-left': rgbCss(leftRgb),
    '--ly-card-mid': rgbCss(midRgb),
    '--ly-card-seam': rgbCss(seamRgb),
    '--ly-card-base': rgbCss(baseRgb),
    '--ly-card-glow-strong': rgbCss(baseRgb, 0.28),
    '--ly-card-glow-soft': rgbCss(baseRgb, 0.08),
    '--ly-card-rim': rgbCss(rimRgb, 0.28),
    '--ly-card-rim-soft': rgbCss(rimRgb, 0.12),
  } as CSSProperties;
}

const PRESET_SURFACE_STYLES = new Map<string, CSSProperties>([
  [PAPYRUS_CARD_MATERIAL.id, buildCardSurfaceStyle(PAPYRUS_CARD_MATERIAL)],
  [RATINGS_CARD_MATERIAL.id, buildCardSurfaceStyle(RATINGS_CARD_MATERIAL)],
]);

export interface FeaturedProductCardProps {
  title?: string;
  tagline?: string;
  href?: string;
  actionLabel?: string;
  material?: ProductCardMaterial;
  className?: string;
  style?: CSSProperties;
}

export function FeaturedProductCard({
  title = 'Papyrus Desktop',
  tagline = '由简入深',
  href = '/products/papyrusdesktop/',
  actionLabel = '查看详情 →',
  material = PAPYRUS_CARD_MATERIAL,
  className,
  style: styleProp,
}: FeaturedProductCardProps) {
  const baseStyle = PRESET_SURFACE_STYLES.get(material.id) ?? buildCardSurfaceStyle(material);
  const style = styleProp ? { ...baseStyle, ...styleProp } : baseStyle;

  return (
    <article
      className={`product-card product-card-featured${className ? ` ${className}` : ''}`}
      data-material-preset={material.id}
      style={style}
    >
      <div className="product-card-material" aria-hidden="true">
        <img
          src={material.src}
          alt=""
          width="1200"
          height="780"
          decoding="async"
          loading="eager"
        />
      </div>

      <div className="product-card-content">
        <div className="product-card-text">
          <h2>{title}</h2>
          <p>{tagline}</p>
        </div>

        <div className="product-card-footer">
          <a className="product-card-button" href={href}>
            {actionLabel}
          </a>
        </div>
      </div>
    </article>
  );
}
