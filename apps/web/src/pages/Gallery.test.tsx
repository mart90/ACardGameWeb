// @vitest-environment jsdom
import { CARD_LIBRARY } from '@acg/engine';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Card } from '../components/card/Card';
import { Gallery } from './Gallery';

afterEach(cleanup);

/** Card buttons in the gallery grid (they're the only buttons labelled with a cost). */
const galleryCards = () =>
  screen
    .getAllByRole('button')
    .filter((b) => /cost|Cannot|Silver|Gold/.test(b.getAttribute('aria-label') ?? ''));

describe('Gallery', () => {
  it('shows every card in the library', () => {
    render(<Gallery />);
    expect(screen.getByText(`${CARD_LIBRARY.length} cards`)).toBeTruthy();
  });

  it('filters by type and cost, and searches rules text', () => {
    render(<Gallery />);
    fireEvent.click(screen.getByRole('button', { name: 'Leaders' }));
    expect(screen.getByText('19 cards')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    expect(screen.getByText('1 card')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Any cost' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leaders' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'overwhelming' } });
    expect(screen.getByText('3 cards')).toBeTruthy(); // Mangonel, Trebuchet, Pegasus
  });

  it('shows the selected card in the inspector with its glossary entries', () => {
    render(<Gallery />);
    const dragon = galleryCards().find((b) => b.getAttribute('aria-label')!.startsWith('Dragon'))!;
    fireEvent.click(dragon);
    const details = screen.getByRole('complementary', { name: 'Dragon details' });
    expect(within(details).getByText('Costs 7')).toBeTruthy();
    expect(within(details).getByText('Flying')).toBeTruthy();
  });

  it('switches the card style for every card, and remembers it', () => {
    render(<Gallery />);
    const knight = () =>
      galleryCards().find((b) => b.getAttribute('aria-label')!.startsWith('Knight'))!;
    expect(knight().dataset.cardStyle).toBe('manuscript');
    const picker = screen.getByRole('group', { name: 'Card style' });
    const cathedral = within(picker).getByRole('button', { name: 'Cathedral' });
    fireEvent.click(cathedral);
    expect(cathedral.getAttribute('aria-pressed')).toBe('true');
    expect(knight().dataset.cardStyle).toBe('cathedral');
    expect(localStorage.getItem('acg.cardStyle')).toBe('cathedral');
    fireEvent.click(within(picker).getByRole('button', { name: 'Classic' }));
    expect(knight().dataset.cardStyle).toBe('classic');
  });
});

describe('Card', () => {
  it('describes itself for screen readers', () => {
    render(<Card cardId="knight" />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Knight. cost 5. Unit — Cavalry. 4 power, 4 health',
    );
  });

  it('marks changed stats and a reduced cost', () => {
    render(<Card cardId="knight" power={6} defense={1} cost={3} />);
    const label = screen.getByRole('img').getAttribute('aria-label');
    expect(label).toContain('6 power, 1 health');
    expect(label).toContain('cost 3');
    expect(screen.getByText('6').parentElement!.className).toMatch(/buffed/);
    expect(screen.getByText('1').parentElement!.className).toMatch(/debuffed/);
    expect(screen.getByText('3').className).toMatch(/buffed/);
  });

  it('bolds keywords in rules text with a tooltip', () => {
    render(<Card cardId="trebuchet" />);
    const keyword = screen.getByText('Overwhelming');
    expect(keyword.tagName).toBe('STRONG');
    expect(keyword.getAttribute('title')).toMatch(/power minus/);
  });
});
