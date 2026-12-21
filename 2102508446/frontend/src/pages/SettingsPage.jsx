import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Settings as SettingsIcon,
  User,
  Moon,
  Sun,
  Clock,
  Bell,
  Save,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { getSettings, updateSettings, getProfile, updateProfile } from '../services/settingsService.js';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { theme, setTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    theme: 'light',
    default_study_hours: 3.0,
    preferred_study_time: 'Evening',
    notify_deadline_days: 2,
    notify_overdue: true,
  });

  useEffect(() => {
    const fetchSettings = async () => {
      setLoading(true);
      try {
        const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
        setFormData({
          full_name: profile.full_name || '',
          email: profile.email || '',
          theme: settings.theme || theme,
          default_study_hours: settings.default_study_hours || 3.0,
          preferred_study_time: settings.preferred_study_time || 'Evening',
          notify_deadline_days: settings.notify_deadline_days || 2,
          notify_overdue: settings.notify_overdue ?? true,
        });
        if (settings.theme) setTheme(settings.theme);
      } catch (err) {
        toast.error('Failed to load user settings');
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { full_name, email: _e, ...settingsData } = formData;
      await Promise.all([
        updateProfile({ full_name }),
        updateSettings(settingsData),
      ]);
      toast.success('Settings saved successfully');
      setTheme(formData.theme);
    } catch (err) {
      toast.error(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          User & Application Settings
        </h1>
        <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Customize your student profile, study preferences, and notification rules.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Profile Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <User className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Profile Information
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Display Name
              </label>
              <input
                type="text"
                required
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Theme Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <Sun className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Theme & Appearance
            </h3>
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, theme: 'light' })}
              className={`flex-1 rounded-xl border p-4 text-left transition-all ${
                formData.theme === 'light'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Sun className="h-5 w-5 text-amber-500" />
                {formData.theme === 'light' && <CheckCircle2 className="h-4 w-4 text-indigo-600" />}
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Light Theme</p>
              <p className="text-[11px] text-slate-500">Crisp, clean daytime interface</p>
            </button>

            <button
              type="button"
              onClick={() => setFormData({ ...formData, theme: 'dark' })}
              className={`flex-1 rounded-xl border p-4 text-left transition-all ${
                formData.theme === 'dark'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Moon className="h-5 w-5 text-indigo-400" />
                {formData.theme === 'dark' && <CheckCircle2 className="h-4 w-4 text-indigo-600" />}
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Dark Theme</p>
              <p className="text-[11px] text-slate-500">Easy on the eyes for late night study</p>
            </button>
          </div>
        </div>

        {/* Study Planner Defaults */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <Clock className="h-4 w-4 text-violet-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI Study Planner Preferences
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Daily Study Hours: {formData.default_study_hours}h
              </label>
              <input
                type="range"
                min="1"
                max="10"
                step="0.5"
                value={formData.default_study_hours}
                onChange={(e) => setFormData({ ...formData, default_study_hours: Number(e.target.value) })}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer dark:bg-slate-700 accent-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Study Block
              </label>
              <select
                value={formData.preferred_study_time}
                onChange={(e) => setFormData({ ...formData, preferred_study_time: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
                <option value="Night">Late Night</option>
              </select>
            </div>
          </div>
        </div>

        {/* Notifications & Reminders */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <Bell className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              In-App Reminders & Deadlines
            </h3>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.notify_overdue}
                onChange={(e) => setFormData({ ...formData, notify_overdue: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-0 dark:border-slate-700 dark:bg-slate-800"
              />
              <span>Generate notifications for overdue tasks and submissions</span>
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Advance Deadline Alert (Days before due date)
              </label>
              <input
                type="number"
                min="1"
                max="7"
                value={formData.notify_deadline_days}
                onChange={(e) => setFormData({ ...formData, notify_deadline_days: Number(e.target.value) })}
                className="w-32 rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
