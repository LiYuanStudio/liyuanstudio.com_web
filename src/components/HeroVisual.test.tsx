import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { HeroVisual, illumination, PATTERNS } from './HeroVisual.js';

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

  it('computes bounded illumination values across all six visual patterns', () => {
    for (const pattern of PATTERNS) {
      for (const [x, y] of [[-0.5, 0.2], [0, 0], [0.4, -0.3]]) {
        const value = illumination(pattern, Math.hypot(x, y), Math.atan2(y, x), 2.5, x, y);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });

  it('renders on 2D canvas and cleans up observers on unmount', () => {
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

    const disconnectResize = vi.fn();
    const disconnectIntersection = vi.fn();
    let intersectionCb: ((entries: IntersectionObserverEntry[]) => void) | undefined;
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      media: '(prefers-reduced-motion: reduce)',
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

    const { unmount } = render(<HeroVisual />);
    expect(ctx.setTransform).toHaveBeenCalled();
    expect(ctx.arc).toHaveBeenCalled();

    rafCallbacks.at(-1)?.(100);
    rafCallbacks.at(-1)?.(200);
    intersectionCb?.([{ isIntersecting: false } as IntersectionObserverEntry]);
    unmount();

    expect(disconnectResize).toHaveBeenCalled();
    expect(disconnectIntersection).toHaveBeenCalled();
    expect(cancelRaf).toHaveBeenCalled();
  });
});
