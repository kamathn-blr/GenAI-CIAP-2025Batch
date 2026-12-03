// src/services/studyPlanService.js
// Study Plan & Study Session CRUD via Supabase

import supabase from '../lib/supabase.js';

export async function getStudyPlans() {
  const { data, error } = await supabase
    .from('study_plans')
    .select('*, sessions:study_sessions(*)')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function deleteStudyPlan(planId) {
  const { error } = await supabase.from('study_plans').delete().eq('id', planId);
  if (error) throw error;
}

export async function toggleStudySession(sessionId) {
  const { data: existing, error: fetchError } = await supabase
    .from('study_sessions')
    .select('is_completed')
    .eq('id', sessionId)
    .single();

  if (fetchError) throw fetchError;

  const { data, error } = await supabase
    .from('study_sessions')
    .update({ is_completed: !existing.is_completed })
    .eq('id', sessionId)
    .select()
    .single();

  if (error) throw error;
  return data;
}
