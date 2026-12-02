import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FeaturedProductCard,
  PAPYRUS_CARD_MATERIAL,
  RATINGS_CARD_MATERIAL,
  type ProductCardMaterial,
} from './FeaturedProductCard.js';
import './ProductShowcase.css';

export interface ShowcaseProductItem {
  id: string;
  shortLabel: string;
  title: string;
  tagline: string;
  href: string;
  actionLabel: string;
  material: ProductCardMaterial;
}

export const SHOWCASE_PRODUCTS: readonly ShowcaseProductItem[] = [
  {
    id: 'ai-ratings',
    shortLabel: '信用大盘',
    title: 'AI 订阅信用大盘',
    tagline: '信用评级与普查行情',
    href: '/ratings/',
    actionLabel: '查看详情 →',
    material: RATINGS_CARD_MATERIAL,
  },
  {
    id: 'papyrus-desktop',
    shortLabel: 'Papyrus Desktop',
    title: 'Papyrus Desktop',
    tagline: '由简入深',
    href: '/products/papyrusdesktop/',
    actionLabel: '查看详情 →',
    material: PAPYRUS_CARD_MATERIAL,
  },
];

export interface ShowcaseTransitionState {
  blend: number;
  activeIndex: 0 | 1;
  firstOpacity: number;
  firstTranslateY: number;
  firstScale: number;
  secondOpacity: number;
  secondTranslateY: number;
  secondScale: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Maps section scroll progress in [0, 1] into a smooth sticky handoff:
 * [0, 0.22] holds Ratings, [0.22, 0.72] cross-reveals Papyrus Desktop, [0.72, 1] holds Papyrus.
 * 将区块滚动进度映射为平滑交替参数：前段定格大盘、中段随滚上收并浮现 Papyrus、后段定格 Papyrus。
 */
export function computeShowcaseTransition(progress: number): ShowcaseTransitionState {
  const raw = clamp01((progress - 0.22) / 0.5);
  const blend = easeInOutCubic(raw);
  return {
    blend,
    activeIndex: blend < 0.5 ? 0 : 1,
    firstOpacity: Number((1 - blend).toFixed(4)),
    firstTranslateY: Number((-36 * blend).toFixed(2)),
    firstScale: Number((1 - 0.055 * blend).toFixed(4)),
    secondOpacity: Number(blend.toFixed(4)),
    secondTranslateY: Number((64 * (1 - blend)).toFixed(2)),
    secondScale: Number((0.945 + 0.055 * blend).toFixed(4)),
  };
}

export function ProductShowcase() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const rect = track.getBoundingClientRect();
      const scrollSpan = rect.height - window.innerHeight;
      if (scrollSpan <= 1) {
        setProgress(0);
        return;
      }
      const next = clamp01(-rect.top / scrollSpan);
      setProgress((prev) => (Math.abs(prev - next) < 0.0015 ? prev : next));
    };

    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  const jumpToIndex = useCallback((index: 0 | 1) => {
    const targetProgress = index === 0 ? 0.05 : 0.92;
    setProgress(targetProgress);

    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const scrollSpan = rect.height - window.innerHeight;
    if (scrollSpan <= 1) return;

    const targetTop = window.scrollY + rect.top + scrollSpan * targetProgress;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo?.({
      top: Math.max(0, targetTop),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }, []);

  const state = computeShowcaseTransition(progress);
  const [ratingsItem, papyrusItem] = SHOWCASE_PRODUCTS;

  return (
    <div ref={trackRef} className="product-showcase" data-active-index={state.activeIndex}>
      <div className="product-showcase-sticky">
        <div className="product-showcase-stage">
          <div
            className={`product-showcase-slot${state.activeIndex === 0 ? ' is-active' : ' is-inactive'}`}
            style={{
              opacity: state.firstOpacity,
              transform: `translate3d(0, ${state.firstTranslateY}px, 0) scale(${state.firstScale})`,
              zIndex: state.activeIndex === 0 ? 2 : 1,
            }}
            onFocusCapture={() => {
              if (state.activeIndex !== 0) jumpToIndex(0);
            }}
          >
            <FeaturedProductCard
              title={ratingsItem.title}
              tagline={ratingsItem.tagline}
              href={ratingsItem.href}
              actionLabel={ratingsItem.actionLabel}
              material={ratingsItem.material}
            />
          </div>

          <div
            className={`product-showcase-slot${state.activeIndex === 1 ? ' is-active' : ' is-inactive'}`}
            style={{
              opacity: state.secondOpacity,
              transform: `translate3d(0, ${state.secondTranslateY}px, 0) scale(${state.secondScale})`,
              zIndex: state.activeIndex === 1 ? 2 : 1,
            }}
            onFocusCapture={() => {
              if (state.activeIndex !== 1) jumpToIndex(1);
            }}
          >
            <FeaturedProductCard
              title={papyrusItem.title}
              tagline={papyrusItem.tagline}
              href={papyrusItem.href}
              actionLabel={papyrusItem.actionLabel}
              material={papyrusItem.material}
            />
          </div>
        </div>

        <div className="product-showcase-rail" role="group" aria-label="切换展示产品">
          {SHOWCASE_PRODUCTS.map((item, idx) => {
            const index = idx as 0 | 1;
            const isActive = state.activeIndex === index;
            return (
              <button
                key={item.id}
                type="button"
                className={`product-showcase-step${isActive ? ' is-active' : ''}`}
                aria-pressed={isActive}
                onClick={() => jumpToIndex(index)}
              >
                <span className="product-showcase-dot" aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
