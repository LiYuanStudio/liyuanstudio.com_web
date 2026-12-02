import { useEffect, useRef } from 'react';
import './HeroVisual.css';

export type Pattern = 'globe' | 'interference' | 'bloom' | 'circuit' | 'orrery' | 'colony';
export const PATTERNS: Pattern[] = ['globe', 'interference', 'bloom', 'circuit', 'orrery', 'colony'];

const GRID_SIZE = 67;
const GRID_STEP = 15;
const GRID_OFFSET = 7.5;
const CENTER = 500;
const DISC_RADIUS = 492;
const DOT_RADIUS = 4.35;
const TEAL = '#14b8a6';
const CYCLE_SECONDS = 6.5;
const TRANSITION_SECONDS = 1.15;
const INTRO_SECONDS = 0.85;
const RIPPLE_LIFETIME = 1.05;
const MAX_RIPPLES = 4;
const TAU = Math.PI * 2;

// Visual focal center inside the top-right cropped hero viewport (x in [-1, 0.2], y in [-0.2, 1]).
// 主页右上角可见视区的视觉中心点，确保核心动态落在首屏最佳构图区域。
const FOCUS_X = -0.34;
const FOCUS_Y = 0.34;

// 4x4 Bayer ordered dither thresholds in (0, 1) for noise-free 1-bit transitions and shading.
// 4x4 拜耳有序抖动阈值表，在纯 0/1 点阵上实现无噪点的阶调与清脆切换。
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
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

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
  // Diagonal sweep coordinate from top-right viewport corner toward lower-left arc.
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
 * Pure 1-bit binary dot illumination: strictly returns 0 (off) or 1 (full on).
 * 纯二值点阵亮度函数：严格返回 0（全灭）或 1（全亮），强调高对比动态与视觉张力。
 */
export function illumination(
  pattern: Pattern,
  radius: number,
  angle: number,
  time: number,
  x: number,
  y: number,
): 0 | 1 {
  const row = toGridIndex(y);
  const column = toGridIndex(x);
  const threshold = bayerThreshold(row, column);

  if (pattern === 'globe') {
    // Rapidly spinning 1-bit globe with a sweeping orbital radar scanline,
    // Bayer-dithered day/night terminator, and an orbiting telemetry satellite ping.
    // 高速自转 1-bit 星球：搭配纬向扫描光带、拜耳明暗交界与轨道卫星脉动。
    const z = Math.sqrt(Math.max(0, 1 - radius * radius));
    const tiltedX = x * 0.927 + y * 0.375;
    const tiltedY = -x * 0.375 + y * 0.927;
    const longitude = Math.atan2(tiltedX, z) + time * 0.92;
    const latitude = Math.asin(Math.max(-1, Math.min(1, tiltedY)));

    // Dynamic orbiting light terminator sweeping noticeably across the visible hemisphere.
    const sunShift = 0.24 * Math.sin(time * 0.85);
    const incidence = x * (-0.78 + sunShift) + y * 0.42 + z * 0.26;
    const daylight = smooth((incidence - 0.08) / 0.56);

    // Crisp outer horizon ring with a fast-racing bright telemetry arc along the limb.
    if (radius >= 0.966) {
      const satDelta = Math.abs(wrapAngle(angle - (1.4 + time * 1.45)));
      if (satDelta < 0.26) return 1;
      if (daylight > 0.28) return 1;
      return Math.floor(((angle + Math.PI) / TAU) * 48) % 3 === 0 ? 1 : 0;
    }

    // Sweeping latitude radar scanline focused across the visible hemisphere.
    const scanPhase = ((time * 0.58) % 1) * 1.8 - 0.65;
    const onScanLine = Math.abs(tiltedY - scanPhase) < 0.034;

    // Distinct sculpted continents separated by wide negative-space oceans (~35% land).
    const continentField =
      Math.sin(longitude * 2.8 + Math.sin(latitude * 3.1) * 1.15)
      + 0.64 * Math.cos(longitude * 4.4 - latitude * 3.9)
      + 0.34 * Math.sin(longitude * 6.8 + latitude * 4.2);
    const isLand = continentField > 0.44;

    let lit: 0 | 1 = 0;
    if (isLand) {
      const landShade = smooth((incidence + 0.08) / 0.46);
      lit = landShade >= threshold ? 1 : 0;
    } else if (daylight > 0.16 && radius < 0.935) {
      // Crisp moving longitude/latitude graticule lines across dark oceans.
      const meridian = Math.abs(Math.sin(longitude * 3));
      const parallel = Math.abs(Math.sin(latitude * 3));
      if ((meridian < 0.055 || parallel < 0.055) && ((row + column) % 2 === 0)) {
        lit = 1;
      }
    }

    // XOR-invert dots right along the sweeping radar line for crisp kinetic contrast.
    if (onScanLine && radius < 0.945) {
      return lit === 1 ? 0 : 1;
    }
    return lit;
  }

  if (pattern === 'interference') {
    // High-velocity colliding wave emitters with periodic XOR sonar shockwaves.
    // 高速双源干涉波纹：快速旋转发射源叠加周期性反相声呐冲击环。
    if (radius >= 0.968) {
      const rimSpin = (((angle - time * 0.8 + Math.PI) / TAU) * 48) % 1;
      return rimSpin < 0.5 ? 1 : 0;
    }
    const orbitAngle = time * 1.15;
    const sep = 0.24 + 0.06 * Math.sin(time * 1.9);
    const e1x = FOCUS_X + Math.cos(orbitAngle) * sep;
    const e1y = FOCUS_Y + Math.sin(orbitAngle) * sep;
    const e2x = FOCUS_X - Math.cos(orbitAngle) * sep;
    const e2y = FOCUS_Y - Math.sin(orbitAngle) * sep;

    const d1 = Math.hypot(x - e1x, y - e1y);
    const d2 = Math.hypot(x - e2x, y - e2y);

    // Pulsing solid emitter beacons with clean unlit moats.
    const beaconR = 0.045 + 0.012 * Math.sin(time * 5.2);
    if (d1 < beaconR || d2 < beaconR) return 1;
    if (d1 < beaconR + 0.048 || d2 < beaconR + 0.048) return 0;

    const wave1 = Math.sin(d1 * 19.5 - time * 5.6);
    const wave2 = Math.sin(d2 * 19.5 - time * 5.6);
    let lit: 0 | 1 = wave1 + wave2 > 0.44 ? 1 : 0;

    // Periodic high-speed shockwave ring radiating from center and XOR-flipping the crests.
    const centerDist = Math.hypot(x - FOCUS_X, y - FOCUS_Y);
    const shockR = ((time * 0.72) % 1.35) * 0.95;
    if (Math.abs(centerDist - shockR) < 0.036) {
      lit = lit === 1 ? 0 : 1;
    }
    return lit;
  }

  if (pattern === 'bloom') {
    // Kinetic mechanical lotus: brisk counter-rotating solid blades, deep rhythmic breathing,
    // and outward energy rings that crisply invert petals as they pass.
    // 强动感机械花瓣光圈：内外瓣高速反向旋转、大幅呼吸收缩并伴随周期性径向反相脉冲。
    if (radius >= 0.968) {
      const slot = (((angle + time * 0.55 + Math.PI) / TAU) * 24) % 1;
      return slot < 0.36 ? 1 : 0;
    }

    const dx = x - FOCUS_X;
    const dy = y - FOCUS_Y;
    const dist = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);

    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    const breathe = 0.78 + 0.24 * (pulse * pulse * (3 - 2 * pulse));
    const spinA = time * 0.92;
    const spinB = -time * 0.76 + Math.PI / 6;

    let lit: 0 | 1 = 0;

    // Rhythmic pulsing core + dark isolation moat.
    if (dist <= 0.092 * breathe) {
      lit = 1;
    } else if (dist > 0.145 * breathe) {
      const innerEdge = (0.3 + 0.12 * Math.cos((theta + spinA) * 6)) * breathe;
      const innerSlit = Math.abs(Math.sin((theta + spinA) * 3 - Math.PI / 2));
      if (dist <= innerEdge) {
        lit = innerSlit > 0.16 ? 1 : 0;
      } else if (dist > innerEdge + 0.055) {
        const outerEdge = (0.58 + 0.15 * Math.cos((theta + spinB) * 6)) * breathe;
        const outerInner = (0.43 + 0.09 * Math.cos((theta + spinB) * 6)) * breathe;
        const outerSlit = Math.abs(Math.sin((theta + spinB) * 3 - Math.PI / 2));
        if (dist >= outerInner && dist <= outerEdge && outerSlit > 0.13) {
          lit = 1;
        } else {
          const haloRadius = (0.78 + 0.045 * Math.cos((theta + spinA) * 6)) * breathe;
          if (Math.abs(dist - haloRadius) < 0.02) {
            const dash = (((theta + spinA * 1.4 + Math.PI) / TAU) * 32) % 1;
            lit = dash < 0.5 ? 1 : 0;
          }
        }
      }
    }

    // Outward energy pulse ring firing from the lotus core every ~1.7s.
    const waveR = ((time * 0.62) % 1.15) * 0.92;
    if (dist > 0.12 && Math.abs(dist - waveR) < 0.032) {
      return lit === 1 ? 0 : 1;
    }
    return lit;
  }

  if (pattern === 'circuit') {
    // High-speed 1-bit digital data torrent: dense bidirectional bus packets,
    // expanding 2-stage diamond node explosions, vertical cross-sparks, and a diagonal clock sweep.
    // 高速二值数据总线：双向高密度比特包、二阶扩散菱形触发节点与对角时钟扫频。
    if (radius >= 0.968) {
      const rimStep = Math.floor(((angle + time * 1.1 + Math.PI) / TAU) * 64);
      return rimStep % 2 === 0 ? 1 : 0;
    }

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

    // Brisk, unmistakable LED bus velocity (16-24 grid cells per second).
    const speed = 16.5 + (Math.abs(laneIndex) % 3) * 4.5;
    const direction = laneIndex % 2 === 0 ? 1 : -1;
    const phase = ((column * direction - time * speed + laneIndex * 5) % 13 + 13) % 13;

    // Relay nodes spaced every 8 columns, firing a crisp expanding diamond wave on packet arrival.
    const nodeCol = Math.round(column / 8) * 8;
    const nodeJog = nodeCol > jogCol + 2
      ? 2 * jogDir
      : nodeCol >= jogCol
        ? (nodeCol - jogCol) * jogDir
        : 0;
    const nodeRow = laneCenter + nodeJog;
    const dr = Math.abs(row - nodeRow);
    const dc = Math.abs(column - nodeCol);
    const manhattan = dr + dc;
    const nodePhase = ((nodeCol * direction - time * speed + laneIndex * 5) % 13 + 13) % 13;

    if (nodePhase < 3.4 && manhattan <= 3) {
      if (manhattan === 0 || manhattan === 2) return 1;
      return 0;
    }
    if (nodePhase >= 3.4 && nodePhase < 6.0 && manhattan <= 4) {
      if (manhattan === 0 || manhattan === 3) return 1;
      if (manhattan <= 2) return 0;
    }
    if (manhattan === 0) return 1;

    let lit: 0 | 1 = 0;

    // Dense 6-dot solid bit packet + 2-dot trailing clock slug.
    if (row === traceRow) {
      if (phase < 6.2 || (phase >= 8.2 && phase < 10.2)) lit = 1;
    } else if (Math.abs(laneIndex) % 2 === 1 && row === traceRow + 1 && phase >= 1.2 && phase < 5.0) {
      lit = 1;
    }

    // Fast vertical cross-channel bursts linking parallel lanes.
    if (lit === 0 && column % 8 === 4) {
      const vSpeed = 19 + (Math.abs(column) % 3) * 3.5;
      const vDir = (column / 4) % 2 === 0 ? 1 : -1;
      const bridgePhase = ((row * vDir - time * vSpeed + column * 2) % 12 + 12) % 12;
      if (bridgePhase < 4.8) lit = 1;
    }

    // Crisp diagonal clock-sync pulse sweeping across the entire circuit every ~1.8s.
    const diagPos = ((time * 24) % 92) - 12;
    const diagDist = Math.abs((column + row * 0.85) - diagPos);
    if (diagDist < 1.35) {
      return lit === 1 ? 0 : 1;
    }
    return lit;
  }

  if (pattern === 'orrery') {
    // High-speed Keplerian orrery with dual rotating pulsar beams,
    // racing satellites with bright comet wakes, and a double gravitational lens.
    // 高速天体轨道与双脉冲星射线：高速公转卫星、彗尾弧与旋转扫频雷达臂。
    if (radius >= 0.968) {
      const bezel = (((angle - time * 0.7 + Math.PI) / TAU) * 48) % 1;
      return bezel < 0.5 ? 1 : 0;
    }

    const dx = x - FOCUS_X;
    const dy = y - FOCUS_Y;
    const dist = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);

    // Pulsing central pulsar core + spinning inner corona ring.
    const coreR = 0.088 + 0.018 * Math.sin(time * 4.4);
    if (dist < coreR) return 1;
    if (dist < coreR + 0.048) return 0;
    if (dist < coreR + 0.076) {
      return Math.floor(((theta + time * 2.2 + Math.PI) / TAU) * 14) % 2 === 0 ? 1 : 0;
    }

    // Rapidly rotating dual opposing pulsar sweep beam across the orbital field.
    const beamAngle = time * 1.65;
    const beamDelta = Math.min(
      Math.abs(wrapAngle(theta - beamAngle)),
      Math.abs(wrapAngle(theta - (beamAngle + Math.PI))),
    );
    const inBeam = dist > 0.19 && dist < 0.91 && beamDelta < 0.075;

    let lit: 0 | 1 = inBeam ? 1 : 0;

    const orbits = [
      { r: 0.28, omega: 2.35, offset: 0.4, bodyR: 0.054, dashes: 22 },
      { r: 0.47, omega: -1.45, offset: 2.2, bodyR: 0.066, dashes: 32 },
      { r: 0.67, omega: 0.96, offset: -1.1, bodyR: 0.058, dashes: 44 },
      { r: 0.85, omega: -0.64, offset: 1.4, bodyR: 0.05, dashes: 54 },
    ] as const;

    for (let i = 0; i < orbits.length; i += 1) {
      const orbit = orbits[i];
      const satAngle = orbit.offset + time * orbit.omega;
      const sx = Math.cos(satAngle) * orbit.r;
      const sy = Math.sin(satAngle) * orbit.r;
      const satDist = Math.hypot(dx - sx, dy - sy);

      if (satDist <= orbit.bodyR) return 1;
      if (satDist <= orbit.bodyR + 0.036) return 0;

      const deltaAngle = wrapAngle(theta - satAngle) * Math.sign(orbit.omega);

      // Sweeping double-arc gravitational lens opposite the primary body.
      if (i === 1) {
        const oppDelta = Math.abs(wrapAngle(theta - (satAngle + Math.PI)));
        if (oppDelta < 0.78 && Math.abs(dist - orbit.r) < 0.032) lit = 1;
        if (oppDelta < 0.52 && Math.abs(dist - (orbit.r + 0.082)) < 0.022) lit = 1;
      }

      if (Math.abs(dist - orbit.r) < 0.019) {
        if (deltaAngle < 0 && deltaAngle > -0.88) lit = 1;
        const dashPhase = (((theta + Math.PI) / TAU) * orbit.dashes) % 1;
        if (dashPhase < 0.5) lit = 1;
      }
    }

    // Crisp outward gravity-wave ping every ~2.1s.
    const pingR = ((time * 0.56) % 1.2) * 0.95;
    if (dist > 0.16 && Math.abs(dist - pingR) < 0.024) {
      return lit === 1 ? 0 : 1;
    }
    return lit;
  }

  // 'colony': hyper-alive morphing Turing coral driven by fast travelling bio-waves.
  // 活体元胞脉动：高速径向生物波驱动图灵珊瑚带持续分裂、融合与跃动。
  if (radius >= 0.968) return 1;

  const dx = x - FOCUS_X;
  const dy = y - FOCUS_Y;
  const dist = Math.hypot(dx, dy);

  const warpX = x + 0.24 * Math.sin(y * 3.9 + time * 1.35) + 0.09 * Math.cos(x * 5.2 - time * 1.05);
  const warpY = y + 0.24 * Math.cos(x * 3.9 - time * 1.25) + 0.09 * Math.sin(y * 5.2 + time * 1.15);
  const k = 15.2;
  const field =
    Math.cos(k * warpX + time * 1.65)
    + Math.cos(k * (0.5 * warpX + 0.8660254 * warpY) - time * 1.4)
    + Math.cos(k * (-0.5 * warpX + 0.8660254 * warpY) + time * 1.2);

  // Fast radial travelling wave modulates coral thickness so cells visibly split and merge.
  const bioWave = Math.sin(dist * 6.8 - time * 3.9);
  const ribbonWidth = 0.58 + 0.3 * bioWave;
  let lit: 0 | 1 = Math.abs(field) < ribbonWidth ? 1 : 0;

  // Bright travelling bio-spark crest racing outward from the focal center.
  const crestR = ((time * 0.68) % 1.25) * 0.96;
  if (Math.abs(dist - crestR) < 0.034) {
    lit = lit === 1 ? 0 : 1;
  }
  return lit;
}

/**
 * Resolves a dot's strict binary (0 | 1) state at any elapsed timestamp,
 * including kinetic shockwave/scanline transitions and interactive binary ripples.
 * 解析任意时刻单点的严格二值状态（0/1），包含冲击波/激光扫线/光圈切图与交互涟漪，全程零灰阶。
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
  const cycle = Math.floor(elapsed / CYCLE_SECONDS);
  const time = elapsed % CYCLE_SECONDS;
  const pattern = PATTERNS[cycle % PATTERNS.length];
  const nextState = illumination(pattern, dot.radius, dot.angle, time, dot.nx, dot.ny);

  let state: 0 | 1 = nextState;

  if (cycle === 0 && time < INTRO_SECONDS) {
    // Explosive outward sonar ignition on initial load with a solid bright leading ring.
    const progress = time / INTRO_SECONDS;
    const front = progress * 1.48;
    if (Math.abs(dot.focusDist - front) < 0.055) {
      state = 1;
    } else if (dot.focusDist > front + 0.055) {
      state = 0;
    } else {
      const reveal = (front - dot.focusDist) / 0.24;
      state = reveal >= dot.dither ? nextState : 0;
    }
  } else if (cycle > 0 && time < TRANSITION_SECONDS) {
    const previous = PATTERNS[(cycle + PATTERNS.length - 1) % PATTERNS.length];
    const progress = time / TRANSITION_SECONDS;
    const mode = cycle % 3;

    if (mode === 1) {
      // Mode 1: Expanding sonar shockwave ring (solid bright wave + black cut) rewriting the matrix.
      const front = progress * 1.52;
      const diff = dot.focusDist - front;
      if (Math.abs(diff) < 0.048) {
        state = 1;
      } else if (diff > 0.048 && diff < 0.095) {
        state = 0;
      } else if (diff >= 0.095) {
        state = illumination(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
      }
    } else if (mode === 2) {
      // Mode 2: High-speed diagonal laser scanline with ordered Bayer flip wake.
      const front = progress * 1.38 - 0.14;
      const diff = dot.sweep - front;
      if (Math.abs(diff) < 0.038) {
        state = 1;
      } else if (diff > 0.038) {
        const wake = 1 - (diff - 0.038) / 0.16;
        if (wake < dot.dither) {
          state = illumination(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
        }
      }
    } else {
      // Mode 3: Closing-and-reopening mechanical iris sweep.
      const front = (1 - progress) * 1.45;
      const diff = dot.focusDist - front;
      if (Math.abs(diff) < 0.048) {
        state = 1;
      } else if (diff < -0.048) {
        state = illumination(previous, dot.radius, dot.angle, CYCLE_SECONDS + time, dot.nx, dot.ny);
      }
    }
  }

  // Apply interactive pointer-triggered 1-bit XOR shockwave ripples.
  for (let i = 0; i < ripples.length; i += 1) {
    const age = elapsed - ripples[i].bornAt;
    if (age < 0 || age > RIPPLE_LIFETIME) continue;
    const rippleRadius = age * 1.12;
    const dist = Math.hypot(dot.nx - ripples[i].nx, dot.ny - ripples[i].ny);
    if (Math.abs(dist - rippleRadius) < 0.042) {
      state = state === 1 ? 0 : 1;
    }
  }

  return state;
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
      const elapsed = preference.matches ? 3.2 : clockRef.current;
      if (ripples.length > 0) {
        ripples = ripples.filter((ripple) => elapsed - ripple.bornAt <= RIPPLE_LIFETIME);
      }
      context.clearRect(0, 0, 1000, 1000);
      context.fillStyle = TEAL;
      context.globalAlpha = 1;
      for (const dot of DOTS) {
        if (resolveDotState(elapsed, dot, ripples) === 0) continue;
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
