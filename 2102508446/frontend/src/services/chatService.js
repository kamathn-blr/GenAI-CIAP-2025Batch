// src/services/chatService.js
// Chat history via Supabase (AI messages handled by Edge Function)

import supabase from '../lib/supabase.js';

export async function getChatHistory() {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function clearChatHistory() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase
    .from('chat_messages')
    .delete()
    .eq('user_id', user.id);

  if (error) throw error;
}
