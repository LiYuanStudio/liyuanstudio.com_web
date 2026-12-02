import { useEffect, useRef } from 'react';
import './HeroVisual.css';

export type Pattern = 'horizon' | 'spectrum' | 'tunnel' | 'circuit' | 'oscillator' | 'orrery';
export const PATTERNS: Pattern[] = ['horizon', 'spectrum', 'tunnel', 'circuit', 'oscillator', 'orrery'];

/**
 * Discrete 1-bit LED channels: 0 is completely off; 1..3 form a restrained
 * two-primary + one-accent Tech-Synthwave palette (all strictly full brightness).
 * 离散灯珠色道：0 为全灭；1/2 为双主色（品牌青、科技靛紫），3 为克制点缀副色（霓虹玫红），全程全亮无灰阶。
 */
export type DotChannel = 0 | 1 | 2 | 3;

export const SYNTH_PALETTE: Readonly<Record<Exclude<DotChannel, 0>, string>> = {
  1: '#14b8a6', // Primary 1: LiYuan electric teal
  2: '#6366f1', // Primary 2: Tech-Synthwave indigo
  3: '#f43f8e', // Accent (restrained): Synth rose for focal beams, peaks & pulses
};

const GRID_SIZE = 67;
const GRID_STEP = 15;
const GRID_OFFSET = 7.5;
const CENTER = 500;
const DISC_RADIUS = 492;
const DOT_RADIUS = 4.35;
const CYCLE_SECONDS = 6.5;
const TRANSITION_SECONDS = 1.1;
const INTRO_SECONDS = 0.85;
const RIPPLE_LIFETIME = 1.05;
const MAX_RIPPLES = 4;
const BPM = 120;
const BEATS_PER_SECOND = BPM / 60;
const TAU = Math.PI * 2;

// Visual focal center inside the top-right cropped hero viewport (x in [-1, 0.2], y in [-0.2, 1]).
// 主页右上角可见视区的视觉中心点，确保核心构图与透视消失点落在首屏黄金区域。
const FOCUS_X = -0.34;
const FOCUS_Y = 0.34;

// 4x4 Bayer ordered dither thresholds in (0, 1) for noise-free 1-bit transitions.
// 4x4 拜耳有序抖动阈值表，用于纯 0/1 零灰阶的清脆切图波纹。
const BAYER_4X4 = [
  [1, 9, 3, 11],
  [13, 5, 15, 7],
  [4, 12, 2, 10],
  [16, 8, 14, 6],
] as const;

export interface BinaryRipple {
  nx: number;
  ny: number;
  bornAt: number;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const fract = (value: number) => value - Math.floor(value);

function bayerThreshold(row: number, column: number): number {
  const r = ((row % 4) + 4) % 4;
  const c = ((column % 4) + 4) % 4;
  return BAYER_4X4[r][c] / 17;
}

function wrapAngle(delta: number): number {
  return ((delta + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

function toGridIndex(normalized: number): number {
  return Math.round((normalized * DISC_RADIUS + CENTER - GRID_OFFSET) / GRID_STEP);
}

function hash2d(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// Keep the 15-unit orthogonal grid clipped to the circular aperture.
const DOTS = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
  const row = Math.floor(index / GRID_SIZE);
  const column = index % GRID_SIZE;
  const x = column * GRID_STEP + GRID_OFFSET;
  const y = row * GRID_STEP + GRID_OFFSET;
  const nx = (x - CENTER) / DISC_RADIUS;
  const ny = (y - CENTER) / DISC_RADIUS;
  const radius = Math.hypot(nx, ny);
  const angle = Math.atan2(ny, nx);
  const focusDist = Math.hypot(nx - FOCUS_X, ny - FOCUS_Y);
  const sweep = clamp((0.36 - nx + ny) / 1.85);
  return {
    row,
    column,
    x,
    y,
    nx,
    ny,
    radius,
    angle,
    focusDist,
    sweep,
    dither: bayerThreshold(row, column),
  };
}).filter((dot) => dot.radius <= 1);

/**
 * Evaluates a dot's discrete Tech-Synthwave LED channel:
 * 0 = off, 1 = primary teal, 2 = primary indigo, 3 = restrained rose accent.
 * 计算单点的科技合成器离散色道：0 全灭，1/2 双主色，3 仅作关键扫描线与峰值点缀。
 */
export function sampleDot(
  pattern: Pattern,
  radius: number,
  angle: number,
  time: number,
  x: number,
  y: number,
): DotChannel {
  const row = toGridIndex(y);
  const column = toGridIndex(x);
  const beatTotal = time * BEATS_PER_SECOND;
  const beatPhase = fract(beatTotal);
  const kickHit = beatPhase < 0.18;

  if (pattern === 'horizon') {
    // Orbital telemetry horizon: sliced Synthwave sphere above a racing 3D coordinate grid.
    // 轨道遥测地平线：上方为水平切片扫描球体，下方为高速推进的 3D 透视坐标网格。
    const horizonY = 0.43;

    if (radius >= 0.968) {
      const tick = Math.floor(((angle - time * 0.42 + Math.PI) / TAU) * 48);
      if (tick % 2 !== 0) return 0;
      return y < horizonY ? 2 : 1;
    }

    // Single crisp accent horizon laser beam anchoring the sky and perspective plane.
    if (Math.abs(y - horizonY) < 0.02) {
      return 3;
    }

    if (y < horizonY) {
      // Sliced telemetry orb centered above the horizon inside the visible quadrant.
      const orbX = -0.34;
      const orbY = 0.25;
      const orbR = 0.36 + (kickHit ? 0.012 : 0);
      const odx = x - orbX;
      const ody = y - orbY;
      const oDist = Math.hypot(odx, ody);

      if (oDist <= orbR) {
        // Progressive Outrun horizontal scanline cuts scrolling smoothly downward.
        const depthInOrb = (ody + orbR) / (orbR * 2);
        if (depthInOrb > 0.36) {
          const slicePhase = fract(depthInOrb * 12.0 - time * 0.92);
          const gapWidth = 0.14 + (depthInOrb - 0.36) * 0.68;
          if (slicePhase < gapWidth) return 0;
        }
        // Subtle restrained rose highlight only on the thin upper crown rim or active scan slice.
        if (oDist > orbR - 0.032 && depthInOrb < 0.55) return 3;
        return depthInOrb < 0.52 ? 1 : 2;
      }

      // Sparse precision star-field coordinates twinkling in deep space.
      const cellX = Math.floor(column / 5);
      const cellY = Math.floor(row / 5);
      const seed = hash2d(cellX, cellY);
      if (seed > 0.72 && oDist > orbR + 0.065) {
        const sc = cellX * 5 + 2;
        const sr = cellY * 5 + 2;
        const twinkle = Math.sin(time * (2.4 + seed * 2.6) + seed * TAU);
        if (column === sc && row === sr && twinkle > -0.2) {
          return seed > 0.88 ? 2 : 1;
        }
        if (twinkle > 0.72 && Math.abs(column - sc) + Math.abs(row - sr) === 1) {
          return 1;
        }
      }
      return 0;
    }

    // Lower half: high-speed 3D perspective coordinate grid racing toward the viewer.
    const depth = Math.max(0.035, y - horizonY);
    const zCoord = 0.24 / depth - time * 3.5;
    const xCoord = ((x - FOCUS_X) / depth) * 0.46;
    const onHorizLine = Math.abs(fract(zCoord) - 0.5) < 0.11;
    const onPerspRail = Math.abs(fract(xCoord * 0.72) - 0.5) < 0.105;

    if (onHorizLine && onPerspRail) {
      // Accent intersections strictly on every 4th depth pulse for restrained telemetry rhythm.
      return Math.floor(zCoord) % 4 === 0 ? 3 : 1;
    }
    if (onHorizLine) return Math.floor(zCoord) % 3 === 0 ? 2 : 1;
    if (onPerspRail) return 2;
    return 0;
  }

  if (pattern === 'spectrum') {
    // Hardware FFT signal spectrum analyzer with floating peak-hold markers
    // and an upper telemetry carrier oscilloscope line.
    // 硬件信号频谱分析仪：双主色分段柱体 + 克制悬浮玫红峰值点 + 顶部载波示波线。
    if (radius >= 0.968) {
      return Math.floor(((angle + time * 0.65 + Math.PI) / TAU) * 48) % 2 === 0 ? 2 : 0;
    }

    // Upper carrier waveform floating cleanly above the FFT columns.
    const oscCenterY = -0.02;
    const saw = fract(x * 3.5 - time * 2.6) * 2 - 1;
    const oscY = oscCenterY + 0.07 * saw * (0.72 + 0.28 * Math.sin(time * 4.4));
    if (Math.abs(y - oscY) < 0.022) {
      return kickHit ? 3 : 1;
    }

    // 2-dot wide vertical LED columns separated by 1-dot pitch-black channels.
    const barSlot = ((column % 3) + 3) % 3;
    if (barSlot === 2) return 0;

    const band = Math.floor(column / 3);
    const baseRow = 62;
    const maxHeight = 33;
    const barRowFromBase = baseRow - row;
    if (barRowFromBase < 0 || barRowFromBase > maxHeight + 4) return 0;

    // 120-BPM signal harmonics: deep bass envelope + sweeping mid-band carrier + crisp upper harmonics.
    const distFromCenterBand = Math.abs(band - 11);
    const bassWeight = Math.max(0, 1 - distFromCenterBand / 10);
    const kickEnv = Math.pow(1 - beatPhase, 2.2) * bassWeight;
    const sweepWave = 0.5 + 0.5 * Math.sin(band * 0.7 - time * 5.8);
    const harmonic = 0.5 + 0.5 * Math.cos(band * 1.6 + time * 8.6);
    const level = clamp(0.24 + kickEnv * 0.58 + sweepWave * 0.34 + harmonic * 0.14);
    const barHeight = Math.round(level * maxHeight);

    // Floating single-row peak-hold indicator in restrained rose accent.
    const peakLevel = clamp(level + 0.12 + 0.08 * Math.sin(band * 1.1 - time * 2.2));
    const peakRow = Math.min(maxHeight + 2, Math.max(barHeight + 2, Math.round(peakLevel * maxHeight)));
    if (barRowFromBase === peakRow) return 3;

    if (barRowFromBase <= barHeight) {
      // Crisp 1-dot horizontal segment gap every 3 rows.
      if (barRowFromBase % 3 === 2) return 0;
      const ratio = barRowFromBase / maxHeight;
      return ratio > 0.46 ? 2 : 1; // Teal lower spectrum -> Indigo upper spectrum
    }
    return 0;
  }

  if (pattern === 'tunnel') {
    // Optical vector depth tunnel: octagonal wireframe frames rushing smoothly outward
    // from a subtly swaying vanishing point, echoing retro vector graphics & photonics.
    // 光学矢量曲速隧道：八边形透视线框对数加速冲刺 + 8 道径向光轴。
    if (radius >= 0.968) {
      return Math.floor(((angle - time * 0.95 + Math.PI) / TAU) * 48) % 2 === 0 ? 1 : 0;
    }

    const vx = FOCUS_X + 0.07 * Math.sin(time * 1.35);
    const vy = FOCUS_Y + 0.06 * Math.cos(time * 1.1);
    const dx = x - vx;
    const dy = y - vy;

    const roll = 0.24 * Math.sin(time * 0.85);
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const rx = dx * cosR - dy * sinR;
    const ry = dx * sinR + dy * cosR;

    const octDist = Math.max(Math.max(Math.abs(rx), Math.abs(ry)), (Math.abs(rx) + Math.abs(ry)) * 0.7071);
    if (octDist < 0.055) return 0;

    // Logarithmic perspective frames accelerating exponentially toward the aperture edge.
    const zDepth = Math.log(octDist) * 2.55 - time * 3.9;
    const ringIndex = Math.floor(zDepth);
    const onRing = fract(zDepth) < 0.18;

    const theta = Math.atan2(ry, rx);
    const sector = Math.abs(wrapAngle(theta * 4) / 4);
    const onSpoke = octDist > 0.085 && (sector < 0.034 || Math.abs(sector - Math.PI / 4) < 0.034);

    if (onRing) {
      const slot = ((ringIndex % 4) + 4) % 4;
      if (slot === 0) return 3; // Restrained rose pulse every 4th depth frame
      return slot % 2 === 1 ? 1 : 2; // Alternating teal and indigo frames
    }

    if (onSpoke) {
      const dash = fract(octDist * 7.2 - time * 4.2);
      if (dash < 0.5) return 2;
    }
    return 0;
  }

  if (pattern === 'circuit') {
    // High-speed mainframe data bus: bidirectional teal packets, indigo vertical interconnects
    // & firing diamond logic nodes, sliced by a single rose diagonal clock-sync laser.
    // 高速总线矩阵：双向青色比特包、靛紫跨接与菱形触发节点 + 单束玫红对角时钟激光。
    if (radius >= 0.968) {
      return Math.floor(((angle + time * 0.9 + Math.PI) / TAU) * 56) % 2 === 0 ? 2 : 0;
    }

    // Crisp diagonal clock-sync laser sweeping across the entire circuit every ~1.9s.
    const diagPos = ((time * 23) % 92) - 12;
    const onClockLaser = Math.abs((column + row * 0.85) - diagPos) < 1.25;

    const laneSpacing = 5;
    const laneIndex = Math.round(row / laneSpacing);
    const laneCenter = laneIndex * laneSpacing;
    const jogCol = 16 + (((laneIndex * 9) % 21) + 21) % 21;
    const jogDir = laneIndex % 2 === 0 ? 1 : -1;
    const jogOffset = column > jogCol + 2
      ? 2 * jogDir
      : column >= jogCol
        ? (column - jogCol) * jogDir
        : 0;
    const traceRow = laneCenter + jogOffset;

    const speed = 16.0 + (Math.abs(laneIndex) % 3) * 4.2;
    const direction = laneIndex % 2 === 0 ? 1 : -1;
    const phase = ((column * direction - time * speed + laneIndex * 5) % 13 + 13) % 13;

    // Relay nodes spaced every 8 columns, emitting expanding 2-stage diamonds on packet arrival.
    const nodeCol = Math.round(column / 8) * 8;
    const nodeJog = nodeCol > jogCol + 2
      ? 2 * jogDir
      : nodeCol >= jogCol
        ? (nodeCol - jogCol) * jogDir
        : 0;
    const nodeRow = laneCenter + nodeJog;
    const manhattan = Math.abs(row - nodeRow) + Math.abs(column - nodeCol);
    const nodePhase = ((nodeCol * direction - time * speed + laneIndex * 5) % 13 + 13) % 13;

    let channel: DotChannel = 0;

    if (nodePhase < 3.4 && manhattan <= 3) {
      if (manhattan === 0) channel = 3;
      else if (manhattan === 2) channel = 2;
      else return 0;
    } else if (nodePhase >= 3.4 && nodePhase < 5.8 && manhattan <= 4) {
      if (manhattan === 0) channel = 1;
      else if (manhattan === 3) channel = 2;
      else if (manhattan <= 2) return 0;
    } else if (manhattan === 0) {
      channel = 1;
    }

    if (channel === 0) {
      if (row === traceRow) {
        if (phase < 6.0) channel = 1;
        else if (phase >= 8.2 && phase < 10.2) channel = 2;
      } else if (Math.abs(laneIndex) % 2 === 1 && row === traceRow + 1 && phase >= 1.2 && phase < 4.8) {
        channel = 1;
      } else if (column % 8 === 4) {
        const vSpeed = 18.5 + (Math.abs(column) % 3) * 3.5;
        const vDir = (column / 4) % 2 === 0 ? 1 : -1;
        const bridgePhase = ((row * vDir - time * vSpeed + column * 2) % 12 + 12) % 12;
        if (bridgePhase < 4.6) channel = 2;
      }
    }

    // Diagonal clock-sync laser cleanly highlights intersections in accent rose.
    if (onClockLaser) {
      return channel > 0 ? 0 : 3;
    }
    return channel;
  }

  if (pattern === 'oscillator') {
    // Precision 5-channel analog signal oscilloscope (saw, PWM square, FM carrier)
    // in alternating teal & indigo, swept by a single restrained rose trigger beam.
    // 精密五通道信号示波器：双主色锯齿/脉宽/调频波形 + 单束克制玫红垂直触发扫描线。
    if (radius >= 0.968) {
      return Math.floor(((angle - time * 0.8 + Math.PI) / TAU) * 48) % 2 === 0 ? 1 : 0;
    }

    const scanX = -0.96 + fract(time * 0.56) * 1.18;
    const onScanBeam = Math.abs(x - scanX) < 0.02;

    const lanes = [
      { y0: -0.06, amp: 0.08, type: 0, color: 1 as DotChannel, speed: 3.2 },
      { y0: 0.16, amp: 0.085, type: 1, color: 2 as DotChannel, speed: -4.0 },
      { y0: 0.38, amp: 0.095, type: 2, color: 1 as DotChannel, speed: 4.8 },
      { y0: 0.60, amp: 0.085, type: 0, color: 2 as DotChannel, speed: -3.6 },
      { y0: 0.82, amp: 0.075, type: 1, color: 1 as DotChannel, speed: 4.2 },
    ] as const;

    for (let i = 0; i < lanes.length; i += 1) {
      const lane = lanes[i];
      const phase = x * (5.2 + i * 0.65) - time * lane.speed;
      let wave = 0;
      if (lane.type === 0) {
        wave = fract(phase / TAU) * 2 - 1;
      } else if (lane.type === 1) {
        const duty = 0.35 + 0.28 * Math.sin(time * 2.2 + i);
        wave = fract(phase / TAU) < duty ? 1 : -1;
      } else {
        wave = Math.sin(phase + Math.sin(phase * 2.4 + time * 3.8) * (1.15 + (kickHit ? 0.65 : 0)));
      }

      const wy = lane.y0 + wave * lane.amp;
      if (Math.abs(y - wy) < 0.027) {
        return onScanBeam ? 3 : lane.color;
      }
      if (Math.abs(y - lane.y0) < 0.015 && column % 4 === 0) {
        return 2;
      }
    }

    if (onScanBeam && row % 2 === 0) return 3;
    return 0;
  }

  // 'orrery': orbital radar & beat-synced telemetry dial combining astrophysics with synth pulse.
  // 轨道雷达与脉冲遥测仪：青/靛双色精密轨道、旋转双雷达臂与克制玫红脉冲核心及引力环。
  if (radius >= 0.968) {
    return Math.floor(((angle - time * 0.65 + Math.PI) / TAU) * 48) % 2 === 0 ? 2 : 0;
  }

  const dx = x - FOCUS_X;
  const dy = y - FOCUS_Y;
  const dist = Math.hypot(dx, dy);
  const theta = Math.atan2(dy, dx);

  // Pulsing focal core + rotating inner telemetry collar.
  const coreR = kickHit ? 0.104 : 0.084;
  if (dist < coreR) return kickHit ? 3 : 1;
  if (dist < coreR + 0.048) return 0;
  if (dist < coreR + 0.076) {
    return Math.floor(((theta + time * 2.1 + Math.PI) / TAU) * 16) % 2 === 0 ? 2 : 0;
  }

  // Dual opposing rotating radar sweep arm.
  const beamAngle = time * 1.55;
  const beamDelta = Math.min(
    Math.abs(wrapAngle(theta - beamAngle)),
    Math.abs(wrapAngle(theta - (beamAngle + Math.PI))),
  );
  let channel: DotChannel = dist > 0.19 && dist < 0.91 && beamDelta < 0.068 ? 2 : 0;

  const orbits = [
    { r: 0.28, omega: 2.25, offset: 0.4, bodyR: 0.052, dashes: 22, color: 1 as DotChannel },
    { r: 0.47, omega: -1.4, offset: 2.2, bodyR: 0.064, dashes: 32, color: 2 as DotChannel },
    { r: 0.67, omega: 0.92, offset: -1.1, bodyR: 0.056, dashes: 44, color: 1 as DotChannel },
    { r: 0.85, omega: -0.62, offset: 1.4, bodyR: 0.048, dashes: 54, color: 2 as DotChannel },
  ] as const;

  for (let i = 0; i < orbits.length; i += 1) {
    const orbit = orbits[i];
    const satAngle = orbit.offset + time * orbit.omega;
    const sx = Math.cos(satAngle) * orbit.r;
    const sy = Math.sin(satAngle) * orbit.r;
    const satDist = Math.hypot(dx - sx, dy - sy);

    if (satDist <= orbit.bodyR) return i === 1 ? 3 : 1;
    if (satDist <= orbit.bodyR + 0.036) return 0;

    const deltaAngle = wrapAngle(theta - satAngle) * Math.sign(orbit.omega);

    // Double-arc gravitational lensing crescent opposite the primary satellite.
    if (i === 1) {
      const oppDelta = Math.abs(wrapAngle(theta - (satAngle + Math.PI)));
      if (oppDelta < 0.76 && Math.abs(dist - orbit.r) < 0.032) channel = 1;
      if (oppDelta < 0.5 && Math.abs(dist - (orbit.r + 0.08)) < 0.02) channel = 2;
    }

    if (Math.abs(dist - orbit.r) < 0.018) {
      if (deltaAngle < 0 && deltaAngle > -0.82) channel = 1;
      else if (fract(((theta + Math.PI) / TAU) * orbit.dashes) < 0.48) channel = orbit.color;
    }
  }

  // Periodic outward telemetry ping ring in restrained rose accent every ~2s.
  const pingR = ((time * 0.52) % 1.2) * 0.95;
  if (dist > 0.16 && Math.abs(dist - pingR) < 0.024) {
    return channel > 0 ? 0 : 3;
  }
  return channel;
}

/**
 * Pure 1-bit binary dot illumination: strictly returns 0 (off) or 1 (full on).
 * 纯二值点阵亮度函数：严格返回 0（全灭）或 1（全亮）。
 */
export function illumination(
  pattern: Pattern,
  radius: number,
  angle: number,
  time: number,
  x: number,
  y: number,
): 0 | 1 {
  return sampleDot(pattern, radius, angle, time, x, y) > 0 ? 1 : 0;
}

/**
 * Resolves a dot's discrete LED channel (0 = off, 1..3 = full on) at any timestamp,
 * including kinetic 1-bit shockwave/scanline transitions and interactive pointer XOR ripples.
 * 解析任意时刻单点的离散灯珠通道，入场、切图与指针交互均保持严格全亮/全灭，零灰阶过渡。
 */
export function resolveDotChannel(
  elapsed: number,
  dot: {
    radius: number;
    angle: number;
    nx: number;
    ny: number;
    focusDist: number;
    sweep: number;
    dither: number;
  },
  ripples: readonly BinaryRipple[] = [],
): DotChannel {
  const cycle = Math.floor(elapsed / CYCLE_SECONDS);
  const time = elapsed % CYCLE_SECONDS;
  const pattern = PATTERNS[cycle % PATTERNS.length];
  const nextChannel = sampleDot(pattern, dot.radius, dot.angle, time, dot.nx, dot.ny);

  let channel: DotChannel = nextChannel;

  if (cycle === 0 && time < INTRO_SECONDS) {
    // Outward sonar ignition with a single accent leading wave.
    const progress = time / INTRO_SECONDS;
    const front = progress * 1.48;
    if (Math.abs(dot.focusDist - front) < 0.052) {
      channel = 3;
    } else if (dot.focusDist > front + 0.052) {
      channel = 0;
    } else {
      const reveal = (front - dot.focusDist) / 0.24;
      channel = reveal >= dot.dither ? nextChannel : 0;
    }
  } else if (cycle > 0 && time < TRANSITION_SECONDS) {
    const previous = PATTERNS[(cycle + PATTERNS.length - 1) % PATTERNS.length];
    const progress = time / TRANSITION_SECONDS;
    const mode = cycle % 3;

    if (mode === 1) {
      // Mode 1: Expanding accent sonar shockwave rewriting the matrix.
      const front = progress * 1.52;
      const diff = dot.focusDist - front;
      if (Math.abs(diff) < 0.046) {
        channel = 3;
      } else if (diff > 0.046 && diff < 0.092) {
        channel = 0;
      } else if (diff >= 0.092) {
        channel = sampleDot(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
      }
    } else if (mode === 2) {
      // Mode 2: High-speed diagonal laser scanline with ordered Bayer flip wake.
      const front = progress * 1.38 - 0.14;
      const diff = dot.sweep - front;
      if (Math.abs(diff) < 0.036) {
        channel = 3;
      } else if (diff > 0.036) {
        const wake = 1 - (diff - 0.036) / 0.16;
        if (wake < dot.dither) {
          channel = sampleDot(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
        }
      }
    } else {
      // Mode 3: Closing-and-reopening indigo mechanical iris wipe.
      const front = (1 - progress) * 1.45;
      const diff = dot.focusDist - front;
      if (Math.abs(diff) < 0.046) {
        channel = 2;
      } else if (diff < -0.046) {
        channel = sampleDot(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
      }
    }
  }

  // Apply interactive pointer-triggered 1-bit XOR shockwave ripples.
  for (let i = 0; i < ripples.length; i += 1) {
    const age = elapsed - ripples[i].bornAt;
    if (age < 0 || age > RIPPLE_LIFETIME) continue;
    const rippleRadius = age * 1.15;
    const dist = Math.hypot(dot.nx - ripples[i].nx, dot.ny - ripples[i].ny);
    if (Math.abs(dist - rippleRadius) < 0.04) {
      channel = channel > 0 ? 0 : 3;
    }
  }

  return channel;
}

/**
 * Pure binary (0 | 1) projection of resolveDotChannel for state assertions.
 */
export function resolveDotState(
  elapsed: number,
  dot: {
    radius: number;
    angle: number;
    nx: number;
    ny: number;
    focusDist: number;
    sweep: number;
    dither: number;
  },
  ripples: readonly BinaryRipple[] = [],
): 0 | 1 {
  return resolveDotChannel(elapsed, dot, ripples) > 0 ? 1 : 0;
}

export function HeroVisual() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');

    let frame = 0;
    let lastTime: number | null = null;
    let visible = true;
    let size = 0;
    let lastRippleAt = -1;
    let ripples: BinaryRipple[] = [];

    const draw = () => {
      const elapsed = preference.matches ? 2.4 : clockRef.current;
      if (ripples.length > 0) {
        ripples = ripples.filter((ripple) => elapsed - ripple.bornAt <= RIPPLE_LIFETIME);
      }
      context.clearRect(0, 0, 1000, 1000);
      context.globalAlpha = 1;
      let activeFill = '';
      for (const dot of DOTS) {
        const channel = resolveDotChannel(elapsed, dot, ripples);
        if (channel === 0) continue;
        const fill = SYNTH_PALETTE[channel];
        if (fill !== activeFill) {
          context.fillStyle = fill;
          activeFill = fill;
        }
        context.beginPath();
        context.arc(dot.x, dot.y, DOT_RADIUS, 0, TAU);
        context.fill();
      }
    };

    const resize = () => {
      size = canvas.getBoundingClientRect().width;
      const pixels = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
      canvas.width = pixels;
      canvas.height = pixels;
      context.setTransform(pixels / 1000, 0, 0, pixels / 1000, 0, 0);
      draw();
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (preference.matches || coarsePointer.matches || !visible || size <= 0) return;
      const now = clockRef.current;
      if (now - lastRippleAt < 0.24) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const lx = ((event.clientX - rect.left) / rect.width) * 1000;
      const ly = ((event.clientY - rect.top) / rect.height) * 1000;
      const nx = (lx - CENTER) / DISC_RADIUS;
      const ny = (ly - CENTER) / DISC_RADIUS;
      if (Math.hypot(nx, ny) > 1.08) return;
      lastRippleAt = now;
      ripples = [...ripples.slice(-(MAX_RIPPLES - 1)), { nx, ny, bornAt: now }];
    };

    const animate = (time: number) => {
      if (lastTime !== null) clockRef.current += Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      if (size > 0) draw();
      frame = window.requestAnimationFrame(animate);
    };

    const resume = () => {
      window.cancelAnimationFrame(frame);
      lastTime = null;
      if (preference.matches) ripples = [];

      draw();
      if (!preference.matches && visible && !document.hidden) frame = window.requestAnimationFrame(animate);
    };

    const resizeObserver = new ResizeObserver(resize);
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      resume();
    });
    resizeObserver.observe(canvas);
    intersectionObserver.observe(canvas);
    preference.addEventListener('change', resume);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    resize();
    resume();
    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      preference.removeEventListener('change', resume);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <div className="hero-visual">
      <div className="hv-art" aria-hidden="true"><canvas ref={canvasRef} className="hv-canvas" /></div>
    </div>
  );
}
