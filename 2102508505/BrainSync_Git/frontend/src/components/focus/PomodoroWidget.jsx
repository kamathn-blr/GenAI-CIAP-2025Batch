import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, Coffee, BookOpen, Flame, BellRing } from 'lucide-react';
import api from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import toast from 'react-hot-toast';

export const PomodoroWidget = ({ groupId, initialData }) => {
  const [timerState, setTimerState] = useState(initialData || {
    mode: 'study',
    duration_seconds: 1500,
    remaining_seconds: 1500,
    is_running: false,
    cycle_count: 1,
  });
  const [localSeconds, setLocalSeconds] = useState(timerState.remaining_seconds || 1500);

  const fetchState = async () => {
    if (!groupId) return;
    try {
      const { data } = await api.get(`/groups/${groupId}/pomodoro`);
      if (data && data.success && data.pomodoro) {
        setTimerState(data.pomodoro);
        setLocalSeconds(data.pomodoro.remaining_seconds);
      }
    } catch (err) {
      // silent
    }
  };

  useEffect(() => {
    fetchState();
    const interval = setInterval(fetchState, 5000); // Poll sync every 5s
    return () => clearInterval(interval);
  }, [groupId]);

  // Local tick countdown if running
  useEffect(() => {
    let timer = null;
    if (timerState.is_running && localSeconds > 0) {
      timer = setInterval(() => {
        setLocalSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            playChime();
            fetchState();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [timerState.is_running, localSeconds]);

  const playChime = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (e) {
      // audio context not allowed without interaction
    }
  };

  const handleAction = async (action) => {
    if (!groupId) return;
    try {
      const { data } = await api.post(`/groups/${groupId}/pomodoro/action`, { action });
      if (data && data.success && data.pomodoro) {
        setTimerState(data.pomodoro);
        setLocalSeconds(data.pomodoro.remaining_seconds);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to update timer.'));
    }
  };

  const formatTime = (secs) => {
    const totalSecs = typeof secs === 'number' && !isNaN(secs) ? secs : 1500;
    const mins = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isStudy = timerState.mode === 'study';

  const safeCycle =
    typeof timerState.cycle_count === 'number'
      ? timerState.cycle_count
      : 1;

  const safeHostName =
    typeof timerState.hostName === 'object' && timerState.hostName !== null
      ? timerState.hostName.message || timerState.hostName.code || 'Host'
      : timerState.hostName;

  return (
    <div className="bg-gradient-to-b from-white to-slate-50/70 rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm flex flex-col items-center text-center max-w-md mx-auto">
      {/* Mode Badge & Cycles */}
      <div className="flex items-center justify-between w-full mb-6">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
            isStudy
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {isStudy ? <BookOpen className="w-3.5 h-3.5" /> : <Coffee className="w-3.5 h-3.5" />}
          {isStudy ? 'Deep Study Interval' : 'Rest & Recharge Break'}
        </span>

        <span className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
          <Flame className="w-3.5 h-3.5 fill-current" /> Cycle {safeCycle}
        </span>
      </div>

      {/* Main Countdown Digits */}
      <div className="my-2">
        <div className="font-mono text-6xl sm:text-7xl font-black text-slate-900 tracking-tight select-none">
          {formatTime(localSeconds)}
        </div>
        <p className="text-xs text-slate-400 font-medium mt-2">
          {timerState.is_running ? 'Timer synchronized live with group' : 'Ready to focus with your study group'}
        </p>
      </div>

      {/* Control Actions */}
      <div className="flex items-center gap-3 mt-6">
        {timerState.is_running ? (
          <button
            onClick={() => handleAction('pause')}
            className="flex items-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-2xl shadow-md shadow-amber-200 transition-all text-sm cursor-pointer"
          >
            <Pause className="w-4 h-4 fill-current" /> Pause Session
          </button>
        ) : (
          <button
            onClick={() => handleAction('start')}
            className="flex items-center gap-2 px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-indigo-200 transition-all text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" /> Start Focus
          </button>
        )}

        <button
          onClick={() => handleAction('reset')}
          className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl transition-colors cursor-pointer"
          title="Reset timer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          onClick={() => handleAction('switch_mode')}
          className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition-colors cursor-pointer"
          title="Switch between study and break"
        >
          Switch to {isStudy ? 'Break' : 'Study'}
        </button>
      </div>

      {safeHostName && (
        <p className="text-[11px] text-slate-400 mt-6">
          Controlled by session host: <span className="font-semibold text-slate-600">{safeHostName}</span>
        </p>
      )}
    </div>
  );
};

export default PomodoroWidget;
