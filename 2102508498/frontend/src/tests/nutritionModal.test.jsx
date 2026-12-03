import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { NutritionModal } from '../components/nutrition/NutritionModal';
import { api } from '../services/api';

describe('NutritionModal Food Search & Fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('a) shows inline error message when API fails and offline fallback has zero matches, and clears on new input', async () => {
    vi.spyOn(api, 'searchFoods').mockRejectedValueOnce(new Error('Network connection failed'));

    render(<NutritionModal isOpen={true} onClose={vi.fn()} onSave={vi.fn()} />);

    const input = screen.getByPlaceholderText(/e\.g\. Boiled egg/i);
    fireEvent.change(input, { target: { value: 'zzzzuncommon' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(api.searchFoods).toHaveBeenCalledWith('zzzzuncommon');
    expect(
      screen.getByText("Couldn't search foods right now. Try again in a moment, or add it as a custom food.")
    ).toBeInTheDocument();

    // Typing a short query (< 2 chars) clears the error message and does not re-trigger search
    fireEvent.change(input, { target: { value: 'a' } });
    expect(
      screen.queryByText("Couldn't search foods right now. Try again in a moment, or add it as a custom food.")
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(api.searchFoods).toHaveBeenCalledTimes(1);
  });

  it('b) shows Offline list badge and offline results when API fails but offline list matches', async () => {
    vi.spyOn(api, 'searchFoods').mockRejectedValueOnce(new Error('Network connection failed'));

    render(<NutritionModal isOpen={true} onClose={vi.fn()} onSave={vi.fn()} />);

    const input = screen.getByPlaceholderText(/e\.g\. Boiled egg/i);
    fireEvent.change(input, { target: { value: 'boiled egg' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText('Offline list')).toBeInTheDocument();
    expect(screen.getByText('Boiled Egg')).toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't search foods right now. Try again in a moment, or add it as a custom food.")
    ).not.toBeInTheDocument();
  });

  it('c) shows API results and does not show error message when API succeeds', async () => {
    vi.spyOn(api, 'searchFoods').mockResolvedValueOnce({
      results: [
        {
          source: 'usda',
          source_id: '2707154',
          name: 'Egg, whole, boiled or poached',
          brand: null,
          kcal_100g: 143.0,
          protein_100g: 12.4,
          carbs_100g: 1.0,
          fat_100g: 10.0,
          serving_g: null,
        },
      ],
      warnings: [],
    });

    render(<NutritionModal isOpen={true} onClose={vi.fn()} onSave={vi.fn()} />);

    const input = screen.getByPlaceholderText(/e\.g\. Boiled egg/i);
    fireEvent.change(input, { target: { value: 'boiled egg' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText('Egg, whole, boiled or poached')).toBeInTheDocument();
    expect(screen.getByText('USDA')).toBeInTheDocument();
    expect(screen.queryByText('Offline list')).not.toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't search foods right now. Try again in a moment, or add it as a custom food.")
    ).not.toBeInTheDocument();
  });
});
