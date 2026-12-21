import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider, THEME_KEY } from '../context/ThemeContext';
import { Settings } from '../pages/Settings';
import { Login } from '../pages/Login';

vi.mock('../context/FitnessContext', () => ({
  useFitness: () => ({
    user: {
      user_id: 'u1',
      name: 'TestUser',
      email: 'test@example.com',
      bodyweight_kg: 75,
      hide_calorie_targets: false,
    },
    updateProfile: vi.fn(),
    targetsData: null,
    loadingTargets: false,
    login: vi.fn(),
  }),
}));

describe('Global Dark Mode & Settings Toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark', 'light');
  });

  it('toggles dark mode in Settings, persists to myfitsync_theme, and applies across Login after remount', () => {
    const { unmount } = render(
      <MemoryRouter>
        <ThemeProvider>
          <Settings />
        </ThemeProvider>
      </MemoryRouter>
    );

    const toggle = screen.getByRole('switch', { name: /toggle dark mode/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    unmount();

    // Simulate navigating / remounting on Login page with stored dark preference
    render(
      <MemoryRouter>
        <ThemeProvider>
          <Login />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
