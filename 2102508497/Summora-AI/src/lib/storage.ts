import { SavedSummary } from '@/types';

const STORAGE_KEY = 'summora_recent_summaries';
const MAX_RECENT_ITEMS = 10;

export function getRecentSummaries(): SavedSummary[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read summaries from localStorage:', err);
    return [];
  }
}

export function saveSummary(summaryData: Omit<SavedSummary, 'id' | 'createdAt'>): SavedSummary {
  const newSummary: SavedSummary = {
    ...summaryData,
    id: 'sum_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    createdAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      const existing = getRecentSummaries();
      // Keep only last 10 items
      const updated = [newSummary, ...existing.filter((s) => s.id !== newSummary.id)].slice(0, MAX_RECENT_ITEMS);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.error('Failed to save summary to localStorage:', err);
    }
  }

  return newSummary;
}

export function deleteSummary(id: string): SavedSummary[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = getRecentSummaries();
    const updated = existing.filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to delete summary from localStorage:', err);
    return [];
  }
}

export function getSummaryStats(): {
  totalSummaries: number;
  totalWords: number;
  lastUsed: string | null;
} {
  const summaries = getRecentSummaries();
  const totalSummaries = summaries.length;
  const totalWords = summaries.reduce((acc, s) => acc + (s.inputWordCount || 0), 0);
  const lastUsed = summaries.length > 0 ? summaries[0].createdAt : null;

  return {
    totalSummaries,
    totalWords,
    lastUsed,
  };
}
