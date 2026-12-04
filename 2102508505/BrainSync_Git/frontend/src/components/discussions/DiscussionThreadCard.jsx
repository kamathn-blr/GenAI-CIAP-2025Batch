import React, { useState } from 'react';
import { CheckCircle2, MessageSquare, Send, Check } from 'lucide-react';
import api from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import toast from 'react-hot-toast';
import Badge from '../common/Badge';

export const DiscussionThreadCard = ({ discussion, currentUserId, onRefresh }) => {
  const [expanded, setExpanded] = useState(false);
  const [replies, setReplies] = useState(discussion.replies || []);
  const [replyText, setReplyText] = useState('');
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [submittingReply, setSubmittingReply] = useState(false);

  const fetchFullThread = async () => {
    setLoadingReplies(true);
    try {
      const { data } = await api.get(`/discussions/${discussion.id}`);
      if (data.success) {
        setReplies(data.discussion.replies || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load thread replies.'));
    } finally {
      setLoadingReplies(false);
    }
  };

  const toggleExpand = () => {
    if (!expanded) {
      fetchFullThread();
    }
    setExpanded(!expanded);
  };

  const handlePostReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || submittingReply) return;

    setSubmittingReply(true);
    try {
      const { data } = await api.post(`/discussions/${discussion.id}/replies`, {
        content: replyText.trim(),
      });
      if (data.success) {
        setReplies((prev) => [...prev, data.reply]);
        setReplyText('');
        toast.success('Reply submitted!');
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to post reply.'));
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleAcceptSolution = async (replyId) => {
    try {
      const { data } = await api.patch(`/discussions/${discussion.id}/accept-reply/${replyId}`);
      if (data.success) {
        toast.success('Marked as accepted solution!');
        fetchFullThread();
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to accept solution.'));
    }
  };

  const safeAuthorName = typeof discussion.authorName === 'object' ? discussion.authorName?.message || 'Classmate' : (discussion.authorName || 'Classmate');
  const safeTitle = typeof discussion.title === 'object' ? discussion.title?.message || '' : (discussion.title || '');
  const safeContent = typeof discussion.content === 'object' ? discussion.content?.message || '' : (discussion.content || '');

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs transition-all space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <img
            src={discussion.authorAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${safeAuthorName}`}
            alt=""
            className="w-8 h-8 rounded-full object-cover border border-slate-200"
          />
          <div>
            <h4 className="text-xs font-bold text-slate-800">{safeAuthorName}</h4>
            <span className="text-[10px] text-slate-400">
              {new Date(discussion.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </div>

        {discussion.is_resolved ? (
          <Badge variant="success" className="flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Solved
          </Badge>
        ) : (
          <Badge variant="warning">Open Discussion</Badge>
        )}
      </div>

      {/* Title & Body */}
      <div>
        <h3 className="text-base font-bold text-slate-900 mb-1.5">{safeTitle}</h3>
        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
          {safeContent}
        </p>
      </div>

      {/* Footer & Toggle */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
        <button
          onClick={toggleExpand}
          className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>
            {expanded ? 'Hide answers' : `View answers (${discussion.replyCount || replies.length})`}
          </span>
        </button>
      </div>

      {/* Expanded Answers Section */}
      {expanded && (
        <div className="pt-3 border-t border-slate-100 space-y-4">
          <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Answers & Solutions ({replies.length})
          </h5>

          {loadingReplies ? (
            <div className="text-center py-4 text-xs text-slate-400">Loading replies...</div>
          ) : replies.length === 0 ? (
            <div className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-xl text-center">
              No replies yet. Be the first to answer this question!
            </div>
          ) : (
            <div className="space-y-3">
              {replies.map((reply) => {
                const isAccepted = discussion.accepted_reply_id === reply.id || reply.isAccepted;
                const canAccept = (discussion.author_id === currentUserId || discussion.isAuthor) && !isAccepted;
                const safeReplyAuthor = typeof reply.authorName === 'object' ? reply.authorName?.message || 'Classmate' : (reply.authorName || 'Classmate');
                const safeReplyContent = typeof reply.content === 'object' ? reply.content?.message || '' : (reply.content || '');

                return (
                  <div
                    key={reply.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isAccepted
                        ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-300'
                        : 'bg-slate-50/60 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={reply.authorAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${safeReplyAuthor}`}
                          alt=""
                          className="w-6 h-6 rounded-full border border-slate-200"
                        />
                        <span className="text-xs font-bold text-slate-800">{safeReplyAuthor}</span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(reply.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      {isAccepted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" /> Accepted Solution
                        </span>
                      )}

                      {canAccept && (
                        <button
                          onClick={() => handleAcceptSolution(reply.id)}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-100/70 hover:bg-emerald-200/70 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Mark as Solution
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {safeReplyContent}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Reply Form */}
          <form onSubmit={handlePostReply} className="flex items-start gap-2 pt-2">
            <textarea
              rows={2}
              required
              placeholder="Write a helpful answer or solution..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none bg-slate-50 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!replyText.trim() || submittingReply}
              className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors disabled:opacity-40"
              title="Post answer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default DiscussionThreadCard;
