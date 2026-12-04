import React, { useState, useEffect, useRef } from 'react';
import { Send, Trash2, Paperclip, MessageSquare } from 'lucide-react';
import api from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';

export const ChatWindow = ({ groupId }) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  const fetchMessages = async () => {
    try {
      const { data } = await api.get(`/groups/${groupId}/messages`);
      if (data.success) {
        setMessages(data.messages || []);
      }
    } catch (err) {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 3000); // Poll live chat every 3 seconds
    return () => clearInterval(interval);
  }, [groupId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;

    const messageText = text.trim();
    setText('');
    setSending(true);

    try {
      const { data } = await api.post(`/groups/${groupId}/messages`, {
        message: messageText,
      });
      if (data.success) {
        setMessages((prev) => [...prev, data.message]);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to send message.'));
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId) => {
    try {
      await api.delete(`/groups/${groupId}/messages/${messageId}`);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, isDeleted: true, message: 'This message was deleted' } : m
        )
      );
      toast.success('Message deleted.');
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to delete message.'));
    }
  };

  return (
    <div className="flex flex-col h-[650px] bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-slate-800">Live Group Discussion</span>
        </div>
        <span className="text-[11px] font-medium text-slate-400">Updates live automatically</span>
      </div>

      {/* Message List */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {loading ? (
          <div className="text-center py-12 text-xs text-slate-400">Loading messages...</div>
        ) : messages.length === 0 ? (
          <div className="text-center py-20 text-slate-400 space-y-2">
            <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-semibold">No messages yet in this study room.</p>
            <p className="text-[11px]">Say hi to start the conversation!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 group ${msg.isMe ? 'flex-row-reverse' : ''}`}
            >
              <img
                src={msg.senderAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${msg.senderName}`}
                alt=""
                className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5 border border-slate-200"
              />

              <div className={`max-w-[80%] sm:max-w-md ${msg.isMe ? 'items-end' : 'items-start'}`}>
                <div className={`flex items-center gap-2 mb-1 ${msg.isMe ? 'justify-end' : ''}`}>
                  <span className="text-[11px] font-bold text-slate-700">{typeof msg.senderName === 'object' ? msg.senderName?.message || 'Member' : (msg.senderName || 'Member')}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {msg.isMe && !msg.isDeleted && (
                    <button
                      onClick={() => handleDelete(msg.id)}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 transition-opacity p-0.5"
                      title="Delete message"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div
                  className={`px-4 py-2.5 rounded-2xl text-xs leading-relaxed ${
                    msg.isDeleted
                      ? 'bg-slate-100 text-slate-400 italic rounded-tl-sm'
                      : msg.isMe
                      ? 'bg-indigo-600 text-white rounded-tr-sm shadow-xs'
                      : 'bg-slate-100 text-slate-800 rounded-tl-sm'
                  }`}
                >
                  {typeof msg.message === 'object' ? msg.message?.message || '' : (msg.message || '')}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSend} className="p-3 border-t border-slate-100 bg-white flex items-center gap-2">
        <input
          type="text"
          placeholder="Ask a question, share doubt or paste code snippet..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 text-xs px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          title="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

export default ChatWindow;
