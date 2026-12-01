import { useState } from 'react';
import { Moon, Save, Shield, Sun, Trash2, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';
import Avatar from '../components/common/Avatar';
import ConfirmDialog from '../components/common/ConfirmDialog';

export default function SettingsPage() {
  const { user, updateUser, logout } = useAuth();
  const { theme, setThemePreference } = useTheme();
  const { toast } = useToast();

  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    avatar_url: user?.avatar_url || '',
    bio: user?.bio || '',
    skills: (user?.skills || []).join(', '),
  });
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notification_preferences || {
      in_app: true,
      email: false,
      task_assigned: true,
      deadline_approaching: true,
      task_completed: true,
      new_comment: true,
    }
  );
  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await api.put('/auth/me', {
        full_name: profile.full_name,
        avatar_url: profile.avatar_url || null,
        bio: profile.bio || null,
        skills: profile.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        notification_preferences: notifPrefs,
      });
      updateUser(data);
      toast('Profile and preferences saved!', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.new_password !== passwords.confirm_password) {
      return toast('New passwords do not match', 'error');
    }
    setSavingPw(true);
    try {
      await api.post('/auth/change-password', passwords);
      setPasswords({ current_password: '', new_password: '', confirm_password: '' });
      toast('Password updated successfully!', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const handleDeactivate = async () => {
    try {
      await api.delete('/auth/me');
      toast('Account deactivated', 'info');
      logout();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
          Settings & Profile
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, skills, appearance, notifications, and security
        </p>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="card-surface p-6 space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile.full_name} src={profile.avatar_url} size="xl" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="h-4 w-4 text-[#6257E8]" /> Profile Details
            </h2>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profile.full_name}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Avatar Image URL
            </label>
            <input
              type="url"
              value={profile.avatar_url}
              onChange={(e) => setProfile({ ...profile, avatar_url: e.target.value })}
              placeholder="https://..."
              className="input-field"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Skills (comma-separated — used by AI Task Assignment)
          </label>
          <input
            type="text"
            value={profile.skills}
            onChange={(e) => setProfile({ ...profile, skills: e.target.value })}
            placeholder="React, FastAPI, PostgreSQL, UI/UX, QA Testing"
            className="input-field"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Bio</label>
          <textarea
            rows={3}
            value={profile.bio}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
            placeholder="Tell your teammates what you specialize in..."
            className="input-field"
          />
        </div>

        {/* Theme & Notification Preferences */}
        <div className="pt-4 border-t border-[#E5E6F3] dark:border-[#2D3158] grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Theme Preference</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setThemePreference('light')}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold ${
                  theme === 'light'
                    ? 'border-[#6257E8] bg-[#F2F1FE] text-[#6257E8]'
                    : 'border-[#E5E6F3] dark:border-[#2D3158] text-slate-500'
                }`}
              >
                <Sun className="h-4 w-4" /> Light
              </button>
              <button
                type="button"
                onClick={() => setThemePreference('dark')}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold ${
                  theme === 'dark'
                    ? 'border-[#6257E8] bg-[#25284A] text-[#A78BFA]'
                    : 'border-[#E5E6F3] dark:border-[#2D3158] text-slate-500'
                }`}
              >
                <Moon className="h-4 w-4" /> Dark
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Notification Preferences</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                ['in_app', 'In-App Alerts'],
                ['task_assigned', 'Task Assigned'],
                ['task_completed', 'Task Completed'],
                ['new_comment', 'New Comments'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs[key])}
                    onChange={(e) => setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={savingProfile} className="btn-primary">
            <Save className="h-4 w-4" /> {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Security / Change Password */}
      <form onSubmit={handleChangePassword} className="card-surface p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#6257E8]" /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            required
            placeholder="Current password"
            value={passwords.current_password}
            onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
            className="input-field"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password"
            value={passwords.new_password}
            onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
            className="input-field"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Confirm new password"
            value={passwords.confirm_password}
            onChange={(e) => setPasswords({ ...passwords, confirm_password: e.target.value })}
            className="input-field"
          />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={savingPw} className="btn-secondary">
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>

      {/* Account Management */}
      <div className="card-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-red-200 dark:border-red-500/30">
        <div>
          <h2 className="text-base font-bold text-[#EF4444]">Account Management</h2>
          <p className="text-xs text-slate-500">Deactivating your account signs you out and disables access.</p>
        </div>
        <button type="button" onClick={() => setDeactivateOpen(true)} className="btn-danger">
          <Trash2 className="h-4 w-4" /> Deactivate Account
        </button>
      </div>

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={handleDeactivate}
        title="Deactivate Account"
        description="Are you sure you want to deactivate your TeamMate AI account?"
        confirmLabel="Deactivate"
      />
    </div>
  );
}
