import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChartMetricKey, ColorSchemeMode, HistoryPoint } from '../data/ratings-mock.js';
import { INVESTMENT_GRADE_THRESHOLD } from '../data/ratings-mock.js';

// 4x4 Bayer ordered dither matrix inherited from HeroVisual.tsx for crisp 1-bit area fill.
// 继承主页 HeroVisual 的 4x4 拜耳有序抖动表，使走势图下方填充保持纯 1-bit 点阵密度渐变而非模糊渐层。
const BAYER_4X4 = [
  [1, 9, 3, 11],
  [13, 5, 15, 7],
  [4, 12, 2, 10],
  [16, 8, 14, 6],
] as const;

export const LED_COLORS = {
  teal: '#14b8a6',
  indigo: '#6366f1',
  rose: '#f43f8e',
  off: 'rgba(255, 255, 255, 0.065)',
  axis: 'rgba(255, 255, 255, 0.22)',
} as const;

export function getTrendColors(mode: ColorSchemeMode) {
  if (mode === 'cn') {
    return {
      up: LED_COLORS.rose,
      down: LED_COLORS.teal,
      neutral: LED_COLORS.indigo,
    };
  }
  return {
    up: LED_COLORS.teal,
    down: LED_COLORS.rose,
    neutral: LED_COLORS.indigo,
  };
}

function getMetricBounds(
  points: readonly HistoryPoint[],
  metric: ChartMetricKey,
): { min: number; max: number; refValue: number; refLabel: string } {
  const values = points.map((p) => p[metric]);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);

  if (metric === 'score') {
    const spread = Math.max(2, rawMax - rawMin);
    const pad = spread < 8 ? Math.max(1.8, spread * 0.45) : Math.max(4, spread * 0.22);
    const includeRef = Math.abs((rawMin + rawMax) / 2 - INVESTMENT_GRADE_THRESHOLD) <= 18;
    const minTarget = includeRef ? Math.min(rawMin, INVESTMENT_GRADE_THRESHOLD) : rawMin;
    const maxTarget = includeRef ? Math.max(rawMax, INVESTMENT_GRADE_THRESHOLD) : rawMax;
    const min = Math.max(20, Math.floor(minTarget - pad));
    const max = Math.min(100, Math.ceil(maxTarget + pad));
    return { min, max: Math.max(max, min + 6), refValue: INVESTMENT_GRADE_THRESHOLD, refLabel: '65 BBB- 投资级线' };
  }
  if (metric === 'netBullBear') {
    const min = Math.floor((Math.min(rawMin, -15) - 8) / 10) * 10;
    const max = Math.ceil((Math.max(rawMax, 15) + 8) / 10) * 10;
    return { min, max: Math.max(max, min + 20), refValue: 0, refLabel: '0% 多空均衡轴' };
  }
  const min = Math.max(0.4, Number((Math.min(rawMin, 1.0) - 0.18).toFixed(2)));
  const max = Number((Math.max(rawMax, 1.15) + 0.18).toFixed(2));
  return { min, max: Math.max(max, min + 0.4), refValue: 1.0, refLabel: '1.00x 无风险锚' };
}

export function formatMetricValue(value: number, metric: ChartMetricKey): string {
  if (metric === 'score') return `${value.toFixed(1)} 分`;
  if (metric === 'netBullBear') return `${value > 0 ? '+' : ''}${Math.round(value)}%`;
  return `${value.toFixed(2)}x`;
}

interface DotMatrixMarketChartProps {
  points: readonly HistoryPoint[];
  metric: ChartMetricKey;
  colorScheme: ColorSchemeMode;
  isBenchmark?: boolean;
  activeIndex: number | null;
  onActiveIndexChange: (index: number | null) => void;
  ariaLabel: string;
}

export function DotMatrixMarketChart({
  points,
  metric,
  colorScheme,
  isBenchmark = false,
  activeIndex,
  onActiveIndexChange,
  ariaLabel,
}: DotMatrixMarketChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 680, height: 276 });

  const bounds = useMemo(() => getMetricBounds(points, metric), [points, metric]);
  const trendColors = getTrendColors(colorScheme);

  const firstVal = points[0]?.[metric] ?? 0;
  const lastVal = points[points.length - 1]?.[metric] ?? 0;
  const lineColor = isBenchmark
    ? trendColors.neutral
    : lastVal > firstVal
      ? trendColors.up
      : lastVal < firstVal
        ? trendColors.down
        : trendColors.neutral;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setSize({
          width: Math.round(rect.width),
          height: rect.width < 520 ? 228 : 276,
        });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || points.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const pitch = size.width < 520 ? 9 : 10;
    const dotRadius = size.width < 520 ? 2.15 : 2.55;
    const padX = 10;
    const padTop = 14;
    const padBottom = 14;
    const usableW = Math.max(40, size.width - padX * 2);
    const usableH = Math.max(40, size.height - padTop - padBottom);
    const cols = Math.max(16, Math.floor(usableW / pitch));
    const rows = Math.max(12, Math.floor(usableH / pitch));
    const offsetX = padX + (usableW - (cols - 1) * pitch) / 2;
    const offsetY = padTop + (usableH - (rows - 1) * pitch) / 2;

    const valueToRow = (val: number) => {
      const ratio = (val - bounds.min) / Math.max(0.0001, bounds.max - bounds.min);
      return (1 - Math.max(0, Math.min(1, ratio))) * (rows - 1);
    };

    const showRef = bounds.refValue >= bounds.min && bounds.refValue <= bounds.max;
    const refRow = showRef ? Math.round(valueToRow(bounds.refValue)) : -999;

    // Precompute interpolated curve row for every dot column so the LED curve stays continuous.
    // 为每一列点阵预计算插值曲线行号，确保离散圆点连续成形。
    const colCurveRows = new Float32Array(cols);
    for (let c = 0; c < cols; c += 1) {
      const t = cols <= 1 ? 0 : (c / (cols - 1)) * (points.length - 1);
      const i0 = Math.floor(t);
      const i1 = Math.min(points.length - 1, i0 + 1);
      const frac = t - i0;
      const val = points[i0][metric] + (points[i1][metric] - points[i0][metric]) * frac;
      colCurveRows[c] = valueToRow(val);
    }

    const activeCol = activeIndex !== null && points.length > 1
      ? Math.round((activeIndex / (points.length - 1)) * (cols - 1))
      : null;

    // Map event points onto their exact column & row for focal beacons.
    const eventCoords = new Map<number, number>();
    points.forEach((p, idx) => {
      if (!p.event || points.length <= 1) return;
      const c = Math.round((idx / (points.length - 1)) * (cols - 1));
      eventCoords.set(c, Math.round(colCurveRows[c]));
    });

    const TAU = Math.PI * 2;
    for (let r = 0; r < rows; r += 1) {
      const cy = offsetY + r * pitch;
      for (let c = 0; c < cols; c += 1) {
        const cx = offsetX + c * pitch;
        const curveR = colCurveRows[c];
        const distToCurve = Math.abs(r - curveR);
        const isActiveCol = activeCol === c;
        const isEventDot = eventCoords.get(c) === r;
        const isRefLine = r === refRow && c % 2 === 0;

        let fill: string = LED_COLORS.off;
        let radius = dotRadius * 0.72;

        if (isEventDot) {
          fill = LED_COLORS.indigo;
          radius = dotRadius * 1.32;
        } else if (distToCurve <= 0.62) {
          fill = lineColor;
          radius = isActiveCol ? dotRadius * 1.45 : dotRadius * 1.05;
        } else if (isActiveCol && r % 2 === 0) {
          fill = LED_COLORS.indigo;
          radius = dotRadius * 0.85;
        } else if (isRefLine) {
          fill = 'rgba(99, 102, 241, 0.52)';
          radius = dotRadius * 0.82;
        } else if (r > curveR && r <= rows - 1) {
          // 1-bit Bayer ordered dithered fill beneath the curve (zero blurry alpha wash).
          const depth = (r - curveR) / Math.max(1, rows - curveR);
          const density = Math.max(0, 0.54 * Math.pow(1 - depth, 1.45));
          const threshold = BAYER_4X4[r % 4][c % 4] / 17;
          if (density > threshold) {
            fill = lineColor;
            radius = dotRadius * 0.82;
          }
        }

        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, TAU);
        ctx.fill();
      }
    }
  }, [points, metric, size, bounds, lineColor, activeIndex]);

  const handlePointer = (clientX: number) => {
    const el = containerRef.current;
    if (!el || points.length <= 1) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const idx = Math.round(ratio * (points.length - 1));
    onActiveIndexChange(idx);
  };

  const showRefTag = bounds.refValue >= bounds.min && bounds.refValue <= bounds.max;
  const refRatioPct = ((bounds.max - bounds.refValue) / Math.max(0.0001, bounds.max - bounds.min)) * 100;
  const clampedRefPct = Math.max(10, Math.min(90, refRatioPct));
  const activePoint = activeIndex !== null ? points[activeIndex] : null;
  const activeEvents = points.filter((p) => p.event);

  return (
    <div className="dm-chart-wrap">
      <div
        ref={containerRef}
        className="dm-chart-stage"
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerMove={(e) => handlePointer(e.clientX)}
        onPointerDown={(e) => handlePointer(e.clientX)}
        onPointerLeave={() => onActiveIndexChange(null)}
        onKeyDown={(e) => {
          if (points.length === 0) return;
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onActiveIndexChange(activeIndex === null ? points.length - 1 : Math.max(0, activeIndex - 1));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onActiveIndexChange(activeIndex === null ? 0 : Math.min(points.length - 1, activeIndex + 1));
          } else if (e.key === 'Escape') {
            onActiveIndexChange(null);
          }
        }}
      >
        <canvas ref={canvasRef} className="dm-chart-canvas" style={{ width: '100%', height: `${size.height}px` }} />

        <div className="dm-chart-y-top" aria-hidden="true">{formatMetricValue(bounds.max, metric)}</div>
        <div className="dm-chart-y-bottom" aria-hidden="true">{formatMetricValue(bounds.min, metric)}</div>
        {showRefTag && (
          <div className="dm-chart-ref-tag" style={{ top: `${clampedRefPct}%` }} aria-hidden="true">
            {bounds.refLabel}
          </div>
        )}

        {activePoint && (
          <div className="dm-chart-scrub-pill" role="status" aria-live="polite">
            <span className="dm-chart-scrub-date">{activePoint.date}</span>
            <strong className="dm-chart-scrub-val">{formatMetricValue(activePoint[metric], metric)}</strong>
            {activePoint.event && <span className="dm-chart-scrub-event">{activePoint.event}</span>}
          </div>
        )}
      </div>

      <div className="dm-chart-axis-row" aria-hidden="true">
        <span>{points[0]?.date}</span>
        <span>{points[Math.floor(points.length / 2)]?.date}</span>
        <span>{points[points.length - 1]?.date}</span>
      </div>

      {activeEvents.length > 0 && (
        <div className="dm-chart-events">
          {activeEvents.map((ev) => (
            <button
              key={ev.date}
              type="button"
              className={`dm-event-chip${activePoint?.date === ev.date ? ' is-active' : ''}`}
              onClick={() => {
                const idx = points.findIndex((p) => p.date === ev.date);
                onActiveIndexChange(idx >= 0 ? idx : null);
              }}
            >
              <span className="dm-event-dot" aria-hidden="true" />
              <span>{ev.event}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Compact 1-bit LED Dot-Matrix Sparkline rendered as crisp SSR-safe SVG dots.
 * 紧凑 1-bit 点阵迷你走势图（SSR 安全 SVG），用于右侧行情列表与顶部大盘条。
 */
export function DotMatrixSparkline({
  values,
  color,
  width = 86,
  height = 30,
}: {
  values: readonly number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const cols = 16;
  const rows = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.001, max - min);

  const dots: Array<{ key: string; cx: number; cy: number; lit: boolean; soft: boolean }> = [];
  const stepX = width / cols;
  const stepY = height / rows;

  for (let c = 0; c < cols; c += 1) {
    const t = cols <= 1 ? 0 : (c / (cols - 1)) * (values.length - 1);
    const i0 = Math.floor(t);
    const i1 = Math.min(values.length - 1, i0 + 1);
    const frac = t - i0;
    const val = values[i0] + (values[i1] - values[i0]) * frac;
    const targetRow = Math.round((1 - (val - min) / span) * (rows - 1));

    for (let r = 0; r < rows; r += 1) {
      const lit = r === targetRow;
      const soft = r > targetRow && (r + c) % 2 === 0;
      dots.push({
        key: `${c}-${r}`,
        cx: stepX * (c + 0.5),
        cy: stepY * (r + 0.5),
        lit,
        soft,
      });
    }
  }

  return (
    <svg
      className="dm-sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {dots.map((dot) => (
        <circle
          key={dot.key}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.lit ? 1.85 : dot.soft ? 1.2 : 0.9}
          fill={dot.lit ? color : dot.soft ? color : 'rgba(255,255,255,0.08)'}
          fillOpacity={dot.soft ? 0.34 : 1}
        />
      ))}
    </svg>
  );
}

/**
 * Discrete LED dot-segment progress meter for 0..100 rating dimensions & stress tests.
 * 离散点阵进度条，用于四大信用维度拆解与涨价抗压测试。
 */
export function DotSegmentBar({
  value,
  max = 100,
  color,
  segments = 20,
}: {
  value: number;
  max?: number;
  color: string;
  segments?: number;
}) {
  const litCount = Math.round((Math.max(0, Math.min(max, value)) / max) * segments);
  return (
    <span className="dm-segment-bar" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className="dm-segment-dot"
          style={{ backgroundColor: i < litCount ? color : 'rgba(255, 255, 255, 0.10)' }}
        />
      ))}
    </span>
  );
}
