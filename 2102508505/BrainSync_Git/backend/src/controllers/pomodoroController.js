import { db } from '../config/db.js';

export const getPomodoroState = (req, res) => {
  const { id: groupId } = req.params;

  let state = db.table('group_pomodoro_state').findOne((p) => p.group_id === groupId);

  if (!state) {
    state = db.table('group_pomodoro_state').insert({
      group_id: groupId,
      host_id: req.user.id,
      mode: 'study',
      duration_seconds: 1500, // 25 min default
      started_at: new Date().toISOString(),
      is_running: false,
      cycle_count: 1,
    });
  }

  // Calculate elapsed time if running
  let remainingSeconds = state.duration_seconds;
  if (state.is_running && state.started_at) {
    const elapsed = Math.floor((Date.now() - new Date(state.started_at).getTime()) / 1000);
    remainingSeconds = Math.max(0, state.duration_seconds - elapsed);

    // If timer expired naturally, transition cycle
    if (remainingSeconds === 0) {
      const nextMode = state.mode === 'study' ? 'break' : 'study';
      const nextDuration = nextMode === 'study' ? 1500 : 300; // 25 min study / 5 min break
      const nextCycles = nextMode === 'study' ? state.cycle_count + 1 : state.cycle_count;

      state = db.table('group_pomodoro_state').update(state.id, {
        mode: nextMode,
        duration_seconds: nextDuration,
        started_at: new Date().toISOString(),
        is_running: false,
        cycle_count: nextCycles,
      });
      remainingSeconds = nextDuration;
    }
  }

  const host = state.host_id ? db.table('users').findById(state.host_id) : null;

  res.status(200).json({
    success: true,
    pomodoro: {
      ...state,
      remaining_seconds: remainingSeconds,
      hostName: host?.full_name || 'Group Host',
    },
  });
};

export const updatePomodoroAction = (req, res) => {
  const { id: groupId } = req.params;
  const { action, duration_minutes } = req.body; // 'start', 'pause', 'reset', 'switch_mode'

  let state = db.table('group_pomodoro_state').findOne((p) => p.group_id === groupId);
  if (!state) {
    state = db.table('group_pomodoro_state').insert({
      group_id: groupId,
      host_id: req.user.id,
      mode: 'study',
      duration_seconds: 1500,
      started_at: new Date().toISOString(),
      is_running: false,
      cycle_count: 1,
    });
  }

  let updates = { host_id: req.user.id };

  if (action === 'start') {
    updates.is_running = true;
    updates.started_at = new Date().toISOString();
  } else if (action === 'pause') {
    // calculate remaining and lock it as new duration
    const elapsed = Math.floor((Date.now() - new Date(state.started_at).getTime()) / 1000);
    const remaining = Math.max(0, state.duration_seconds - elapsed);
    updates.is_running = false;
    updates.duration_seconds = remaining;
    updates.started_at = new Date().toISOString();
  } else if (action === 'reset') {
    updates.is_running = false;
    updates.duration_seconds = state.mode === 'study' ? 1500 : 300;
    updates.started_at = new Date().toISOString();
  } else if (action === 'switch_mode') {
    const nextMode = state.mode === 'study' ? 'break' : 'study';
    updates.mode = nextMode;
    updates.duration_seconds = nextMode === 'study' ? 1500 : 300;
    updates.is_running = false;
    updates.started_at = new Date().toISOString();
  }

  if (duration_minutes && !isNaN(duration_minutes)) {
    updates.duration_seconds = Number(duration_minutes) * 60;
  }

  const updatedState = db.table('group_pomodoro_state').update(state.id, updates);

  res.status(200).json({
    success: true,
    message: `Timer ${action}ed!`,
    pomodoro: {
      ...updatedState,
      remaining_seconds: updatedState.duration_seconds,
      hostName: req.user.full_name,
    },
  });
};

export default {
  getPomodoroState,
  updatePomodoroAction,
};
