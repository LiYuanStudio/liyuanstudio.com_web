import { useEffect, useRef } from 'react';
import './HeroVisual.css';

export type Pattern = 'attention' | 'neural' | 'landscape' | 'latent' | 'diffusion' | 'tensor';
export const PATTERNS: Pattern[] = ['attention', 'neural', 'landscape', 'latent', 'diffusion', 'tensor'];

/**
 * Discrete 1-bit LED channels: 0 is completely off; 1..3 form a restrained
 * two-primary + one-accent Tech-Synthwave palette (all strictly full brightness).
 * 离散灯珠色道：0 为全灭；1/2 为双主色（品牌青、科技靛紫），3 为克制点缀副色（霓虹玫红），全程全亮无灰阶。
 */
export type DotChannel = 0 | 1 | 2 | 3;

export const SYNTH_PALETTE: Readonly<Record<Exclude<DotChannel, 0>, string>> = {
  1: '#14b8a6', // Primary 1: LiYuan electric teal
  2: '#6366f1', // Primary 2: Tech-Synthwave indigo
  3: '#f43f8e', // Accent (restrained): Focal rose for active cursors, gradients & sparks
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
const TAU = Math.PI * 2;

// Visual focal center inside the top-right cropped hero viewport (x in [-1, 0.2], y in [-0.2, 1]).
// 主页右上角可见视区的视觉中心点，确保核心 AI 图形落在首屏最佳构图区域。
const FOCUS_X = -0.34;
const FOCUS_Y = 0.34;

// 4x4 Bayer ordered dither thresholds in (0, 1) for crisp 1-bit transitions.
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
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function bayerThreshold(row: number, column: number): number {
  const r = ((row % 4) + 4) % 4;
  const c = ((column % 4) + 4) % 4;
  return BAYER_4X4[r][c] / 17;
}

function toGridIndex(normalized: number): number {
  return Math.round((normalized * DISC_RADIUS + CENTER - GRID_OFFSET) / GRID_STEP);
}

function hash2d(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Distance from point (px, py) to finite segment (ax, ay)-(bx, by), plus parameter t in [0, 1]. */
function segmentMetric(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby || 1;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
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

// Fixed layered neural architecture coordinates framed inside the visible top-right quadrant.
const NEURAL_LAYERS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-0.78, 0.04], [-0.78, 0.28], [-0.78, 0.52]],
  [[-0.49, -0.06], [-0.49, 0.19], [-0.49, 0.44], [-0.49, 0.69]],
  [[-0.20, 0.02], [-0.20, 0.28], [-0.20, 0.54], [-0.20, 0.80]],
  [[0.08, 0.16], [0.08, 0.43], [0.08, 0.70]],
];

// Semantic embedding cluster centroids inside the visible latent manifold.
const LATENT_CLUSTERS: ReadonlyArray<readonly [number, number, DotChannel]> = [
  [-0.62, 0.10, 1],
  [-0.14, 0.06, 2],
  [-0.56, 0.58, 2],
  [-0.12, 0.58, 1],
];

/**
 * Evaluates a dot's discrete AI × Tech-Synthwave LED channel:
 * 0 = off, 1 = primary teal, 2 = primary indigo, 3 = restrained rose accent.
 * 计算单点的 AI 主题科技合成器色道：0 全灭，1/2 双主色，3 仅作游标、梯度与乘加火花点缀。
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

  if (pattern === 'attention') {
    // Transformer Causal Self-Attention Matrix (lower-triangular Q·K^T) + autoregressive token cursor.
    // Transformer 因果自注意力下三角矩阵：主对角自回归游标逐词推进，回溯点亮上下文注意力头。
    if (radius >= 0.968) {
      return Math.floor(((angle - time * 0.45 + Math.PI) / TAU) * 48) % 2 === 0 ? 2 : 0;
    }

    // 9x9 token matrix centered cleanly across the visible quadrant (cols 6..41, rows 27..62).
    const cellPitch = 4;
    const originCol = 6;
    const originRow = 27;
    const tokenCount = 9;

    const relCol = column - originCol;
    const relRow = row - originRow;
    const keyIdx = Math.floor(relCol / cellPitch);
    const queryIdx = Math.floor(relRow / cellPitch);
    const subCol = ((relCol % cellPitch) + cellPitch) % cellPitch;
    const subRow = ((relRow % cellPitch) + cellPitch) % cellPitch;

    // Autoregressive generation cursor advancing steadily across tokens 0..8.
    const stepPos = (time * 2.05) % tokenCount;
    const activeQuery = Math.floor(stepPos);
    const activeSubProgress = fract(stepPos);

    // Top key-token embedding rail & left query-token embedding rail flanking the matrix.
    if (relRow === -2 && keyIdx >= 0 && keyIdx < tokenCount && subCol < 3) {
      return keyIdx <= activeQuery ? (keyIdx === activeQuery ? 3 : 1) : 2;
    }
    if (relCol === -2 && queryIdx >= 0 && queryIdx < tokenCount && subRow < 3) {
      return queryIdx === activeQuery ? 3 : (queryIdx < activeQuery ? 1 : 2);
    }

    if (keyIdx < 0 || keyIdx >= tokenCount || queryIdx < 0 || queryIdx >= tokenCount) {
      return 0;
    }

    // 1-dot clean dark gridlines separating adjacent attention cells.
    if (subCol === 3 || subRow === 3) return 0;

    // Upper triangle (keyIdx > queryIdx): causal mask (-infinity), sparse coordinate lattice dots.
    if (keyIdx > queryIdx) {
      return subCol === 1 && subRow === 1 ? 2 : 0;
    }

    // Future tokens beyond current autoregressive step keep crisp diagonal placeholders.
    if (queryIdx > activeQuery) {
      if (keyIdx === queryIdx) {
        return (subCol === 1 || subRow === 1) ? 2 : 0;
      }
      return 0;
    }

    // Active query row: sweeping attention readout beam computing softmax weights across past keys.
    if (queryIdx === activeQuery) {
      if (keyIdx === activeQuery) {
        return 3; // Active autoregressive token core in restrained rose
      }
      const weight = hash2d(queryIdx * 3 + Math.floor(time * 0.45), keyIdx * 5);
      const scanReach = activeSubProgress * (activeQuery + 1);
      if (keyIdx <= scanReach && weight > 0.28) {
        return weight > 0.74 ? 3 : 1;
      }
      return subRow === 1 ? 2 : 0;
    }

    // Completed causal attention cells (queryIdx < activeQuery): strong & medium attention heads.
    if (keyIdx === queryIdx) return 1;
    const attnWeight = hash2d(queryIdx * 7 + 11, keyIdx * 13 + Math.floor(time * 0.35));
    if (attnWeight > 0.56) return 1;
    if (attnWeight > 0.26) return (subCol === 1 || subRow === 1) ? 2 : 0;
    return 0;
  }

  if (pattern === 'neural') {
    // Deep neural network with alternating forward inference pass (teal) and
    // razor-sharp backpropagation gradient wave (rose) sweeping across diamond neurons.
    // 深度神经网络：前向推理脉冲（青）与克制窄带反向传播梯度波（玫红）交替穿行多层突触。
    if (radius >= 0.968) {
      return Math.floor(((angle + time * 0.55 + Math.PI) / TAU) * 48) % 2 === 0 ? 2 : 0;
    }

    const cycleT = time % 2.8;
    const isBackprop = cycleT >= 1.55;
    const waveX = isBackprop
      ? 0.16 - ((cycleT - 1.55) / 1.25) * 1.06
      : -0.88 + (cycleT / 1.55) * 1.06;

    // Render crisp diamond neurons first so they sit cleanly above incoming/outgoing synapses.
    for (let l = 0; l < NEURAL_LAYERS.length; l += 1) {
      const layer = NEURAL_LAYERS[l];
      for (let n = 0; n < layer.length; n += 1) {
        const [nx, ny] = layer[n];
        const manhattan = Math.abs(x - nx) + Math.abs(y - ny);
        const nearWave = Math.abs(nx - waveX) < 0.11;
        if (manhattan < 0.088) {
          if (nearWave) {
            if (manhattan < 0.036) return isBackprop ? 3 : 1;
            if (manhattan > 0.06 && manhattan < 0.08) return isBackprop ? 3 : 1;
            return 0;
          }
          if (manhattan < 0.032) return 1;
          if (manhattan > 0.056 && manhattan < 0.074) return 2;
          return 0;
        }
      }
    }

    // Render synaptic connections between adjacent layers with sharp travelling signal packets.
    let edgeChannel: DotChannel = 0;
    for (let l = 0; l < NEURAL_LAYERS.length - 1; l += 1) {
      const fromLayer = NEURAL_LAYERS[l];
      const toLayer = NEURAL_LAYERS[l + 1];
      for (let i = 0; i < fromLayer.length; i += 1) {
        for (let j = 0; j < toLayer.length; j += 1) {
          if (Math.abs(i - j) > 1 && !((i + j + l) % 3 === 0)) continue;
          const [ax, ay] = fromLayer[i];
          const [bx, by] = toLayer[j];
          const { dist, t } = segmentMetric(x, y, ax, ay, bx, by);
          if (dist > 0.018) continue;

          const px = ax + (bx - ax) * t;
          const deltaWave = Math.abs(px - waveX);
          if (deltaWave < 0.062) {
            return isBackprop ? 3 : 1;
          }
          if (deltaWave < 0.14) {
            return 1;
          }
          if (fract(t * 5.5 + (isBackprop ? time * 2.2 : -time * 2.2)) < 0.45) {
            edgeChannel = 2;
          }
        }
      }
    }
    return edgeChannel;
  }

  if (pattern === 'landscape') {
    // 3D Synthwave wireframe Loss Landscape + Momentum Gradient Descent trajectory
    // spiraling down non-convex ridges into the global minimum basin.
    // 3D 线框损失函数地形 + 动量梯度下降轨迹：融合合成器透视网格与机器学习优化寻优。
    if (radius >= 0.968) {
      return Math.floor(((angle - time * 0.45 + Math.PI) / TAU) * 48) % 2 === 0 ? 1 : 0;
    }

    // Center of the loss basin inside the visible quadrant.
    const minX = -0.34;
    const minY = 0.42;

    // Optimizer trajectory spiraling inward from upper-left ridge into the global minimum (repeats every 3.2s).
    const optPhase = (time % 3.2) / 3.2;
    const decay = Math.exp(-optPhase * 2.6);
    const spiralAngle = optPhase * 9.5 + 1.1;
    const optX = minX + Math.cos(spiralAngle) * 0.48 * decay;
    const optY = minY + Math.sin(spiralAngle) * 0.34 * decay;

    const distToOpt = Math.hypot(x - optX, y - optY);
    if (distToOpt < 0.048) return 3; // Active gradient-descent optimizer marker
    if (distToOpt < 0.082) return 0; // Crisp dark collar around the optimizer orb

    // Convergence ping ring radiating out from the global minimum as optimizer settles.
    const minDist = Math.hypot(x - minX, y - minY);
    if (optPhase > 0.68) {
      const pingR = ((optPhase - 0.68) / 0.32) * 0.62;
      if (Math.abs(minDist - pingR) < 0.025) return 3;
    }

    // Dotted momentum history trail behind the optimizer.
    for (let s = 1; s <= 7; s += 1) {
      const pastT = Math.max(0, optPhase - s * 0.048);
      const pDecay = Math.exp(-pastT * 2.6);
      const pAngle = pastT * 9.5 + 1.1;
      const px = minX + Math.cos(pAngle) * 0.48 * pDecay;
      const py = minY + Math.sin(pAngle) * 0.34 * pDecay;
      if (Math.hypot(x - px, y - py) < 0.022) return s <= 2 ? 3 : 1;
    }

    // 3D perspective Synthwave wireframe loss surface: height function displaced vertically!
    // Use tilted perspective coordinates so contour ridges visibly undulate in 3D space.
    const lossField =
      0.72 * Math.hypot((x - minX) * 1.1, (y - minY) * 1.4)
      + 0.14 * Math.sin(x * 7.2 + time * 0.9) * Math.cos(y * 6.5 - time * 0.7)
      + 0.08 * Math.cos((x + y) * 9.0 + time * 1.2);

    // Displaced wireframe horizontal scan-slices (Synthwave Joy-Division / Outrun elevation mesh).
    const gridY = (y - lossField * 0.24) * 7.5 - time * 0.55;
    const gridX = (x - minX) * (5.2 + (y + 0.3) * 2.4);
    const onSlice = Math.abs(fract(gridY) - 0.5) < 0.11;
    const onMeridian = Math.abs(fract(gridX) - 0.5) < 0.075;

    // Crisp closed loss-contour rings around the global minimum basin.
    const contour = fract(lossField * 5.2);
    if (minDist < 0.11 && Math.abs(minDist - 0.055) < 0.02) return 1;

    if (onSlice && onMeridian) return 1;
    if (onSlice) return lossField < 0.36 ? 1 : 2;
    if (onMeridian && (row % 2 === 0)) return 2;
    if (contour < 0.08 && minDist < 0.52) return 1;
    return 0;
  }

  if (pattern === 'latent') {
    // High-dimensional vector latent space: orbiting semantic clusters + a sweeping
    // query vector probe locking onto nearest neighbors via cosine-similarity search rings.
    // 高维向量潜空间：4 组语义聚类星团 + 语义检索探针沿插值路径跃迁并锁定 k-NN 近邻连线。
    if (radius >= 0.968) {
      return Math.floor(((angle + time * 0.5 + Math.PI) / TAU) * 48) % 2 === 0 ? 1 : 0;
    }

    // Smoothly interpolate the active query vector across the 4 semantic cluster centroids.
    const hop = time * 0.72;
    const fromIdx = Math.floor(hop) % LATENT_CLUSTERS.length;
    const toIdx = (fromIdx + 1) % LATENT_CLUSTERS.length;
    const hopFrac = fract(hop);
    const travel = smooth(hopFrac / 0.55); // Zip fast during first half, then lock & search!
    const [fx, fy] = LATENT_CLUSTERS[fromIdx];
    const [tx, ty] = LATENT_CLUSTERS[toIdx];
    const qx = fx + (tx - fx) * travel;
    const qy = fy + (ty - fy) * travel;

    // Active Query Vector probe diamond.
    const qManhattan = Math.abs(x - qx) + Math.abs(y - qy);
    if (qManhattan < 0.048) return 3;
    if (qManhattan < 0.076) return 0;

    // k-NN cosine similarity search ring expanding once the query arrives near the target cluster.
    const qDist = Math.hypot(x - qx, y - qy);
    if (hopFrac >= 0.42) {
      const searchR = ((hopFrac - 0.42) / 0.58) * 0.35;
      if (Math.abs(qDist - searchR) < 0.017) return 3;
    }

    // Dashed geodesic interpolation path connecting the current cluster pair.
    const geo = segmentMetric(x, y, fx, fy, tx, ty);
    if (geo.dist < 0.016 && fract(geo.t * 8 - time * 3.2) < 0.42) {
      return 1;
    }

    // Render each semantic cluster's embedding nodes + intra-cluster k-NN graph links.
    let result: DotChannel = 0;
    for (let c = 0; c < LATENT_CLUSTERS.length; c += 1) {
      const [cx, cy, clusterColor] = LATENT_CLUSTERS[c];
      const isTarget = c === toIdx && hopFrac >= 0.42;

      // Dashed Voronoi neighborhood ring around each semantic cluster.
      const cDist = Math.hypot(x - cx, y - cy);
      if (Math.abs(cDist - 0.22) < 0.017) {
        const cAng = Math.atan2(y - cy, x - cx);
        if (fract(((cAng + time * (c % 2 === 0 ? 0.4 : -0.4) + Math.PI) / TAU) * 16) < 0.52) {
          result = isTarget ? 1 : 2;
        }
      }

      // 6 orbiting embedding vectors per cluster + crisp centroid-to-member constellation spokes.
      for (let k = 0; k < 6; k += 1) {
        const orbitR = k === 0 ? 0.0 : (k % 2 === 0 ? 0.15 : 0.095);
        const orbitA = k * (TAU / 5) + time * (0.45 + (c % 2) * 0.2) * (k % 2 === 0 ? 1 : -1) + c;
        const ex = cx + Math.cos(orbitA) * orbitR;
        const ey = cy + Math.sin(orbitA) * orbitR;
        const dNode = Math.hypot(x - ex, y - ey);
        if (dNode < (k === 0 ? 0.044 : 0.032)) {
          return isTarget && k < 4 ? 1 : clusterColor;
        }

        if (k > 0 && k <= 3) {
          const spoke = segmentMetric(x, y, cx, cy, ex, ey);
          if (spoke.dist < 0.014 && spoke.t > 0.28 && spoke.t < 0.78) {
            result = clusterColor;
          }
        }

        if (isTarget && k < 4) {
          const link = segmentMetric(x, y, qx, qy, ex, ey);
          if (link.dist < 0.016 && link.t > 0.18 && link.t < 0.85) {
            result = 1;
          }
        }
      }
    }

    // Minimal coordinate crosshairs echoing a high-dimensional latent projection space.
    if (result === 0 && (Math.abs(x - FOCUS_X) < 0.014 || Math.abs(y - FOCUS_Y) < 0.014)) {
      if ((row + column) % 3 === 0) return 2;
    }
    return result;
  }

  if (pattern === 'diffusion') {
    // Generative Diffusion Reverse Denoising: pure 1-bit stochastic noise physically anneals
    // behind a sweeping rose denoising schedule ring into a rotating hexagonal neural tensor core.
    // 扩散模型逆向去噪：1-bit 随机噪声在玫红调度环扫过后，实时结晶为旋转的六边形张量核心。
    if (radius >= 0.968) {
      return Math.floor(((angle - time * 0.6 + Math.PI) / TAU) * 48) % 2 === 0 ? 2 : 0;
    }

    const dx = x - FOCUS_X;
    const dy = y - FOCUS_Y;
    const dist = Math.hypot(dx, dy);

    // 6.5s diffusion schedule: [0..2.4s] denoise crystallization, [2.4..5.0s] crisp tensor hold, [5.0..6.5s] re-diffuse.
    const schedule = time / CYCLE_SECONDS;
    let cleanRadius = 0;
    let showScheduleRing = false;
    let ringRadius = 0;

    if (schedule < 0.38) {
      const p = schedule / 0.38;
      cleanRadius = smooth(p) * 1.18;
      ringRadius = cleanRadius;
      showScheduleRing = p > 0.04 && p < 0.96;
    } else if (schedule < 0.78) {
      cleanRadius = 1.25;
      ringRadius = fract((time - 2.4) * 0.55) * 0.88;
      showScheduleRing = ringRadius > 0.16 && ringRadius < 0.82;
    } else {
      const p = (schedule - 0.78) / 0.22;
      cleanRadius = (1 - smooth(p)) * 1.15;
      ringRadius = cleanRadius;
      showScheduleRing = true;
    }

    // Crisp 1-dot denoising schedule wave ring in restrained rose accent.
    if (showScheduleRing && Math.abs(dist - ringRadius) < 0.019) {
      return 3;
    }

    // Target clean structure: rotating isometric neural hex-tensor cube + nested rings.
    const rot = time * 0.55;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const rx = dx * cosR - dy * sinR;
    const ry = dx * sinR + dy * cosR;
    const hexDist = Math.max(Math.abs(rx), Math.abs(rx) * 0.5 + Math.abs(ry) * 0.8660254);

    let cleanChannel: DotChannel = 0;
    if (hexDist < 0.095) {
      cleanChannel = 1;
    } else if (Math.abs(hexDist - 0.24) < 0.028) {
      cleanChannel = 1;
    } else if (Math.abs(hexDist - 0.44) < 0.03) {
      cleanChannel = 2;
    } else if (Math.abs(hexDist - 0.66) < 0.024) {
      cleanChannel = 1;
    } else if (hexDist < 0.66) {
      const theta = Math.atan2(ry, rx);
      const axis = Math.abs(Math.sin(theta * 3));
      if (axis < 0.085 && hexDist > 0.13) {
        cleanChannel = hexDist > 0.44 ? 2 : 1;
      }
    }

    // Outside cleanRadius: animated 1-bit Bernoulli diffusion noise (discrete high-speed steps).
    const noiseTick = Math.floor(time * 9.5);
    const noiseSample = hash2d(column + noiseTick * 17, row + noiseTick * 31);
    const noiseChannel: DotChannel = noiseSample > 0.77 ? (noiseSample > 0.88 ? 1 : 2) : 0;

    if (dist <= cleanRadius - 0.06) {
      return cleanChannel;
    }
    if (dist >= cleanRadius + 0.12) {
      return noiseChannel;
    }
    const blend = smooth((cleanRadius + 0.12 - dist) / 0.18);
    return hash2d(column * 3 + noiseTick, row * 5) < blend ? cleanChannel : noiseChannel;
  }

  // 'tensor': TPU / GPU Systolic Array Matrix Multiply (A × B -> C).
  // Orthogonal teal weight streams and indigo activation streams march through a 4x4 MAC lattice,
  // firing crisp rose multiply-accumulate sparks at every wave collision!
  // 脉动阵列矩阵乘法核心：正交青色权重流与靛紫激活流步进穿行，碰撞乘加单元时点亮玫红计算火花。
  if (radius >= 0.968) {
    return Math.floor(((angle + time * 0.7 + Math.PI) / TAU) * 48) % 2 === 0 ? 1 : 0;
  }

  const macStep = 4;
  const localR = ((row % macStep) + macStep) % macStep;
  const localC = ((column % macStep) + macStep) % macStep;
  const cellR = Math.floor(row / macStep);
  const cellC = Math.floor(column / macStep);

  // Diagonal systolic wavefronts of Matrix A (flowing right) and Matrix B (flowing down).
  const clock = time * 4.6;
  const waveA = fract((cellC - clock + cellR * 0.45) / 4.5);
  const waveB = fract((cellR - clock * 0.85 + cellC * 0.45) / 4.5);
  const activeA = waveA < 0.36;
  const activeB = waveB < 0.36;

  // 2x2 MAC compute core inside each 4x4 systolic tile, separated by crisp data rails.
  const inCore = localR >= 1 && localR <= 2 && localC >= 1 && localC <= 2;

  if (inCore) {
    if (activeA && activeB) {
      // Multiply-accumulate dot-product collision: rose core diagonal + teal surround.
      return localR === localC ? 3 : 1;
    }
    if (activeA) return 1;
    if (activeB) return 2;
    return localR === 1 && localC === 1 ? 2 : 0;
  }

  // Inter-MAC horizontal (Matrix A) and vertical (Matrix B) systolic bus rails.
  if (localR === 1 && activeA) return 1;
  if (localC === 1 && activeB) return 2;
  return 0;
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
      const elapsed = preference.matches ? 2.6 : clockRef.current;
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
