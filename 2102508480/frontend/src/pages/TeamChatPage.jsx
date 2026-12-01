import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  Hash,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneCall,
  PhoneOff,
  Pin,
  PinOff,
  Reply,
  Send,
  Smile,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTeamCall } from '../context/TeamCallContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';
import Avatar from '../components/common/Avatar';
import EmptyState from '../components/common/EmptyState';
import { EmojiPickerPopover, GifPickerPopover } from '../components/chat/EmojiGifPickers';
import { formatDateTime } from '../utils/format';

function getAdaptiveGridClass(count, isFullscreen) {
  if (count <= 1) {
    return isFullscreen ? 'grid-cols-1 max-w-4xl mx-auto w-full h-full' : 'grid-cols-1 max-w-2xl mx-auto w-full';
  }
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
  if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
  if (count <= 6) return 'grid-cols-2 md:grid-cols-3';
  return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';
}

function VideoTile({
  stream,
  name,
  avatarUrl,
  muted = false,
  audioOn = true,
  videoOn = true,
  isSelf = false,
  connectionState = 'connected',
  isPinned = false,
  onTogglePin,
  compact = false,
}) {
  const videoRef = useRef(null);
  const hasVideoTracks = Boolean(stream && stream.getVideoTracks().some((t) => t.enabled));
  const showVideo = Boolean(stream && hasVideoTracks && videoOn);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.play().catch(() => {});
  }, [stream, showVideo]);

  return (
    <div
      className={`group relative flex flex-col items-center justify-center rounded-2xl border bg-[#15162B] overflow-hidden w-full h-full ${
        isPinned ? 'border-[#8B7CF6] ring-2 ring-[#6257E8]/50' : 'border-[#2D3158]'
      } ${compact ? 'min-h-[120px] aspect-video' : 'min-h-[190px] aspect-video'}`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={showVideo ? `h-full w-full object-cover ${isSelf ? '-scale-x-100' : ''}` : 'hidden'}
      />

      {!showVideo && (
        <div className="flex flex-col items-center gap-2 p-3">
          <Avatar name={name} src={avatarUrl} size={compact ? 'md' : 'xl'} />
          <span className="text-xs font-semibold text-white">{name}</span>
        </div>
      )}

      {!isSelf && connectionState && connectionState !== 'connected' && (
        <span className="absolute top-2.5 left-2.5 rounded-full bg-amber-500/80 px-2 py-0.5 text-[10px] font-semibold text-white">
          {connectionState === 'failed' ? 'Firewall blocked' : 'Connecting...'}
        </span>
      )}

      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className={`absolute top-2.5 right-2.5 rounded-lg p-1.5 text-white backdrop-blur-sm transition-opacity ${
            isPinned ? 'bg-[#6257E8] opacity-100' : 'bg-black/55 opacity-0 group-hover:opacity-100 hover:bg-black/75'
          }`}
          title={isPinned ? 'Unpin participant' : 'Spotlight / Pin participant'}
        >
          {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </button>
      )}

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span className="truncate rounded-lg bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
          {isSelf ? `${name} (You)` : name}
        </span>
        <span className="rounded-lg bg-black/55 p-1.5 text-white backdrop-blur-sm shrink-0">
          {audioOn ? <Mic className="h-3.5 w-3.5 text-[#22C55E]" /> : <MicOff className="h-3.5 w-3.5 text-[#EF4444]" />}
        </span>
      </div>
    </div>
  );
}

export default function TeamChatPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const {
    teams,
    wsStatusByTeam,
    onlineByTeam,
    callParticipantsByTeam,
    activeCall,
    localStream,
    remoteStreams,
    peerStates,
    audioEnabled,
    videoEnabled,
    screenSharing,
    callSeconds,
    formatDuration,
    sendWs,
    startOrJoinCall,
    leaveCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    subscribeMessages,
    subscribeTyping,
    subscribeReceipts,
  } = useTeamCall();

  const [selectedTeamId, setSelectedTeamId] = useState(searchParams.get('teamId') || '');
  const [dmUserId, setDmUserId] = useState(searchParams.get('dm') || null);
  const [messages, setMessages] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState(null);

  const [replyTarget, setReplyTarget] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(null); // null | 'emoji' | 'gif'
  const [highlightedId, setHighlightedId] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pinnedTileId, setPinnedTileId] = useState(null);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const callStageRef = useRef(null);
  const msgRefs = useRef({});
  const typingTimerRef = useRef(null);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl) setIsFullscreen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const toggleCallFullscreen = async () => {
    if (isFullscreen) {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
      } catch {
        // fallback handled via state
      }
      setIsFullscreen(false);
      return;
    }

    setIsFullscreen(true);
    const el = callStageRef.current;
    if (el) {
      try {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } catch {
        // Theater fixed overlay remains active seamlessly on iOS/restricted browsers
      }
    }
  };

  useEffect(() => {
    if (!selectedTeamId && teams.length > 0) {
      setSelectedTeamId(teams[0].id);
    }
  }, [teams, selectedTeamId]);

  const activeTeam = teams.find((t) => t.id === selectedTeamId) || teams[0] || null;
  const members = activeTeam?.members || [];
  const onlineIds = new Set(onlineByTeam[activeTeam?.id] || []);
  const callParticipants = callParticipantsByTeam[activeTeam?.id] || [];
  const wsStatus = wsStatusByTeam[activeTeam?.id] || 'connecting';

  const markAsRead = useCallback(async () => {
    if (!activeTeam?.id || document.hidden) return;
    try {
      await api.post(`/team-chat/${activeTeam.id}/read`, {
        dm_user_id: dmUserId || null,
      });
    } catch {
      // ignore non-blocking read sync
    }
  }, [activeTeam?.id, dmUserId]);

  const loadChatState = useCallback(
    async (silent = false) => {
      if (!activeTeam?.id) return;
      if (!silent) setLoadingMsgs(true);
      try {
        const qs = dmUserId ? `?dm_user_id=${encodeURIComponent(dmUserId)}` : '';
        const [msgRes, recRes] = await Promise.all([
          api.get(`/team-chat/${activeTeam.id}/messages${qs}`),
          api.get(`/team-chat/${activeTeam.id}/receipts${qs}`),
        ]);
        setMessages(msgRes.data || []);
        setReceipts(recRes.data || []);
        markAsRead();
      } catch (err) {
        if (!silent) toast(extractErrorMessage(err), 'error');
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [activeTeam?.id, dmUserId, markAsRead, toast]
  );

  useEffect(() => {
    setReplyTarget(null);
    setPickerOpen(null);
    loadChatState(false);
  }, [activeTeam?.id, dmUserId, loadChatState]);

  // Mark as read when window regains focus
  useEffect(() => {
    const onFocus = () => markAsRead();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [markAsRead]);

  // Fallback message & receipt sync when WebSocket is disconnected or waking up
  useEffect(() => {
    if (!activeTeam?.id || wsStatus === 'connected') return;
    const poll = setInterval(() => loadChatState(true), 4000);
    return () => clearInterval(poll);
  }, [activeTeam?.id, wsStatus, loadChatState]);

  useEffect(() => {
    const unsubMsg = subscribeMessages((incoming) => {
      if (!activeTeam || incoming.team_id !== activeTeam.id) return;
      const belongsToChannel = !dmUserId && !incoming.recipient_id;
      const belongsToDm =
        dmUserId &&
        ((incoming.sender_id === user?.id && incoming.recipient_id === dmUserId) ||
          (incoming.sender_id === dmUserId && incoming.recipient_id === user?.id));

      if (belongsToChannel || belongsToDm) {
        setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        if (incoming.sender_id !== user?.id) {
          markAsRead();
        }
      }
    });

    const unsubTyping = subscribeTyping((teamId, data) => {
      if (!activeTeam || teamId !== activeTeam.id || data.user_id === user?.id) return;
      const matchesScope = dmUserId ? data.user_id === dmUserId && data.recipient_id === user?.id : !data.recipient_id;
      if (!matchesScope) return;
      if (data.is_typing) {
        setTypingUser(data.user_name);
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => setTypingUser(null), 2500);
      } else {
        setTypingUser(null);
      }
    });

    const unsubReceipt = subscribeReceipts((teamId, data) => {
      if (!activeTeam || teamId !== activeTeam.id || !data.receipt) return;
      const isChannelMatch = !dmUserId && !data.dm_user_id;
      const isDmMatch = dmUserId && data.receipt.user_id === dmUserId && data.dm_user_id === user?.id;
      if (!isChannelMatch && !isDmMatch) return;

      setReceipts((prev) => {
        const idx = prev.findIndex((r) => r.user_id === data.receipt.user_id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = data.receipt;
          return copy;
        }
        return [...prev, data.receipt];
      });
    });

    return () => {
      unsubMsg();
      unsubTyping();
      unsubReceipt();
    };
  }, [activeTeam?.id, dmUserId, subscribeMessages, subscribeTyping, subscribeReceipts, user?.id, markAsRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingUser]);

  const submitMessage = async ({ content, messageType = 'text', gifUrl = null }) => {
    if (!activeTeam || sending) return;
    setSending(true);
    try {
      const { data } = await api.post(`/team-chat/${activeTeam.id}/messages`, {
        content,
        recipient_id: dmUserId || null,
        reply_to_id: replyTarget?.id || null,
        message_type: messageType,
        gif_url: gifUrl,
      });
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      setReplyTarget(null);
      setPickerOpen(null);
      sendWs(activeTeam.id, { type: 'typing', recipient_id: dmUserId || null, is_typing: false });
    } catch (err) {
      if (messageType === 'text') setText(content);
      toast(extractErrorMessage(err, 'Failed to send message'), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const content = text.trim();
    setText('');
    await submitMessage({ content, messageType: 'text' });
  };

  const handleSendGif = async (gifUrl, title) => {
    await submitMessage({ content: title || 'GIF', messageType: 'gif', gifUrl });
  };

  const handleInsertEmoji = (emoji) => {
    const el = inputRef.current;
    if (!el) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    }, 0);
  };

  const handleInputChange = (val) => {
    setText(val);
    if (activeTeam) {
      sendWs(activeTeam.id, { type: 'typing', recipient_id: dmUserId || null, is_typing: Boolean(val.trim()) });
    }
  };

  const scrollToMessage = (msgId) => {
    const target = msgRefs.current[msgId];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(msgId);
    setTimeout(() => setHighlightedId(null), 1600);
  };

  const getSeenReadersForMessage = (msg) => {
    const msgTime = new Date(msg.created_at).getTime();
    return receipts.filter(
      (r) => r.user_id !== msg.sender_id && new Date(r.last_read_at).getTime() >= msgTime
    );
  };

  if (teams.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="Join or create a team first"
        description="Team Chat & Calls become available as soon as you belong to a team."
        action={
          <button type="button" onClick={() => navigate('/teams')} className="btn-primary">
            <Users className="h-4 w-4" /> Go to Team Workspace
          </button>
        }
      />
    );
  }

  const dmPartner = dmUserId ? members.find((m) => m.user_id === dmUserId)?.user : null;
  const inThisTeamCall = activeCall?.teamId === activeTeam?.id;

  // Determine the latest message that was seen by teammates so we can show "Seen by ..." cleanly
  const lastMyMessage = [...messages].reverse().find((m) => m.sender_id === user?.id && m.message_type !== 'call_event');
  const lastMySeenBy = lastMyMessage ? getSeenReadersForMessage(lastMyMessage) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Team Chat &amp; Calls
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time team messaging, replies, emojis, GIFs, read receipts, and video/audio calls
          </p>
        </div>

        <select
          value={activeTeam?.id || ''}
          onChange={(e) => {
            setSelectedTeamId(e.target.value);
            setDmUserId(null);
          }}
          className="input-field sm:w-64"
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              Team: {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[580px]">
        {/* Channels & Teammates Sidebar */}
        <div className="lg:col-span-3 card-surface p-4 flex flex-col gap-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Channels
            </p>
            <button
              type="button"
              onClick={() => setDmUserId(null)}
              className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                !dmUserId
                  ? 'bg-[#6257E8] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Hash className="h-4 w-4" /> team-general
              </span>
              <span className="text-[10px] opacity-80">{onlineIds.size} online</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Teammates ({members.length})
            </p>
            <div className="space-y-1.5">
              {members
                .filter((m) => m.user_id !== user?.id)
                .map((m) => {
                  const isOnline = onlineIds.has(m.user_id);
                  const isSelected = dmUserId === m.user_id;
                  return (
                    <div
                      key={m.id}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                        isSelected
                          ? 'bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8] dark:text-[#A78BFA]'
                          : 'hover:bg-[#F7F7FC] dark:hover:bg-[#15162B]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDmUserId(m.user_id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <div className="relative shrink-0">
                          <Avatar name={m.user?.full_name} src={m.user?.avatar_url} size="sm" />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-[#1D1F3A] ${
                              isOnline ? 'bg-[#22C55E]' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {m.user?.full_name}
                          </p>
                          <p className="text-[10px] text-slate-400">{isOnline ? 'Online' : 'Offline'}</p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            startOrJoinCall({
                              teamId: activeTeam.id,
                              mode: 'audio',
                              targetUserId: m.user_id,
                            })
                          }
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-[#6257E8]"
                          title={`Audio call ${m.user?.full_name}`}
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            startOrJoinCall({
                              teamId: activeTeam.id,
                              mode: 'video',
                              targetUserId: m.user_id,
                            })
                          }
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-[#6257E8]"
                          title={`Video call ${m.user?.full_name}`}
                        >
                          <Video className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              {members.filter((m) => m.user_id !== user?.id).length === 0 && (
                <p className="text-xs text-slate-400 py-3">Invite teammates in Team Workspace to chat and call.</p>
              )}
            </div>
          </div>
        </div>

        {/* Main Chat + Call Stage */}
        <div className="lg:col-span-9 card-surface flex flex-col overflow-hidden h-[calc(100vh-230px)] min-h-[560px] relative">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E5E6F3] dark:border-[#2D3158]">
            <div className="flex items-center gap-2.5">
              {dmPartner ? (
                <>
                  <Avatar name={dmPartner.full_name} src={dmPartner.avatar_url} size="sm" />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{dmPartner.full_name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          wsStatus === 'connected'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                      >
                        {wsStatus === 'connected' ? 'Live' : 'Connecting...'}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {onlineIds.has(dmPartner.user_id) ? 'Online now' : 'Direct Message'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8]">
                    <Hash className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{activeTeam?.name} · team-general</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          wsStatus === 'connected'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                      >
                        {wsStatus === 'connected' ? 'Live' : 'Connecting...'}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">{onlineIds.size} member(s) online</p>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!inThisTeamCall && callParticipants.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startOrJoinCall({
                      teamId: activeTeam.id,
                      mode: 'video',
                      isJoiningExisting: true,
                    })
                  }
                  className="btn-primary bg-[#22C55E] hover:bg-emerald-600 py-2 text-xs"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Join Active Call ({callParticipants.length})
                </button>
              )}

              {!inThisTeamCall && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      startOrJoinCall({
                        teamId: activeTeam.id,
                        mode: 'audio',
                        targetUserId: dmUserId || null,
                      })
                    }
                    className="btn-secondary py-2 text-xs"
                  >
                    <Phone className="h-3.5 w-3.5" /> Audio Call
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      startOrJoinCall({
                        teamId: activeTeam.id,
                        mode: 'video',
                        targetUserId: dmUserId || null,
                      })
                    }
                    className="btn-primary py-2 text-xs"
                  >
                    <Video className="h-3.5 w-3.5" /> Video Call
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Active Call Stage */}
          {inThisTeamCall && (() => {
            const allTiles = [
              {
                id: 'self',
                stream: localStream,
                name: user?.full_name || 'You',
                avatarUrl: user?.avatar_url,
                muted: true,
                audioOn: audioEnabled,
                videoOn: videoEnabled || screenSharing,
                isSelf: true,
                connectionState: 'connected',
              },
              ...Object.entries(remoteStreams).map(([peerId, stream]) => {
                const member = members.find((m) => m.user_id === peerId);
                const participant = callParticipants.find((p) => p.user_id === peerId);
                return {
                  id: peerId,
                  stream,
                  name: member?.user?.full_name || participant?.full_name || 'Teammate',
                  avatarUrl: member?.user?.avatar_url || participant?.avatar_url,
                  muted: false,
                  audioOn: participant?.audio ?? true,
                  videoOn: participant?.video ?? true,
                  isSelf: false,
                  connectionState: peerStates[peerId] || 'connecting',
                };
              }),
            ];

            const pinnedTile = allTiles.find((t) => t.id === pinnedTileId) || null;
            const unpinnedTiles = pinnedTile ? allTiles.filter((t) => t.id !== pinnedTile.id) : allTiles;

            return (
              <div
                ref={callStageRef}
                className={
                  isFullscreen
                    ? 'fixed inset-0 z-50 bg-[#0E1020] p-4 sm:p-6 flex flex-col justify-between gap-4'
                    : 'bg-[#15162B] p-4 border-b border-[#2D3158] space-y-3'
                }
              >
                <div className="flex items-center justify-between text-xs text-white shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E] animate-pulse" />
                    <span className="font-bold">Live Team Call</span>
                    <span className="font-mono text-slate-300">{formatDuration(callSeconds)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-400">
                      {allTiles.length} {allTiles.length === 1 ? 'participant' : 'participants'}
                    </span>
                    <button
                      type="button"
                      onClick={toggleCallFullscreen}
                      className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1.5 text-white"
                      title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                    </button>
                  </div>
                </div>

                {pinnedTile ? (
                  <div className={`flex flex-col lg:flex-row gap-3 ${isFullscreen ? 'flex-1 min-h-0' : 'max-h-[360px]'}`}>
                    <div className="flex-1 min-h-0">
                      <VideoTile
                        {...pinnedTile}
                        isPinned
                        onTogglePin={() => setPinnedTileId(null)}
                      />
                    </div>
                    {unpinnedTiles.length > 0 && (
                      <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 lg:w-64 overflow-y-auto shrink-0">
                        {unpinnedTiles.map((tile) => (
                          <VideoTile
                            key={tile.id}
                            {...tile}
                            compact
                            onTogglePin={() => setPinnedTileId(tile.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={`grid gap-3 overflow-y-auto auto-rows-fr ${getAdaptiveGridClass(
                      allTiles.length,
                      isFullscreen
                    )} ${isFullscreen ? 'flex-1 min-h-0 items-center' : 'max-h-[340px]'}`}
                  >
                    {allTiles.map((tile) => (
                      <VideoTile
                        key={tile.id}
                        {...tile}
                        compact={allTiles.length >= 5 && !isFullscreen}
                        onTogglePin={allTiles.length > 1 ? () => setPinnedTileId(tile.id) : undefined}
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 shrink-0">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 ${
                      audioEnabled ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-[#EF4444] text-white'
                    }`}
                  >
                    {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                    {audioEnabled ? 'Mute' : 'Unmute'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 ${
                      videoEnabled ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {videoEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                    {videoEnabled ? 'Camera On' : 'Camera Off'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleScreenShare}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 ${
                      screenSharing ? 'bg-[#6257E8] text-white' : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    <MonitorUp className="h-4 w-4" />
                    {screenSharing ? 'Stop Share' : 'Share Screen'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleCallFullscreen}
                    className="rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isFullscreen) setIsFullscreen(false);
                      setPinnedTileId(null);
                      leaveCall();
                    }}
                    className="rounded-xl bg-[#EF4444] hover:bg-red-600 px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <PhoneOff className="h-4 w-4" /> End Call
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3" onClick={() => pickerOpen && setPickerOpen(null)}>
            {loadingMsgs ? (
              <p className="text-xs text-slate-400 text-center py-8">Loading messages...</p>
            ) : messages.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <MessageSquare className="h-8 w-8 mx-auto text-[#8B7CF6]" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No messages here yet
                </p>
                <p className="text-xs text-slate-400">
                  Send a message, emoji, GIF, or start an audio/video call with your team!
                </p>
              </div>
            ) : (
              messages.map((m) => {
                if (m.message_type === 'call_event') {
                  return (
                    <div key={m.id} className="flex justify-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEFFC] dark:bg-[#25284A] px-3 py-1 text-[11px] font-medium text-[#6257E8] dark:text-[#A78BFA]">
                        <PhoneCall className="h-3 w-3" />
                        {m.sender_name}: {m.content} · {formatDateTime(m.created_at)}
                      </span>
                    </div>
                  );
                }

                const isMine = m.sender_id === user?.id;
                const seenBy = isMine ? getSeenReadersForMessage(m) : [];
                const isSeen = seenBy.length > 0;
                const isHighlighted = highlightedId === m.id;

                return (
                  <div
                    key={m.id}
                    ref={(el) => {
                      if (el) msgRefs.current[m.id] = el;
                    }}
                    className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${
                      isHighlighted ? 'ring-2 ring-[#8B7CF6] rounded-2xl p-1 bg-[#F2F1FE]/50 dark:bg-[#25284A]/50 transition-all' : ''
                    }`}
                  >
                    {!isMine && <Avatar name={m.sender_name} src={m.sender_avatar} size="xs" />}

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(m);
                          inputRef.current?.focus();
                        }}
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1.5 text-slate-400 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-[#6257E8] transition-all"
                        title="Reply to this message"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${
                        isMine
                          ? 'bg-[#6257E8] text-white'
                          : 'bg-[#F7F7FC] dark:bg-[#15162B] border border-[#E5E6F3] dark:border-[#2D3158] text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-bold text-[#6257E8] dark:text-[#A78BFA] mb-0.5">
                          {m.sender_name}
                        </p>
                      )}

                      {/* Quoted Reply Preview */}
                      {m.reply_to && (
                        <button
                          type="button"
                          onClick={() => scrollToMessage(m.reply_to.id)}
                          className={`w-full text-left mb-2 rounded-xl border-l-2 px-2.5 py-1.5 text-xs block ${
                            isMine
                              ? 'border-white/70 bg-white/15 text-indigo-50 hover:bg-white/20'
                              : 'border-[#6257E8] bg-[#EFEFFC]/70 dark:bg-[#25284A] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-bold text-[10px] opacity-90">{m.reply_to.sender_name}</p>
                          <p className="truncate text-[11px]">
                            {m.reply_to.message_type === 'gif' ? `GIF: ${m.reply_to.content}` : m.reply_to.content}
                          </p>
                        </button>
                      )}

                      {m.message_type === 'gif' && m.gif_url ? (
                        <div className="space-y-1">
                          <img
                            src={m.gif_url}
                            alt={m.content || 'GIF'}
                            className="max-h-44 rounded-xl object-contain bg-black/5 dark:bg-white/5 p-1"
                          />
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      )}

                      <div
                        className={`flex items-center gap-1.5 mt-1 text-[10px] ${
                          isMine ? 'justify-end text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        <span>{formatDateTime(m.created_at)}</span>
                        {isMine && (
                          <span
                            title={
                              isSeen
                                ? `Seen by ${seenBy.map((r) => r.user_name).join(', ')}`
                                : 'Sent (not seen yet)'
                            }
                            className="inline-flex items-center"
                          >
                            {isSeen ? (
                              <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                            ) : (
                              <Check className="h-3.5 w-3.5 opacity-80" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {!isMine && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(m);
                          inputRef.current?.focus();
                        }}
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1.5 text-slate-400 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A] hover:text-[#6257E8] transition-all"
                        title="Reply to this message"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}

            {/* Seen-by summary under the latest sent message */}
            {lastMyMessage && (
              <div className="flex justify-end pr-1">
                <span className="text-[11px] text-slate-400">
                  {lastMySeenBy.length > 0
                    ? `Seen by ${lastMySeenBy.map((r) => r.user_name).join(', ')}`
                    : 'Sent · Not seen yet'}
                </span>
              </div>
            )}

            {typingUser && <p className="text-xs italic text-slate-400">{typingUser} is typing...</p>}
            <div ref={bottomRef} />
          </div>

          {/* Emoji / GIF Popovers anchored above composer */}
          {pickerOpen && (
            <div className="absolute bottom-16 left-4 z-30">
              {pickerOpen === 'emoji' ? (
                <EmojiPickerPopover onSelect={handleInsertEmoji} />
              ) : (
                <GifPickerPopover onSelectGif={handleSendGif} />
              )}
            </div>
          )}

          {/* Reply Preview Bar */}
          {replyTarget && (
            <div className="px-4 py-2 border-t border-[#E5E6F3] dark:border-[#2D3158] bg-[#F7F7FC] dark:bg-[#15162B] flex items-center justify-between gap-3">
              <div className="min-w-0 border-l-2 border-[#6257E8] pl-2.5">
                <p className="text-[11px] font-bold text-[#6257E8] dark:text-[#A78BFA]">
                  Replying to {replyTarget.sender_name}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {replyTarget.message_type === 'gif' ? `GIF: ${replyTarget.content}` : replyTarget.content}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-[#25284A]"
                aria-label="Cancel reply"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="p-3.5 border-t border-[#E5E6F3] dark:border-[#2D3158] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((cur) => (cur === 'emoji' ? null : 'emoji'))}
              className={`rounded-xl p-2.5 transition-colors ${
                pickerOpen === 'emoji'
                  ? 'bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8]'
                  : 'text-slate-500 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A]'
              }`}
              title="Add Emoji"
            >
              <Smile className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setPickerOpen((cur) => (cur === 'gif' ? null : 'gif'))}
              className={`rounded-xl px-2.5 py-2 text-xs font-extrabold inline-flex items-center gap-1 transition-colors ${
                pickerOpen === 'gif'
                  ? 'bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8]'
                  : 'text-slate-500 hover:bg-[#EFEFFC] dark:hover:bg-[#25284A]'
              }`}
              title="Send a GIF"
            >
              <ImageIcon className="h-4 w-4" />
              GIF
            </button>

            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder={
                dmPartner ? `Message ${dmPartner.full_name}...` : `Message #${activeTeam?.name} team-general...`
              }
              className="input-field flex-1"
            />
            <button type="submit" disabled={sending || !text.trim()} className="btn-primary">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
