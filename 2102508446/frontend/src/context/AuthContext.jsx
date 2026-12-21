// src/context/AuthContext.jsx
// MIGRATED: Uses Supabase Auth instead of Flask JWT

import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase.js';
import toast from 'react-hot-toast';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Initial session check
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserProfile(session.user);
      } else {
        setLoading(false);
      }
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        await loadUserProfile(session.user);
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
      } else if (event === 'TOKEN_REFRESHED' && session?.user) {
        // Session refreshed silently — keep user set
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function loadUserProfile(authUser) {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      setUser({
        id: authUser.id,
        email: authUser.email,
        username: profile?.username || authUser.email?.split('@')[0] || 'User',
        full_name: profile?.full_name || profile?.username || authUser.email?.split('@')[0] || 'User',
        created_at: authUser.created_at,
      });
    } catch {
      // Profile not yet created (trigger may not have run) — use auth user data
      setUser({
        id: authUser.id,
        email: authUser.email,
        username: authUser.email?.split('@')[0] || 'User',
        full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
        created_at: authUser.created_at,
      });
    } finally {
      setLoading(false);
    }
  }

  const login = async (identifier, password) => {
    try {
      const cleanIdentifier = identifier ? identifier.trim() : '';
      if (!cleanIdentifier || !password) {
        toast.error('Please enter both your email/username and password.');
        return false;
      }

      let email = cleanIdentifier;

      // If identifier doesn't look like an email, resolve username to email via RPC
      if (!cleanIdentifier.includes('@')) {
        if (cleanIdentifier.toLowerCase() === 'demo') {
          email = 'demo@deadlineai.dev';
        } else {
          const { data: emailFromRpc, error: rpcError } = await supabase.rpc('get_email_by_username', {
            p_username: cleanIdentifier.toLowerCase(),
          });

          if (!rpcError && emailFromRpc) {
            email = emailFromRpc;
          } else {
            // Fallback direct profile query
            const { data: profile } = await supabase
              .from('profiles')
              .select('email')
              .ilike('username', cleanIdentifier)
              .maybeSingle();

            if (profile?.email) {
              email = profile.email;
            } else {
              toast.error('Username not found. Please sign in with your email address.');
              return false;
            }
          }
        }
      }

      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        const msg = error.message?.toLowerCase() || '';
        if (msg.includes('email not confirmed')) {
          toast.error(
            'Your email has not been verified yet. Please check your inbox or spam folder for the verification link.',
            { duration: 6000 }
          );
        } else if (msg.includes('invalid login credentials')) {
          toast.error('Invalid email or password. Please verify your credentials.');
        } else {
          toast.error(error.message || 'Login failed. Please check your credentials.');
        }
        return false;
      }

      toast.success('Welcome back!');
      return true;
    } catch (err) {
      toast.error('Login failed. Please try again.');
      return false;
    }
  };

  const register = async (username, email, password, full_name) => {
    try {
      const cleanUsername = username ? username.trim().toLowerCase() : '';
      const cleanEmail = email ? email.trim().toLowerCase() : '';
      const cleanFullName = full_name?.trim() || cleanUsername;

      if (!cleanUsername || !cleanEmail || !password) {
        toast.error('Please fill in all required fields.');
        return { success: false };
      }

      // Check if username is already taken via SECURITY DEFINER RPC
      try {
        const { data: isAvailable, error: rpcError } = await supabase.rpc('check_username_available', {
          p_username: cleanUsername,
        });
        if (!rpcError && isAvailable === false) {
          toast.error(`The username "${cleanUsername}" is already taken. Please choose another.`);
          return { success: false, reason: 'username_taken' };
        }
      } catch {
        // Non-blocking: database constraint will still protect uniqueness
      }

      const redirectUrl = `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            full_name: cleanFullName,
          },
          emailRedirectTo: redirectUrl,
        },
      });

      if (error) {
        const msg = error.message?.toLowerCase() || '';
        if (msg.includes('already registered') || msg.includes('user already exists')) {
          toast.error('An account with this email address already exists. Please sign in instead.');
        } else if (msg.includes('rate limit')) {
          toast.error('Too many sign-up attempts. Please wait a few minutes before trying again.');
        } else {
          toast.error(error.message || 'Registration failed.');
        }
        return { success: false, error: error.message };
      }

      if (data.user && !data.session) {
        // Attempt immediate auto-login so user lands straight on dashboard
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (!signInError && signInData?.session) {
          toast.success('Account created! Welcome to DeadlineAI.');
          return { success: true, needsConfirmation: false };
        }

        // Fallback: If project setting still requires email confirmation and didn't auto-confirm
        return { success: true, needsConfirmation: true, email: cleanEmail };
      }

      toast.success('Account created! Welcome to DeadlineAI.');
      return { success: true, needsConfirmation: false };
    } catch (err) {
      toast.error('Registration failed. Please try again.');
      return { success: false, error: err.message };
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    toast.success('Logged out successfully');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
