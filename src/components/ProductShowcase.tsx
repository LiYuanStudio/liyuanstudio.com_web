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
  firstBrightness: number;
  secondOpacity: number;
  secondTranslateYPct: number;
  secondScale: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Physical deck slide-over curve: Card 2 stays permanently on z-index 2 (never flips z-index)
 * and glides up 108% -> 0% over Card 1 while Card 1 visibly scales back and dims underneath.
 * 物理层叠推入曲线：Papyrus 恒定位于上层（杜绝中点 z-index 翻转闪现），从下方大行程上滑覆盖退隐的大盘。
 */
export function computeShowcaseTransition(progress: number): ShowcaseTransitionState {
  const raw = clamp01((progress - 0.12) / 0.72);
  const blend = easeInOutCubic(raw);
  const secondOpacity = blend <= 0.002 ? 0 : clamp01(blend / 0.16);
  const firstOpacity = blend >= 0.998 ? 0 : 1 - blend * 0.86;

  return {
    blend,
    activeIndex: blend < 0.5 ? 0 : 1,
    firstOpacity: Number(firstOpacity.toFixed(4)),
    firstTranslateY: Number((-48 * blend).toFixed(2)),
    firstScale: Number((1 - 0.12 * blend).toFixed(4)),
    firstBrightness: Number((1 - 0.55 * blend).toFixed(3)),
    secondOpacity: Number(secondOpacity.toFixed(4)),
    secondTranslateYPct: Number((108 * (1 - blend)).toFixed(2)),
    secondScale: Number((0.96 + 0.04 * blend).toFixed(4)),
  };
}

export function ProductShowcase() {
  const trackRef = useRef<HTMLDivElement>(null);
  const firstSlotRef = useRef<HTMLDivElement>(null);
  const secondSlotRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const activeIndexRef = useRef<0 | 1>(0);
  const [activeIndex, setActiveIndex] = useState<0 | 1>(0);

  // Apply continuous scroll transforms directly to DOM nodes to avoid per-pixel React re-render jitter.
  // 连续滚动变换直接写入 DOM 节点，避免逐像素 React 重渲染引发的闪现与掉帧。
  const applyProgress = useCallback((progress: number) => {
    const state = computeShowcaseTransition(progress);

    const first = firstSlotRef.current;
    if (first) {
      first.style.opacity = String(state.firstOpacity);
      first.style.transform = `translate3d(0, ${state.firstTranslateY}px, 0) scale(${state.firstScale})`;
      first.style.filter = state.firstBrightness < 0.995 ? `brightness(${state.firstBrightness})` : 'none';
    }

    const second = secondSlotRef.current;
    if (second) {
      second.style.opacity = String(state.secondOpacity);
      second.style.transform = `translate3d(0, ${state.secondTranslateYPct}%, 0) scale(${state.secondScale})`;
    }

    const fill = progressBarRef.current;
    if (fill) {
      fill.style.transform = `scaleX(${state.blend})`;
    }

    if (activeIndexRef.current !== state.activeIndex) {
      activeIndexRef.current = state.activeIndex;
      setActiveIndex(state.activeIndex);
    }
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const rect = track.getBoundingClientRect();
      const scrollSpan = rect.height - window.innerHeight;
      if (scrollSpan <= 1) {
        applyProgress(0);
        return;
      }
      applyProgress(clamp01(-rect.top / scrollSpan));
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
  }, [applyProgress]);

  const jumpToIndex = useCallback((index: 0 | 1) => {
    const targetProgress = index === 0 ? 0.04 : 0.94;
    const track = trackRef.current;
    const rect = track?.getBoundingClientRect();
    const scrollSpan = rect ? rect.height - window.innerHeight : 0;

    if (track && rect && scrollSpan > 1 && typeof window.scrollTo === 'function') {
      const targetTop = window.scrollY + rect.top + scrollSpan * targetProgress;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      // Let native scroll drive applyProgress continuously; never pre-snap state before scroll moves.
      // 由浏览器平滑滚动驱动过渡，避免提前硬切状态造成下一帧闪回。
      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
      return;
    }

    applyProgress(targetProgress);
  }, [applyProgress]);

  const [ratingsItem, papyrusItem] = SHOWCASE_PRODUCTS;

  return (
    <div ref={trackRef} className="product-showcase" data-active-index={activeIndex}>
      <div className="product-showcase-sticky">
        <div className="product-showcase-stage">
          <div
            ref={firstSlotRef}
            className={`product-showcase-slot product-showcase-slot-base${activeIndex === 0 ? ' is-active' : ' is-inactive'}`}
            onFocusCapture={() => {
              if (activeIndexRef.current !== 0) jumpToIndex(0);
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
            ref={secondSlotRef}
            className={`product-showcase-slot product-showcase-slot-overlay${activeIndex === 1 ? ' is-active' : ' is-inactive'}`}
            onFocusCapture={() => {
              if (activeIndexRef.current !== 1) jumpToIndex(1);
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
          <button
            type="button"
            className={`product-showcase-step${activeIndex === 0 ? ' is-active' : ''}`}
            aria-pressed={activeIndex === 0}
            onClick={() => jumpToIndex(0)}
          >
            <span className="product-showcase-dot" aria-hidden="true" />
            <span>{ratingsItem.shortLabel}</span>
          </button>

          <span className="product-showcase-track" aria-hidden="true">
            <span ref={progressBarRef} className="product-showcase-track-fill" />
          </span>

          <button
            type="button"
            className={`product-showcase-step${activeIndex === 1 ? ' is-active' : ''}`}
            aria-pressed={activeIndex === 1}
            onClick={() => jumpToIndex(1)}
          >
            <span className="product-showcase-dot" aria-hidden="true" />
            <span>{papyrusItem.shortLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
