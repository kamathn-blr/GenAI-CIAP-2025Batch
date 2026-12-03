import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { NutritionModal } from '../components/nutrition/NutritionModal';

describe('NutritionModal Mobile Layout & Portal Backdrop', () => {
  it('portals full-screen backdrop to document.body with clean labels and stacked mobile macro rows', () => {
    const { container } = render(
      <NutritionModal isOpen={true} onClose={vi.fn()} onSave={vi.fn()} />
    );

    // Portaled outside local container directly into document.body
    expect(container.firstChild).toBeNull();

    const backdrop = screen.getByTestId('nutrition-modal-backdrop');
    expect(backdrop.parentElement).toBe(document.body);
    expect(backdrop.className).toContain('fixed');
    expect(backdrop.className).toContain('inset-0');
    expect(backdrop.className).toContain('z-50');

    // Shortened meal placeholder prevents 375px truncation
    const mealInput = screen.getByPlaceholderText('e.g. Boiled egg, Chicken, Rice');
    expect(mealInput).toBeInTheDocument();

    // Unit select uses single-line labels instead of wrapping "pcs (pieces)"
    expect(screen.getByRole('option', { name: 'pieces' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'pcs (pieces)' })).not.toBeInTheDocument();

    // Macro trio grid stacks on narrow phones
    const proteinLabel = screen.getByText('Protein');
    const macroGrid = proteinLabel.closest('div.grid');
    expect(macroGrid.className).toContain('grid-cols-1');
    expect(macroGrid.className).toContain('sm:grid-cols-3');
  });
});
