import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  FeaturedProductCard,
  PAPYRUS_CARD_MATERIAL,
  buildCardSurfaceStyle,
} from './FeaturedProductCard.js';
import { expectNoAccessibilityViolations } from '../test/accessibility.js';

describe('FeaturedProductCard', () => {
  it('renders the Papyrus Desktop title, tagline, detail link, and fixed native-generator texture', () => {
    const { container } = render(<FeaturedProductCard />);

    expect(screen.getByRole('heading', { name: 'Papyrus Desktop' })).toBeInTheDocument();
    expect(screen.getByText('由简入深')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '查看详情 →' })).toHaveAttribute(
      'href',
      '/products/papyrusdesktop/',
    );

    const article = screen.getByRole('article');
    expect(article).toHaveAttribute('data-material-preset', PAPYRUS_CARD_MATERIAL.id);

    const img = container.querySelector('.product-card-material img');
    expect(img).toHaveAttribute('src', PAPYRUS_CARD_MATERIAL.src);
    expect(img).toHaveAttribute('alt', '');
  });

  it('derives non-black same-hue surface tokens from the material appearance', () => {
    const style = buildCardSurfaceStyle(PAPYRUS_CARD_MATERIAL) as Record<string, string>;
    expect(style['--ly-card-left']).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(style['--ly-card-left']).not.toBe('rgb(0, 0, 0)');
    expect(style['--ly-card-base']).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(style['--ly-card-rim']).toMatch(/^rgba\(/);
  });

  it('has no automated accessibility violations', async () => {
    const { container } = render(<FeaturedProductCard />);
    await expectNoAccessibilityViolations(container);
  });
});
