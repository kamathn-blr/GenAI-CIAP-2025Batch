import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Menu,
  Plus,
  Sun,
  Moon,
  Sparkles,
  Home,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useFitness } from '../context/FitnessContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import { ChatMessage } from '../components/chat/ChatMessage';
import { ConversationSidebar } from '../components/chat/ConversationSidebar';

const LAST_CONV_KEY = 'myfitsync_last_conversation_id';

const QUICK_PROMPTS = [
  'How am I doing?',
  'Plan a leg workout',
  '3 boiled eggs & 100g oats calories',
  'What is my BMI and daily target?',
  'Should I train hard if sore?',
  'High-protein meal ideas',
];

const readStorage = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStorage = (key, value) => {
  try {
    if (value == null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
};

export const ChatPage = () => {
  const { user, refreshDashboard } = useFitness();
  const { theme, toggleTheme } = useTheme();

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [creatingChat, setCreatingChat] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const loadConversationDetail = useCallback(async (convId) => {
    if (!convId) {
      setMessages([]);
      return;
    }
    try {
      const detail = await api.getCoachConversation(convId);
      setActiveConversationId(detail.id);
      writeStorage(LAST_CONV_KEY, detail.id);
      setMessages(
        (detail.messages || []).map((m) => ({
          id: m.id,
          sender: m.role,
          role: m.role,
          reply: m.content,
          text: m.content,
        }))
      );
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err.message || 'Could not load conversation messages.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setIsLoadingHistory(true);
      try {
        const list = await api.listCoachConversations();
        if (!active) return;
        const safeList = Array.isArray(list) ? list : [];
        setConversations(safeList);

        const savedId = readStorage(LAST_CONV_KEY);
        const target =
          safeList.find((c) => c.id === savedId) || (safeList.length > 0 ? safeList[0] : null);

        if (target) {
          await loadConversationDetail(target.id);
        } else {
          writeStorage(LAST_CONV_KEY, null);
          setActiveConversationId(null);
          setMessages([]);
        }
      } catch {
        if (!active) return;
        setConversations([]);
      } finally {
        if (active) setIsLoadingHistory(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [loadConversationDetail]);

  const handleSelectConversation = async (convId) => {
    setIsDrawerOpen(false);
    await loadConversationDetail(convId);
  };

  const handleNewChat = async () => {
    if (creatingChat) return;
    setCreatingChat(true);
    setErrorBanner(null);
    try {
      const created = await api.createCoachConversation();
      setConversations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setActiveConversationId(created.id);
      writeStorage(LAST_CONV_KEY, created.id);
      setMessages([]);
      setIsDrawerOpen(false);
    } catch (err) {
      setErrorBanner(err.message || 'Unable to create new chat.');
    } finally {
      setCreatingChat(false);
    }
  };

  const handleRenameConversation = async (convId, newTitle) => {
    try {
      const updated = await api.renameCoachConversation(convId, newTitle);
      setConversations((prev) => prev.map((c) => (c.id === convId ? updated : c)));
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err.message || 'Failed to rename conversation.');
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await api.deleteCoachConversation(convId);
      let nextActiveId = null;
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== convId);
        if (activeConversationId === convId) {
          nextActiveId = remaining.length > 0 ? remaining[0].id : null;
        } else {
          nextActiveId = activeConversationId;
        }
        return remaining;
      });
      if (activeConversationId === convId) {
        if (nextActiveId) {
          await loadConversationDetail(nextActiveId);
        } else {
          setActiveConversationId(null);
          setMessages([]);
          writeStorage(LAST_CONV_KEY, null);
        }
      }
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err.message || 'Failed to delete conversation.');
    }
  };

  const handleSendMessage = async (textToSend) => {
    const raw = typeof textToSend === 'string' ? textToSend : inputValue;
    const text = raw.trim();
    if (!text || isLoading) return;

    setErrorBanner(null);
    const tempUserId = `temp-user-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, sender: 'user', role: 'user', text },
    ]);
    if (typeof textToSend !== 'string') {
      setInputValue('');
    }
    setIsLoading(true);

    try {
      let convId = activeConversationId;
      if (!convId) {
        const created = await api.createCoachConversation();
        convId = created.id;
        setActiveConversationId(convId);
        writeStorage(LAST_CONV_KEY, convId);
        setConversations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      }

      const res = await api.sendCoachMessage(convId, text, user?.timezone);

      const updatedConv = res.conversation;
      if (updatedConv) {
        setConversations((prev) => [
          updatedConv,
          ...prev.filter((c) => c.id !== updatedConv.id),
        ]);
      }

      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempUserId);
        return [
          ...withoutTemp,
          {
            id: res.user_message?.id || tempUserId,
            sender: 'user',
            role: 'user',
            text: res.user_message?.content || text,
          },
          {
            id: res.assistant_message?.id || `bot-${Date.now()}`,
            sender: 'assistant',
            role: 'assistant',
            reply: res.assistant_message?.content || res.reply || '',
          },
        ];
      });

      if (res.profile_updated && Object.keys(res.profile_updated).length > 0) {
        refreshDashboard?.();
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setInputValue(text);
      setErrorBanner(err.message || 'Unable to reach AI Coach right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const activeConv = conversations.find((c) => c.id === activeConversationId);
  const activeTitle = activeConv?.title || 'MyFitSync AI Coach';

  return (
    <div
      className={`${theme === 'dark' ? 'dark' : ''} flex h-full w-full max-w-full overflow-hidden bg-[#F6FAF7] dark:bg-[#0F1714] text-[#263D32] dark:text-[#E7F0EA]`}
    >
      {/* Desktop Persistent Sidebar */}
      <aside
        aria-label="Desktop Conversations Sidebar"
        className="hidden md:flex md:w-72 shrink-0 flex-col border-r border-[#E5EDE7] dark:border-[#243830]"
      >
        <ConversationSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onNewChat={handleNewChat}
          onRenameConversation={handleRenameConversation}
          onDeleteConversation={handleDeleteConversation}
          creatingChat={creatingChat}
        />
      </aside>

      {/* Mobile Left Conversation Drawer (closes on tap outside) */}
      {isDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Conversations drawer"
        >
          <div className="relative z-10 h-full w-72 max-w-[82vw] shrink-0 shadow-2xl border-r border-[#E5EDE7] dark:border-[#243830]">
            <ConversationSidebar
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={handleSelectConversation}
              onNewChat={handleNewChat}
              onRenameConversation={handleRenameConversation}
              onDeleteConversation={handleDeleteConversation}
              onCloseMobile={() => setIsDrawerOpen(false)}
              creatingChat={creatingChat}
              isMobileDrawer
            />
          </div>
          <div
            data-testid="drawer-backdrop"
            onClick={() => setIsDrawerOpen(false)}
            className="flex-1 h-full bg-black/45"
          />
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex min-w-0 flex-1 flex-col h-full">
        {/* Compact <=56px Header */}
        <header className="h-14 max-h-14 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 border-b border-[#E5EDE7] dark:border-[#243830] bg-white/95 dark:bg-[#131E19]/95 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              aria-label="Open conversations"
              className="md:hidden flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#263D32] dark:text-[#E7F0EA] hover:bg-[#EDF5EF] dark:hover:bg-[#1E352B]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-[#263D32] dark:text-[#E7F0EA]">
                {activeTitle}
              </h1>
              <p className="truncate text-[11px] text-[#77847C] dark:text-[#9CB0A4]">
                Personal Coach • {user?.name || 'Athlete'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              disabled={creatingChat}
              aria-label="Header New chat"
              title="New chat"
              className="md:hidden flex h-11 w-11 items-center justify-center rounded-xl text-[#6BA985] hover:bg-[#EDF5EF] dark:hover:bg-[#1E352B]"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#77847C] dark:text-[#9CB0A4] hover:bg-[#EDF5EF] dark:hover:bg-[#1E352B] hover:text-[#263D32] dark:hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <Link
              to="/dashboard"
              aria-label="Back to Dashboard"
              title="Dashboard"
              className="md:hidden flex h-11 w-11 items-center justify-center rounded-xl text-[#77847C] dark:text-[#9CB0A4] hover:bg-[#EDF5EF] dark:hover:bg-[#1E352B]"
            >
              <Home className="h-5 w-5" />
            </Link>
          </div>
        </header>

        {/* Scrollable Messages Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-5 py-4 space-y-2">
          {errorBanner && (
            <div
              role="alert"
              className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="break-words">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="shrink-0 font-bold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {isLoadingHistory ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#77847C] dark:text-[#9CB0A4]">
              <RefreshCw className="h-4 w-4 animate-spin mr-2 text-[#6BA985]" />
              Loading your coach conversations...
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DCEFE3] dark:bg-[#1E352B] text-[#6BA985] border border-[#A8D5B5]/40 dark:border-[#2E4D40]">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="space-y-1.5 px-2">
                <h2 className="text-base font-bold text-[#263D32] dark:text-[#E7F0EA]">
                  Hi {user?.name || 'Athlete'}, ready to train smarter?
                </h2>
                <p className="text-xs leading-relaxed text-[#77847C] dark:text-[#9CB0A4]">
                  I tailor nutrition estimates, workout plans, recovery checks, and progress insights directly to your profile and recent logs.
                </p>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl">
              {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} onSelectChip={(val) => setInputValue(val)} />
              ))}
            </div>
          )}

          {isLoading && (
            <div data-testid="typing-indicator" className="mx-auto max-w-3xl flex justify-start mb-3">
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-[#E5EDE7] dark:border-[#243830] bg-white dark:bg-[#16221D] px-4 py-2.5 text-xs text-[#77847C] dark:text-[#9CB0A4] shadow-sm">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6BA985] animate-bounce [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6BA985] animate-bounce [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6BA985] animate-bounce" />
                </span>
                <span className="font-medium">Coach is thinking...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Wrapping Quick Prompt Chips */}
        <div className="shrink-0 border-t border-[#E5EDE7]/70 dark:border-[#243830]/70 bg-[#F6FAF7]/90 dark:bg-[#0F1714]/90 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSendMessage(prompt)}
                disabled={isLoading}
                className="rounded-full border border-[#A8D5B5]/60 dark:border-[#2E4D40] bg-white dark:bg-[#16221D] px-3 py-1.5 text-left text-xs font-semibold text-[#263D32] dark:text-[#DCEFE3] hover:bg-[#DCEFE3] dark:hover:bg-[#1E352B] transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Pinned Bottom Composer Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="shrink-0 border-t border-[#E5EDE7] dark:border-[#243830] bg-white dark:bg-[#131E19] px-3 py-2.5"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
              placeholder="Ask your coach or type your workout, meal, or recovery..."
              aria-label="Message input"
              className="min-w-0 flex-1 rounded-xl border border-[#E5EDE7] dark:border-[#243830] bg-[#F6FAF7] dark:bg-[#0F1714] px-3.5 min-h-[44px] text-base sm:text-sm text-[#263D32] dark:text-[#E7F0EA] placeholder:text-[#77847C] dark:placeholder:text-[#7A9184] focus:border-[#6BA985] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Send Message"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#6BA985] hover:bg-[#5A9473] text-white px-3.5 shadow-sm transition-colors disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
