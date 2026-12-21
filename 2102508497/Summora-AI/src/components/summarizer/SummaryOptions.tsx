'use client';

import * as React from 'react';
import { Sliders, Cpu } from 'lucide-react';
import { SummaryType, SummaryLength, SummaryConfig } from '@/types';
import { AVAILABLE_MODELS, DEFAULT_MODEL } from '@/config/models';

interface SummaryOptionsProps {
  config: SummaryConfig;
  onChange: (config: SummaryConfig) => void;
  disabled?: boolean;
}

const summaryTypes: { value: SummaryType; label: string; desc: string }[] = [
  { value: 'brief', label: '⚡ Brief', desc: 'Core premise & main takeaway' },
  { value: 'detailed', label: '📖 Detailed', desc: 'Full multi-section comprehensive analysis' },
  { value: 'bullet_points', label: '🎯 Bullet Points', desc: 'Thematic, scannable bullet points' },
  { value: 'key_takeaways', label: '💡 Key Takeaways', desc: 'Critical lessons & strategic points' },
  { value: 'action_items', label: '✅ Action Items', desc: 'Checklists, next steps & decisions' },
  { value: 'eli5', label: '🧸 ELI5', desc: 'Simple everyday analogies (Explain Like I\'m 5)' },
  { value: 'executive', label: '👔 Executive', desc: 'Structured executive briefing' },
];

const languages = [
  'English',
  'Spanish (Español)',
  'French (Français)',
  'German (Deutsch)',
  'Hindi (हिंदी)',
  'Japanese (日本語)',
  'Portuguese (Português)',
  'Mandarin (中文)',
  'Arabic (العربية)',
  'Italian (Italiano)',
];

export function SummaryOptions({ config, onChange, disabled }: SummaryOptionsProps) {
  const selectedModel = AVAILABLE_MODELS.some((m) => m.id === config.model)
    ? config.model
    : DEFAULT_MODEL;

  return (
    <div className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between pb-3 border-b border-border/80">
        <div className="flex items-center space-x-2 text-sm font-bold text-foreground">
          <Sliders className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          <span>Synthesis Preferences</span>
        </div>

        {/* Model Selector Badge */}
        <div className="flex items-center space-x-1.5">
          <Cpu className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
          <select
            disabled={disabled}
            value={selectedModel}
            onChange={(e) => onChange({ ...config, model: e.target.value })}
            className="rounded-lg border border-border/80 bg-muted/40 px-2 py-1 text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500 cursor-pointer"
            aria-label="Select AI Model"
          >
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.badge})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 1. Summary Type Chips */}
      <div>
        <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block mb-2">
          1. Summary Type
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {summaryTypes.map((item) => {
            const isSelected = config.type === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...config, type: item.value })}
                className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                  isSelected
                    ? 'border-purple-600 bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold shadow-xs ring-1 ring-purple-600'
                    : 'border-border/80 bg-background/50 hover:bg-muted/60 text-muted-foreground'
                }`}
              >
                <div className="font-semibold text-foreground">{item.label}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                  {item.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Length Slider & Language */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        {/* Length Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              2. Target Length
            </label>
            <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 capitalize">
              {config.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 bg-muted/60 p-1 rounded-xl border border-border/60">
            {(['short', 'medium', 'long'] as SummaryLength[]).map((len) => (
              <button
                key={len}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...config, length: len })}
                className={`py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
                  config.length === len
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {len}
              </button>
            ))}
          </div>
        </div>

        {/* Output Language */}
        <div>
          <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block mb-2">
            3. Output Language
          </label>
          <select
            disabled={disabled}
            value={config.language}
            onChange={(e) => onChange({ ...config, language: e.target.value })}
            className="w-full rounded-xl border border-border/80 bg-background px-3 py-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500 cursor-pointer"
          >
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
