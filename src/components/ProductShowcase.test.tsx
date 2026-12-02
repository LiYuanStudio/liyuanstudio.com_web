import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ProductShowcase,
  SHOWCASE_PRODUCTS,
  computeShowcaseTransition,
} from './ProductShowcase.js';
import { expectNoAccessibilityViolations } from '../test/accessibility.js';

describe('ProductShowcase', () => {
  it('renders AI Ratings first followed by Papyrus Desktop in matching card format', () => {
    render(<ProductShowcase />);

    const articles = screen.getAllByRole('article');
    expect(articles).toHaveLength(2);

    expect(within(articles[0]).getByRole('heading', { name: 'AI 订阅信用大盘' })).toBeInTheDocument();
    expect(within(articles[0]).getByText('信用评级与普查行情')).toBeInTheDocument();
    expect(within(articles[0]).getByRole('link', { name: '查看详情 →' })).toHaveAttribute('href', '/ratings/');

    expect(within(articles[1]).getByRole('heading', { name: 'Papyrus Desktop' })).toBeInTheDocument();
    expect(within(articles[1]).getByText('由简入深')).toBeInTheDocument();
    expect(within(articles[1]).getByRole('link', { name: '查看详情 →' })).toHaveAttribute(
      'href',
      '/products/papyrusdesktop/',
    );
  });

  it('computes physical slide-over handoff from AI Ratings to Papyrus Desktop', () => {
    const start = computeShowcaseTransition(0);
    expect(start.activeIndex).toBe(0);
    expect(start.firstOpacity).toBe(1);
    expect(start.secondOpacity).toBe(0);
    expect(start.secondTranslateYPct).toBe(108);
    expect(start.rulerReadout).toBe('01.00');

    const mid = computeShowcaseTransition(0.48);
    expect(mid.blend).toBeCloseTo(0.5, 2);
    expect(mid.secondOpacity).toBe(1);
    expect(mid.secondTranslateYPct).toBeCloseTo(54, 0);
    expect(mid.firstScale).toBeLessThan(0.96);
    expect(mid.firstBrightness).toBeLessThan(0.8);
    expect(mid.rulerReadout).toBe('01.50');

    const end = computeShowcaseTransition(0.9);
    expect(end.activeIndex).toBe(1);
    expect(end.firstOpacity).toBe(0);
    expect(end.secondOpacity).toBe(1);
    expect(end.secondTranslateYPct).toBe(0);
    expect(end.secondScale).toBe(1);
    expect(end.rulerReadout).toBe('02.00');
  });

  it('allows switching active card via the step buttons', async () => {
    const user = userEvent.setup();
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = render(<ProductShowcase />);

    const showcase = container.querySelector('.product-showcase');
    expect(showcase).toHaveAttribute('data-active-index', '0');

    await user.click(screen.getByRole('button', { name: SHOWCASE_PRODUCTS[1].shortLabel }));
    expect(showcase).toHaveAttribute('data-active-index', '1');

    await user.click(screen.getByRole('button', { name: SHOWCASE_PRODUCTS[0].shortLabel }));
    expect(showcase).toHaveAttribute('data-active-index', '0');
    scrollToSpy.mockRestore();
  });

  it('has no automated accessibility violations', async () => {
    const { container } = render(<ProductShowcase />);
    await expectNoAccessibilityViolations(container);
  });
});
