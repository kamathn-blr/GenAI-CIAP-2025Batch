import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  MessageSquare,
  Pencil,
  Trash2,
  Check,
  X,
  LayoutDashboard,
  Dumbbell,
  Utensils,
  Moon,
  Settings,
} from 'lucide-react';

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/nutrition', label: 'Nutrition', icon: Utensils },
  { to: '/recovery', label: 'Recovery', icon: Moon },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const ConversationSidebar = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onCloseMobile,
  creatingChat = false,
  isMobileDrawer = false,
}) => {
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const startEdit = (e, conv) => {
    e.stopPropagation();
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const cancelEdit = (e) => {
    e.stopPropagation();
    setEditingId(null);
    setEditTitle('');
  };

  const submitEdit = async (e, convId) => {
    e.preventDefault();
    e.stopPropagation();
    const cleaned = editTitle.trim();
    if (!cleaned) return;
    await onRenameConversation(convId, cleaned);
    setEditingId(null);
    setEditTitle('');
  };

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#131E19] text-[#263D32] dark:text-[#E7F0EA]">
      {/* Top Action Header */}
      <div className="flex items-center justify-between gap-2 p-3 border-b border-[#E5EDE7] dark:border-[#243830]">
        <button
          type="button"
          onClick={onNewChat}
          disabled={creatingChat}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#6BA985] hover:bg-[#5A9473] text-white px-3.5 min-h-[44px] text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close drawer"
            className="flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-[#E5EDE7] dark:border-[#243830] text-[#77847C] dark:text-[#9CB0A4] hover:text-[#263D32] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#77847C] dark:text-[#9CB0A4]">
            No conversations yet. Start a new chat or send a message below.
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isEditing = editingId === conv.id;
            const isConfirmingDelete = confirmDeleteId === conv.id;

            return (
              <div
                key={conv.id}
                className={`group rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-[#DCEFE3]/80 dark:bg-[#1E352B] border-[#A8D5B5] dark:border-[#365C4B]'
                    : 'border-transparent hover:bg-[#EDF5EF] dark:hover:bg-[#192922]'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => submitEdit(e, conv.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-1.5 p-2"
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={120}
                      autoFocus
                      aria-label="Edit conversation title"
                      className="min-w-0 flex-1 rounded-lg border border-[#A8D5B5] dark:border-[#365C4B] bg-white dark:bg-[#0F1714] px-2.5 py-1.5 text-xs font-medium text-[#263D32] dark:text-[#E7F0EA] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save title"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#6BA985] text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Cancel rename"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5EDE7] dark:border-[#243830] text-[#77847C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : isConfirmingDelete ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between gap-2 p-2.5 text-xs"
                  >
                    <span className="font-semibold text-red-700 dark:text-red-300 truncate">
                      Delete this chat?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await onDeleteConversation(conv.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 font-bold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg border border-[#E5EDE7] dark:border-[#243830] px-2 py-1 text-[#77847C] dark:text-[#9CB0A4]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 mt-0.5 text-[#6BA985]" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#263D32] dark:text-[#E7F0EA]">
                          {conv.title}
                        </p>
                        {conv.preview ? (
                          <p className="truncate text-[11px] text-[#77847C] dark:text-[#9CB0A4] mt-0.5">
                            {conv.preview}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => startEdit(e, conv)}
                        aria-label={`Rename ${conv.title}`}
                        title="Rename"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#77847C] dark:text-[#9CB0A4] hover:bg-white/70 dark:hover:bg-[#243830] hover:text-[#263D32] dark:hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(null);
                          setConfirmDeleteId(conv.id);
                        }}
                        aria-label={`Delete ${conv.title}`}
                        title="Delete"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#77847C] dark:text-[#9CB0A4] hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Mobile App Navigation Links inside Drawer */}
      {isMobileDrawer && (
        <div className="border-t border-[#E5EDE7] dark:border-[#243830] p-2">
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#77847C] dark:text-[#9CB0A4]">
            App Navigation
          </p>
          <div className="grid grid-cols-3 gap-1">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onCloseMobile}
                  className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-semibold text-[#77847C] dark:text-[#9CB0A4] hover:bg-[#EDF5EF] dark:hover:bg-[#192922] hover:text-[#263D32] dark:hover:text-white"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#6BA985]" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
