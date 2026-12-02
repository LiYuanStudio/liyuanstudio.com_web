import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import {
  HeroVisual,
  illumination,
  PATTERNS,
  resolveDotChannel,
  resolveDotState,
  sampleDot,
  SYNTH_PALETTE,
} from './HeroVisual.js';

describe('HeroVisual', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the canvas visual decorative when canvas rendering is unavailable', () => {
    const { container } = render(<HeroVisual />);

    const root = container.querySelector('.hero-visual');
    expect(root).toBeInTheDocument();
    const canvas = container.querySelector('canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas?.closest('[aria-hidden="true"]')).toBeInTheDocument();
    expect(root?.querySelector('a, button, input, [tabindex]')).toBeNull();
  });

  it('computes strictly binary (0 or 1) illumination and discrete 2+1 channels across all six patterns', () => {
    const samplePoints: Array<[number, number]> = [
      [-0.7, 0.4],
      [-0.34, 0.34],
      [-0.34, 0.43],
      [-0.1, 0.1],
      [0, 0],
      [0.15, 0.65],
      [0.4, -0.3],
    ];

    expect(Object.keys(SYNTH_PALETTE)).toEqual(['1', '2', '3']);

    for (const pattern of PATTERNS) {
      const seen = new Set<number>();
      for (const time of [0.6, 2.4, 4.5]) {
        for (const [x, y] of samplePoints) {
          const radius = Math.hypot(x, y);
          const angle = Math.atan2(y, x);
          const channel = sampleDot(pattern, radius, angle, time, x, y);
          const value = illumination(pattern, radius, angle, time, x, y);
          expect([0, 1, 2, 3]).toContain(channel);
          expect(value).toBe(channel > 0 ? 1 : 0);
          seen.add(value);
        }
      }
      expect(seen.size).toBeGreaterThanOrEqual(1);
    }

    const testDot = {
      radius: 0.48,
      angle: 2.35,
      nx: -0.34,
      ny: 0.34,
      focusDist: 0,
      sweep: 0.56,
      dither: 5 / 17,
    };
    for (const elapsed of [0.25, 0.55, 2.4, 6.95, 13.55, 20.05]) {
      const channel = resolveDotChannel(elapsed, testDot, [{ nx: -0.34, ny: 0.34, bornAt: elapsed - 0.1 }]);
      const state = resolveDotState(elapsed, testDot, [{ nx: -0.34, ny: 0.34, bornAt: elapsed - 0.1 }]);
      expect([0, 1, 2, 3]).toContain(channel);
      expect(state).toBe(channel > 0 ? 1 : 0);
    }
  });

  it('renders only full-brightness uniform dots using the 2+1 palette and cleans up on unmount', () => {
    const alphaHistory: number[] = [];
    const fillHistory: string[] = [];
    let currentAlpha = 1;
    let currentFill = '';
    const ctx = {
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(() => {
        alphaHistory.push(currentAlpha);
        fillHistory.push(currentFill);
      }),
      get fillStyle() {
        return currentFill;
      },
      set fillStyle(value: string) {
        currentFill = value;
      },
      get globalAlpha() {
        return currentAlpha;
      },
      set globalAlpha(value: number) {
        currentAlpha = value;
      },
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 500,
      top: 0,
      left: 0,
      bottom: 500,
      right: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const disconnectResize = vi.fn();
    const disconnectIntersection = vi.fn();
    let intersectionCb: ((entries: IntersectionObserverEntry[]) => void) | undefined;
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = disconnectResize;
    });
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
        intersectionCb = cb;
      }
      observe = vi.fn();
      disconnect = disconnectIntersection;
    });

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    const cancelRaf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const removeWindowListener = vi.spyOn(window, 'removeEventListener');

    const { unmount } = render(<HeroVisual />);
    expect(ctx.setTransform).toHaveBeenCalled();

    rafCallbacks.at(-1)?.(100);
    rafCallbacks.at(-1)?.(200);
    rafCallbacks.at(-1)?.(300);
    rafCallbacks.at(-1)?.(400);
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 180, clientY: 320 }));
    rafCallbacks.at(-1)?.(500);

    expect(ctx.arc).toHaveBeenCalled();
    expect(alphaHistory.length).toBeGreaterThan(0);
    expect(alphaHistory.every((alpha) => alpha === 1)).toBe(true);
    const allowedColors = new Set(Object.values(SYNTH_PALETTE));
    expect(fillHistory.every((color) => allowedColors.has(color))).toBe(true);
    const drawnRadii = new Set(ctx.arc.mock.calls.map((call) => call[2]));
    expect(drawnRadii.size).toBe(1);

    intersectionCb?.([{ isIntersecting: false } as IntersectionObserverEntry]);
    unmount();

    expect(disconnectResize).toHaveBeenCalled();
    expect(disconnectIntersection).toHaveBeenCalled();
    expect(cancelRaf).toHaveBeenCalled();
    expect(removeWindowListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
  });

  it('respects prefers-reduced-motion by rendering a crisp static binary frame without animation loop', () => {
    const ctx = {
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillStyle: '',
      globalAlpha: 1,
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 500,
      top: 0,
      left: 0,
      bottom: 500,
      right: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });
    vi.stubGlobal('IntersectionObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

    const { unmount } = render(<HeroVisual />);
    expect(ctx.arc).toHaveBeenCalled();
    expect(rafSpy).not.toHaveBeenCalled();
    unmount();
  });
});
