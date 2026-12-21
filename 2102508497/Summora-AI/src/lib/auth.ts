import { supabase } from './supabase';
import type { User } from '@supabase/supabase-js';

export const getCurrentUser = async (): Promise<User | null> => {
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    console.error('Failed to get user:', error.message);
    return null;
  }
  return data.user ?? null;
};

export const signOut = async (): Promise<void> => {
  const { error } = await supabase.auth.signOut();
  if (error) console.error('Sign out error:', error.message);
};
