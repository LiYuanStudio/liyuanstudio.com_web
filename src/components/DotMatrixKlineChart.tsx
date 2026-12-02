import { useEffect, useMemo, useRef, useState } from 'react';
import {
  INVESTMENT_GRADE_THRESHOLD,
  computeMovingAverage,
  type ColorSchemeMode,
  type OhlcvBar,
} from '../data/ratings-mock.js';

export const KLINE_PALETTE = {
  red: '#ff4d6d',
  teal: '#14b8a6',
  ma5: '#60a5fa',
  ma10: '#f59e0b',
  ma20: '#c084fc',
  indigo: '#6366f1',
  gridDot: 'rgba(255, 255, 255, 0.055)',
  divider: 'rgba(255, 255, 255, 0.10)',
} as const;

export function getCandleColors(mode: ColorSchemeMode) {
  if (mode === 'global') {
    return { up: KLINE_PALETTE.teal, down: KLINE_PALETTE.red };
  }
  return { up: KLINE_PALETTE.red, down: KLINE_PALETTE.teal };
}

interface DotMatrixKlineChartProps {
  candles: readonly OhlcvBar[];
  colorScheme: ColorSchemeMode;
  ariaLabel: string;
}

/**
 * Full-width 1-bit LED Dot-Matrix Candlestick (K-Line) + MA5/10/20 + VOL histogram chart.
 * Translates classic stock K-line + volume panels into LiYuan's orthogonal circular LED matrix.
 * 点阵化 K 线主图：在纯黑正交圆点矩阵上以离散灯珠绘制蜡烛实体、上下影线、均线及底部成交量柱。
 */
export function DotMatrixKlineChart({
  candles,
  colorScheme,
  ariaLabel,
}: DotMatrixKlineChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState<number>(960);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const colors = getCandleColors(colorScheme);
  const ma5 = useMemo(() => computeMovingAverage(candles, 5), [candles]);
  const ma10 = useMemo(() => computeMovingAverage(candles, 10), [candles]);
  const ma20 = useMemo(() => computeMovingAverage(candles, 20), [candles]);

  const activeIdx = hoverIdx !== null && hoverIdx < candles.length ? hoverIdx : candles.length - 1;
  const activeBar = candles[activeIdx];
  const activeMa5 = ma5[activeIdx];
  const activeMa10 = ma10[activeIdx];
  const activeMa20 = ma20[activeIdx];

  const isCompact = width < 560;
  const klineHeight = isCompact ? 268 : 372;
  const volGap = 24;
  const volHeight = isCompact ? 76 : 104;
  const totalHeight = klineHeight + volGap + volHeight;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || candles.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(totalHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, totalHeight);

    const padLeft = 10;
    const padRight = isCompact ? 10 : 14;
    const padTop = 18;
    const padBottomK = 14;
    const plotW = Math.max(80, width - padLeft - padRight);
    const plotH = klineHeight - padTop - padBottomK;
    const volTop = klineHeight + volGap;
    const volPlotH = volHeight - 10;

    // Price bounds with clean headroom for peak/trough pins.
    let minVal = Infinity;
    let maxVal = -Infinity;
    let maxIdx = 0;
    let minIdx = 0;
    let maxVol = 1;

    candles.forEach((bar, i) => {
      if (bar.high > maxVal) {
        maxVal = bar.high;
        maxIdx = i;
      }
      if (bar.low < minVal) {
        minVal = bar.low;
        minIdx = i;
      }
      if (bar.volume > maxVol) maxVol = bar.volume;
    });

    const span = Math.max(2.5, maxVal - minVal);
    const yMax = Math.min(102, maxVal + span * 0.14);
    const yMin = Math.max(10, minVal - span * 0.14);
    const ySpan = Math.max(1, yMax - yMin);

    const pitchY = isCompact ? 5.5 : 6;
    const slotW = plotW / Math.max(1, candles.length);
    const xFor = (idx: number) => padLeft + (idx + 0.5) * slotW;
    const yFor = (val: number) => padTop + ((yMax - val) / ySpan) * plotH;
    const snapY = (y: number) => padTop + Math.round((y - padTop) / pitchY) * pitchY;

    const TAU = Math.PI * 2;
    const drawDot = (x: number, y: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    };

    // 1. Background orthogonal LED dot matrix lattice (K-line area + VOL area).
    const bgPitchX = isCompact ? 11 : 12;
    const bgPitchY = isCompact ? 11 : 12;
    ctx.fillStyle = KLINE_PALETTE.gridDot;
    for (let y = padTop; y <= klineHeight - 6; y += bgPitchY) {
      for (let x = padLeft + 4; x <= width - padRight; x += bgPitchX) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, TAU);
        ctx.fill();
      }
    }
    for (let y = volTop + 6; y <= totalHeight - 4; y += bgPitchY) {
      for (let x = padLeft + 4; x <= width - padRight; x += bgPitchX) {
        ctx.beginPath();
        ctx.arc(x, y, 1.05, 0, TAU);
        ctx.fill();
      }
    }

    // Divider line between K-line panel and VOL panel.
    ctx.strokeStyle = KLINE_PALETTE.divider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, klineHeight + 2);
    ctx.lineTo(width, klineHeight + 2);
    ctx.stroke();

    // 2. Horizontal dotted reference line at latest close (matching reference chart) + 65 BBB- line.
    const latestClose = candles[candles.length - 1].close;
    const latestY = snapY(yFor(latestClose));
    for (let x = padLeft; x <= width - padRight; x += 8) {
      drawDot(x, latestY, 1.0, 'rgba(20, 184, 166, 0.42)');
    }
    if (INVESTMENT_GRADE_THRESHOLD >= yMin + 1 && INVESTMENT_GRADE_THRESHOLD <= yMax - 1) {
      const ref65Y = snapY(yFor(INVESTMENT_GRADE_THRESHOLD));
      for (let x = padLeft; x <= width - padRight; x += 10) {
        drawDot(x, ref65Y, 1.05, 'rgba(99, 102, 241, 0.48)');
      }
    }

    // 3. Dot-Matrix Candlesticks (1-dot wick + 2-dot wide LED body on quantized vertical pitch).
    const twinOffset = slotW >= 10 ? 2.1 : slotW >= 7 ? 1.55 : 0;
    const bodyDotR = slotW >= 10 ? 2.05 : slotW >= 7 ? 1.75 : 1.55;
    const wickDotR = slotW >= 10 ? 1.25 : 1.05;

    candles.forEach((bar, i) => {
      const cx = xFor(i);
      const isUp = bar.close >= bar.open;
      const color = isUp ? colors.up : colors.down;

      const yHigh = snapY(yFor(bar.high));
      const yLow = snapY(yFor(bar.low));
      const yOpen = snapY(yFor(bar.open));
      const yClose = snapY(yFor(bar.close));
      const bodyTop = Math.min(yOpen, yClose);
      const bodyBottom = Math.max(yOpen, yClose);

      // Upper & lower dot wicks.
      for (let y = yHigh; y <= yLow + 0.5; y += pitchY) {
        if (y < bodyTop || y > bodyBottom) {
          drawDot(cx, y, wickDotR, color);
        }
      }

      // Candle dot body (at least 1 dot row even for doji).
      const rowsEnd = Math.max(bodyTop, bodyBottom);
      for (let y = bodyTop; y <= rowsEnd + 0.5; y += pitchY) {
        if (twinOffset > 0) {
          drawDot(cx - twinOffset, y, bodyDotR, color);
          drawDot(cx + twinOffset, y, bodyDotR, color);
        } else {
          drawDot(cx, y, bodyDotR, color);
        }
      }
    });

    // 4. Dot-Matrix Moving Averages (MA5, MA10, MA20) rendered as crisp bead chains.
    const drawMaDots = (series: readonly (number | null)[], color: string) => {
      const stepSub = slotW > 11 ? 2 : 1;
      for (let i = 1; i < series.length; i += 1) {
        const prev = series[i - 1];
        const curr = series[i];
        if (prev === null || curr === null) continue;
        const x0 = xFor(i - 1);
        const y0 = yFor(prev);
        const x1 = xFor(i);
        const y1 = yFor(curr);
        for (let s = 0; s < stepSub; s += 1) {
          const t = s / stepSub;
          drawDot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1.35, color);
        }
      }
      // Final MA dot.
      const last = series[series.length - 1];
      if (last !== null) {
        drawDot(xFor(series.length - 1), yFor(last), 1.5, color);
      }
    };

    drawMaDots(ma20, KLINE_PALETTE.ma20);
    drawMaDots(ma10, KLINE_PALETTE.ma10);
    drawMaDots(ma5, KLINE_PALETTE.ma5);

    // 5. Peak High & Trough Low callout markers (directly echoing 2,980.00 / 268.40 in reference).
    const drawCallout = (idx: number, val: number, isHigh: boolean) => {
      const cx = xFor(idx);
      const cy = snapY(yFor(val));
      const goLeft = idx > candles.length * 0.65;
      const dx = goLeft ? -24 : 24;
      const label = val.toFixed(1);

      ctx.strokeStyle = 'rgba(245, 245, 247, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx, cy);
      ctx.stroke();

      drawDot(cx, cy, 2.3, '#ffffff');
      ctx.fillStyle = '#f5f5f7';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
      ctx.textAlign = goLeft ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx + dx + (goLeft ? -4 : 4), cy + (isHigh ? -1 : 1));
    };

    drawCallout(maxIdx, maxVal, true);
    drawCallout(minIdx, minVal, false);

    // 6. Bottom VOL Dot-Matrix Histogram Bars.
    const volPitchY = 5.5;
    const volBaseY = totalHeight - 6;
    const volDotR = slotW >= 10 ? 1.85 : 1.45;
    candles.forEach((bar, i) => {
      const cx = xFor(i);
      const isUp = bar.close >= bar.open;
      const color = isUp ? colors.up : colors.down;
      const barH = Math.max(volPitchY, (bar.volume / maxVol) * (volPlotH - 12));
      const dots = Math.max(1, Math.round(barH / volPitchY));
      for (let d = 0; d < dots; d += 1) {
        const y = volBaseY - d * volPitchY;
        if (y < volTop + 12) break;
        if (twinOffset > 0) {
          drawDot(cx - twinOffset * 0.85, y, volDotR * 0.9, color);
          drawDot(cx + twinOffset * 0.85, y, volDotR * 0.9, color);
        } else {
          drawDot(cx, y, volDotR, color);
        }
      }
    });

    // 7. Interactive Hover Crosshair (dotted vertical + horizontal LED beads).
    if (hoverIdx !== null && candles[hoverIdx]) {
      const hx = xFor(hoverIdx);
      const hy = snapY(yFor(candles[hoverIdx].close));
      for (let y = padTop; y <= totalHeight - 6; y += 7) {
        drawDot(hx, y, 1.15, 'rgba(255, 255, 255, 0.45)');
      }
      for (let x = padLeft; x <= width - padRight; x += 7) {
        drawDot(x, hy, 1.1, 'rgba(255, 255, 255, 0.32)');
      }
      drawDot(hx, hy, 3.2, '#ffffff');
    }
  }, [candles, width, totalHeight, klineHeight, volGap, volHeight, isCompact, colors, ma5, ma10, ma20, hoverIdx]);

  const handleScrub = (clientX: number) => {
    const el = wrapRef.current;
    if (!el || candles.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const idx = Math.min(candles.length - 1, Math.floor(ratio * candles.length));
    setHoverIdx(idx);
  };

  // Pick 5 evenly spaced calendar dates matching the reference chart axis rhythm.
  const axisDates = useMemo(() => {
    if (candles.length <= 5) return candles.map((c) => c.date);
    const idxs = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(r * (candles.length - 1)));
    return idxs.map((i) => candles[i].date);
  }, [candles]);

  return (
    <div className="kline-shell">
      {/* Top MA Legend + OHLC Hover Readout (matching reference top row) */}
      <div className="kline-legend-bar">
        <div className="kline-ma-group tabular">
          <span className="kline-ma-tag">MA</span>
          <span style={{ color: KLINE_PALETTE.ma5 }}>
            MA5: {activeMa5 !== null ? activeMa5.toFixed(2) : '--'}
          </span>
          <span style={{ color: KLINE_PALETTE.ma10 }}>
            MA10: {activeMa10 !== null ? activeMa10.toFixed(2) : '--'}
          </span>
          <span style={{ color: KLINE_PALETTE.ma20 }}>
            MA20: {activeMa20 !== null ? activeMa20.toFixed(2) : '--'}
          </span>
        </div>

        {activeBar && (
          <div className="kline-ohlc-readout tabular">
            <span>{activeBar.date}</span>
            <span>开 {activeBar.open.toFixed(1)}</span>
            <span>高 {activeBar.high.toFixed(1)}</span>
            <span>低 {activeBar.low.toFixed(1)}</span>
            <strong className={activeBar.close >= activeBar.open ? 'is-up' : 'is-down'}>
              收 {activeBar.close.toFixed(1)}
            </strong>
            {activeBar.event && <span className="kline-event-note">{activeBar.event}</span>}
          </div>
        )}
      </div>

      <div
        ref={wrapRef}
        className="kline-canvas-wrap"
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerMove={(e) => handleScrub(e.clientX)}
        onPointerDown={(e) => handleScrub(e.clientX)}
        onPointerLeave={() => setHoverIdx(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setHoverIdx((prev) => (prev === null ? candles.length - 1 : Math.max(0, prev - 1)));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setHoverIdx((prev) => (prev === null ? 0 : Math.min(candles.length - 1, prev + 1)));
          } else if (e.key === 'Escape') {
            setHoverIdx(null);
          }
        }}
      >
        <canvas
          ref={canvasRef}
          className="kline-canvas"
          style={{ width: '100%', height: `${totalHeight}px` }}
        />

        {/* VOL header positioned cleanly on the volume sub-panel just like the reference image */}
        <div
          className="kline-vol-label tabular"
          style={{ top: `${klineHeight + 8}px` }}
          aria-hidden="true"
        >
          <span>VOL</span>
          <strong>样本量: {activeBar ? activeBar.volume.toLocaleString() : '--'}</strong>
        </div>
      </div>

      <div className="kline-date-axis tabular" aria-hidden="true">
        {axisDates.map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Compact SSR-safe Dot-Matrix Mini K-Line for subscription sub-board cards.
 * 紧凑点阵迷你 K 线（SSR 安全 SVG），用于订阅分盘一览卡片。
 */
export function DotMatrixMiniKline({
  candles,
  colorScheme,
  width = 160,
  height = 48,
}: {
  candles: readonly OhlcvBar[];
  colorScheme: ColorSchemeMode;
  width?: number;
  height?: number;
}) {
  const sample = candles.slice(-20);
  const colors = getCandleColors(colorScheme);
  const minVal = Math.min(...sample.map((b) => b.low));
  const maxVal = Math.max(...sample.map((b) => b.high));
  const span = Math.max(1, maxVal - minVal);
  const rows = 9;
  const stepX = width / Math.max(1, sample.length);
  const stepY = height / rows;

  const toRow = (val: number) => Math.round((1 - (val - minVal) / span) * (rows - 1));

  return (
    <svg
      className="mini-kline-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {sample.map((bar, c) => {
        const cx = stepX * (c + 0.5);
        const isUp = bar.close >= bar.open;
        const fill = isUp ? colors.up : colors.down;
        const rHigh = toRow(bar.high);
        const rLow = toRow(bar.low);
        const rTop = Math.min(toRow(bar.open), toRow(bar.close));
        const rBot = Math.max(toRow(bar.open), toRow(bar.close));

        return Array.from({ length: rows }, (_, r) => {
          const inBody = r >= rTop && r <= rBot;
          const inWick = r >= rHigh && r <= rLow;
          if (!inBody && !inWick) {
            return (
              <circle
                key={`${c}-${r}`}
                cx={cx}
                cy={stepY * (r + 0.5)}
                r={0.85}
                fill="rgba(255,255,255,0.06)"
              />
            );
          }
          return (
            <circle
              key={`${c}-${r}`}
              cx={cx}
              cy={stepY * (r + 0.5)}
              r={inBody ? 1.85 : 1.05}
              fill={fill}
            />
          );
        });
      })}
    </svg>
  );
}
