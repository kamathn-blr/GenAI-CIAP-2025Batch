export type SummaryType =
  | 'brief'
  | 'detailed'
  | 'bullet_points'
  | 'key_takeaways'
  | 'action_items'
  | 'eli5'
  | 'executive';

export type SummaryLength = 'short' | 'medium' | 'long';

export interface SummaryConfig {
  type: SummaryType;
  length: SummaryLength;
  language: string;
  model: string;
}

export interface SavedSummary {
  id: string;
  title: string;
  summaryType: SummaryType;
  length: SummaryLength;
  language: string;
  model: string;
  content: string;
  keyPoints?: string[];
  inputWordCount: number;
  outputWordCount: number;
  inputReadingTimeMinutes: number;
  outputReadingTimeMinutes: number;
  sourceType: 'pasted' | 'file';
  fileName?: string;
  createdAt: string;
}

export interface SummarizeRequest {
  text?: string;
  type?: SummaryType;
  length?: SummaryLength;
  language?: string;
  model?: string;
}
