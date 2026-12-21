import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Video, Mic, MicOff, MonitorUp, Maximize2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from '../services/api';
import Avatar from '../components/common/Avatar';

const TeamCallContext = createContext(null);

const DEFAULT_ICE_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
    { urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  ],
  iceCandidatePoolSize: 10,
};

function buildTeamWsUrl(teamId, token) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
  if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
    const wsBase = apiBase.replace(/^http:\/\//, 'ws://').replace(/^https:\/\//, 'wss://').replace(/\/$/, '');
    return `${wsBase}/ws/teams/${teamId}?token=${encodeURIComponent(token)}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const cleanBase = apiBase.replace(/\/$/, '');
  return `${proto}//${window.location.host}${cleanBase}/ws/teams/${teamId}?token=${encodeURIComponent(token)}`;
}

function describeMediaError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera/Mic permission was blocked. Allow access in your browser address bar.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera or mic is currently in use by another tab/app.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera or microphone device was detected.';
  }
  return 'Could not access camera/microphone.';
}

export function TeamCallProvider({ children }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [teams, setTeams] = useState([]);
  const [wsStatusByTeam, setWsStatusByTeam] = useState({});
  const [onlineByTeam, setOnlineByTeam] = useState({});
  const [callParticipantsByTeam, setCallParticipantsByTeam] = useState({});
  const [incomingCall, setIncomingCall] = useState(null);

  const [activeCall, setActiveCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [peerStates, setPeerStates] = useState({});
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const iceConfigRef = useRef(DEFAULT_ICE_CONFIG);
  const socketsRef = useRef({});
  const reconnectTimersRef = useRef({});
  const peerConnsRef = useRef({});
  const pendingIceRef = useRef({});
  const localStreamRef = useRef(null);
  const screenTrackRef = useRef(null);
  const activeCallRef = useRef(null);
  const dismissedInviteRef = useRef(new Set());
  const messageListenersRef = useRef(new Set());
  const typingListenersRef = useRef(new Set());
  const receiptListenersRef = useRef(new Set());
  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    if (!activeCall) {
      setCallSeconds(0);
      return;
    }
    const interval = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [activeCall]);

  const sendWs = useCallback((teamId, payload) => {
    const ws = socketsRef.current[teamId];
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const closePeerConnection = useCallback((peerId) => {
    const pc = peerConnsRef.current[peerId];
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      delete peerConnsRef.current[peerId];
    }
    delete pendingIceRef.current[peerId];
    setRemoteStreams((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
    setPeerStates((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
  }, []);

  const cleanupCall = useCallback(
    (notifyServer = true) => {
      const current = activeCallRef.current;
      if (notifyServer && current) {
        sendWs(current.teamId, { type: 'call_leave' });
      }
      Object.keys(peerConnsRef.current).forEach(closePeerConnection);
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = null;
      setLocalStream(null);
      setScreenSharing(false);
      setAudioEnabled(true);
      setVideoEnabled(false);
      setActiveCall(null);
      activeCallRef.current = null;
    },
    [closePeerConnection, sendWs]
  );

  const createPeerConnection = useCallback(
    (teamId, peerId) => {
      if (peerConnsRef.current[peerId]) return peerConnsRef.current[peerId];

      const pc = new RTCPeerConnection(iceConfigRef.current);
      peerConnsRef.current[peerId] = pc;
      setPeerStates((prev) => ({ ...prev, [peerId]: 'connecting' }));

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs(teamId, {
            type: 'webrtc_ice_candidate',
            target_user_id: peerId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
        }
      };

      pc.oniceconnectionstatechange = async () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          setPeerStates((prev) => ({ ...prev, [peerId]: 'connected' }));
        } else if (state === 'disconnected') {
          setPeerStates((prev) => ({ ...prev, [peerId]: 'reconnecting' }));
          try {
            if (typeof pc.restartIce === 'function') {
              pc.restartIce();
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              sendWs(teamId, {
                type: 'webrtc_offer',
                target_user_id: peerId,
                sdp: pc.localDescription,
              });
            }
          } catch {
            // ignore
          }
        } else if (state === 'failed') {
          setPeerStates((prev) => ({ ...prev, [peerId]: 'failed' }));
          toast('Peer media blocked by Wi-Fi firewall/NAT. Configure TURN relay or try another network.', 'error');
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setPeerStates((prev) => ({ ...prev, [peerId]: 'connected' }));
        } else if (pc.connectionState === 'closed') {
          closePeerConnection(peerId);
        }
      };

      return pc;
    },
    [closePeerConnection, sendWs, toast]
  );

  const handleSignalEvent = useCallback(
    async (teamId, data) => {
      if (data.type === 'presence') {
        setOnlineByTeam((prev) => ({ ...prev, [teamId]: data.online_users || [] }));
        setCallParticipantsByTeam((prev) => ({ ...prev, [teamId]: data.call_participants || [] }));
      } else if (data.type === 'chat_message' && data.message) {
        messageListenersRef.current.forEach((cb) => cb(data.message));
      } else if (data.type === 'typing') {
        typingListenersRef.current.forEach((cb) => cb(teamId, data));
      } else if (data.type === 'read_receipt') {
        receiptListenersRef.current.forEach((cb) => cb(teamId, data));
      } else if (data.type === 'call_invite') {
        if (!activeCallRef.current && data.from_user?.user_id !== userRef.current?.id) {
          setIncomingCall({
            teamId: data.team_id || teamId,
            fromUser: data.from_user,
            mode: data.mode || 'video',
          });
        }
      } else if (data.type === 'call_decline') {
        toast(`${data.from_user?.full_name || 'Teammate'} declined the call.`, 'info');
      } else if (data.type === 'call_peer_joined') {
        setCallParticipantsByTeam((prev) => ({ ...prev, [teamId]: data.call_participants || [] }));
        const peerId = data.participant?.user_id;
        if (activeCallRef.current?.teamId === teamId && peerId && peerId !== userRef.current?.id) {
          try {
            const pc = createPeerConnection(teamId, peerId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs(teamId, {
              type: 'webrtc_offer',
              target_user_id: peerId,
              sdp: pc.localDescription,
            });
          } catch (err) {
            console.error('Offer creation failed', err);
          }
        }
      } else if (data.type === 'call_peer_left') {
        if (data.call_participants) {
          setCallParticipantsByTeam((prev) => ({ ...prev, [teamId]: data.call_participants }));
        }
        if (data.user_id) {
          closePeerConnection(data.user_id);
        }
      } else if (data.type === 'media_state') {
        setCallParticipantsByTeam((prev) => ({
          ...prev,
          [teamId]: (prev[teamId] || []).map((p) =>
            p.user_id === data.user_id ? { ...p, audio: data.audio, video: data.video } : p
          ),
        }));
      } else if (data.type === 'webrtc_offer') {
        if (activeCallRef.current?.teamId !== teamId) return;
        const peerId = data.from_user_id;
        try {
          const pc = createPeerConnection(teamId, peerId);
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          const queued = pendingIceRef.current[peerId] || [];
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          delete pendingIceRef.current[peerId];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs(teamId, {
            type: 'webrtc_answer',
            target_user_id: peerId,
            sdp: pc.localDescription,
          });
        } catch (err) {
          console.error('Offer handling failed', err);
        }
      } else if (data.type === 'webrtc_answer') {
        const peerId = data.from_user_id;
        const pc = peerConnsRef.current[peerId];
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          const queued = pendingIceRef.current[peerId] || [];
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          delete pendingIceRef.current[peerId];
        } catch (err) {
          console.error('Answer handling failed', err);
        }
      } else if (data.type === 'webrtc_ice_candidate') {
        const peerId = data.from_user_id;
        const pc = peerConnsRef.current[peerId];
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          } catch {
            // ignore
          }
        } else if (data.candidate) {
          pendingIceRef.current[peerId] = [...(pendingIceRef.current[peerId] || []), data.candidate];
        }
      }
    },
    [closePeerConnection, createPeerConnection, sendWs, toast]
  );

  const openSocketForTeam = useCallback(
    (teamId) => {
      const token = localStorage.getItem('teammate_token');
      if (!userRef.current || !token) return;
      if (socketsRef.current[teamId] && socketsRef.current[teamId].readyState <= WebSocket.OPEN) {
        return;
      }

      setWsStatusByTeam((prev) => ({ ...prev, [teamId]: 'connecting' }));
      const ws = new WebSocket(buildTeamWsUrl(teamId, token));
      socketsRef.current[teamId] = ws;

      let heartbeat = null;

      ws.onopen = () => {
        setWsStatusByTeam((prev) => ({ ...prev, [teamId]: 'connected' }));
        heartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          handleSignalEvent(teamId, payload);
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (heartbeat) clearInterval(heartbeat);
        if (socketsRef.current[teamId] === ws) {
          delete socketsRef.current[teamId];
          setWsStatusByTeam((prev) => ({ ...prev, [teamId]: 'disconnected' }));
          if (userRef.current) {
            clearTimeout(reconnectTimersRef.current[teamId]);
            reconnectTimersRef.current[teamId] = setTimeout(() => {
              openSocketForTeam(teamId);
            }, 3000);
          }
        }
      };
    },
    [handleSignalEvent]
  );

  const refreshTeamsAndSockets = useCallback(async () => {
    const token = localStorage.getItem('teammate_token');
    if (!userRef.current || !token) return;
    try {
      const { data } = await api.get('/teams');
      const teamList = data || [];
      setTeams(teamList);

      const activeIds = new Set(teamList.map((t) => t.id));
      Object.keys(socketsRef.current).forEach((tid) => {
        if (!activeIds.has(tid)) {
          socketsRef.current[tid]?.close();
          delete socketsRef.current[tid];
        }
      });

      teamList.forEach((team) => {
        openSocketForTeam(team.id);
      });
    } catch {
      // ignore
    }
  }, [openSocketForTeam]);

  useEffect(() => {
    if (!user) {
      cleanupCall(false);
      Object.values(reconnectTimersRef.current).forEach((t) => clearTimeout(t));
      reconnectTimersRef.current = {};
      Object.values(socketsRef.current).forEach((ws) => ws?.close());
      socketsRef.current = {};
      setTeams([]);
      setWsStatusByTeam({});
      return;
    }

    refreshTeamsAndSockets();
    const teamTimer = setInterval(refreshTeamsAndSockets, 30000);

    // Fallback poll for call invites / presence only when WebSocket is not yet connected
    const invitePoll = setInterval(async () => {
      const list = teamsRef.current;
      for (const team of list) {
        const ws = socketsRef.current[team.id];
        if (ws && ws.readyState === WebSocket.OPEN) continue;
        try {
          const { data } = await api.get(`/team-chat/${team.id}/online`);
          setOnlineByTeam((prev) => ({ ...prev, [team.id]: data.online_users || [] }));
          setCallParticipantsByTeam((prev) => ({ ...prev, [team.id]: data.call_participants || [] }));
          const inv = data.pending_invite;
          if (inv && !activeCallRef.current) {
            const key = `${inv.team_id}:${inv.from_user?.user_id}`;
            if (!dismissedInviteRef.current.has(key)) {
              setIncomingCall(inv);
            }
          }
        } catch {
          // ignore
        }
      }
    }, 6000);

    return () => {
      clearInterval(teamTimer);
      clearInterval(invitePoll);
    };
  }, [user, refreshTeamsAndSockets, cleanupCall]);

  const teamsRef = useRef([]);
  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);

  const acquireMedia = async (mode) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Browser media devices API unavailable (requires HTTPS or localhost).', 'error');
      return { stream: new MediaStream(), hasAudio: false, hasVideo: false };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      return { stream, hasAudio: true, hasVideo: mode === 'video' };
    } catch (firstErr) {
      const reason = describeMediaError(firstErr);
      if (mode === 'video') {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          toast(`${reason} Joined with audio only.`, 'info');
          return { stream: audioOnly, hasAudio: true, hasVideo: false };
        } catch {
          try {
            const videoOnly = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
            toast('Microphone unavailable — joined with camera only.', 'info');
            return { stream: videoOnly, hasAudio: false, hasVideo: true };
          } catch {
            // fall through
          }
        }
      } else {
        try {
          const audioRetry = await navigator.mediaDevices.getUserMedia({ audio: true });
          return { stream: audioRetry, hasAudio: true, hasVideo: false };
        } catch {
          // fall through
        }
      }
      toast(`${reason} Joined in listen-only mode.`, 'error');
      return { stream: new MediaStream(), hasAudio: false, hasVideo: false };
    }
  };

  const startOrJoinCall = async ({ teamId, mode = 'video', targetUserId = null, isJoiningExisting = false }) => {
    if (!teamId) return;
    if (activeCallRef.current) {
      cleanupCall(true);
    }

    try {
      const { data } = await api.get('/team-chat/ice-servers');
      if (data?.iceServers?.length) {
        iceConfigRef.current = { iceServers: data.iceServers, iceCandidatePoolSize: 10 };
      }
    } catch {
      iceConfigRef.current = DEFAULT_ICE_CONFIG;
    }

    const { stream, hasAudio, hasVideo } = await acquireMedia(mode);
    localStreamRef.current = stream;
    setLocalStream(stream);
    setAudioEnabled(hasAudio);
    setVideoEnabled(hasVideo);
    setIncomingCall(null);

    const callInfo = { teamId, mode, startedAt: Date.now() };
    activeCallRef.current = callInfo;
    setActiveCall(callInfo);

    sendWs(teamId, {
      type: 'call_join',
      mode,
      audio: hasAudio,
      video: hasVideo,
    });

    if (!isJoiningExisting) {
      sendWs(teamId, {
        type: 'call_invite',
        target_user_id: targetUserId,
        mode,
      });
      try {
        await Promise.all([
          api.post(`/team-chat/${teamId}/call-invite`, {
            mode,
            target_user_id: targetUserId,
          }),
          api.post(`/team-chat/${teamId}/messages`, {
            content: `Started a ${mode} call`,
            recipient_id: targetUserId,
            message_type: 'call_event',
          }),
        ]);
      } catch {
        // non-blocking
      }
    }
  };

  const acceptIncomingCall = async (modeOverride) => {
    if (!incomingCall) return;
    const { teamId, mode } = incomingCall;
    dismissedInviteRef.current.add(`${teamId}:${incomingCall.fromUser?.user_id}`);
    await startOrJoinCall({
      teamId,
      mode: modeOverride || mode,
      isJoiningExisting: true,
    });
    navigate(`/chat?teamId=${teamId}`);
  };

  const declineIncomingCall = () => {
    if (!incomingCall) return;
    dismissedInviteRef.current.add(`${incomingCall.teamId}:${incomingCall.fromUser?.user_id}`);
    sendWs(incomingCall.teamId, {
      type: 'call_decline',
      target_user_id: incomingCall.fromUser?.user_id,
    });
    setIncomingCall(null);
  };

  const toggleMute = () => {
    if (!localStreamRef.current || !activeCallRef.current) return;
    const tracks = localStreamRef.current.getAudioTracks();
    if (tracks.length === 0) {
      toast('No microphone track available.', 'info');
      return;
    }
    const next = !audioEnabled;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    sendWs(activeCallRef.current.teamId, {
      type: 'media_state',
      audio: next,
      video: videoEnabled,
    });
  };

  const toggleCamera = async () => {
    if (!activeCallRef.current) return;
    const stream = localStreamRef.current || new MediaStream();

    const existingVideo = stream.getVideoTracks();
    if (existingVideo.length > 0) {
      const next = !videoEnabled;
      existingVideo.forEach((t) => {
        t.enabled = next;
      });
      setVideoEnabled(next);
      sendWs(activeCallRef.current.teamId, {
        type: 'media_state',
        audio: audioEnabled,
        video: next,
      });
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const [track] = camStream.getVideoTracks();
      if (track) {
        stream.addTrack(track);
        const updatedStream = new MediaStream(stream.getTracks());
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        setVideoEnabled(true);

        for (const [peerId, pc] of Object.entries(peerConnsRef.current)) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(track);
          } else {
            pc.addTrack(track, updatedStream);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs(activeCallRef.current.teamId, {
              type: 'webrtc_offer',
              target_user_id: peerId,
              sdp: pc.localDescription,
            });
          }
        }

        sendWs(activeCallRef.current.teamId, {
          type: 'media_state',
          audio: audioEnabled,
          video: true,
        });
      }
    } catch (err) {
      toast(describeMediaError(err), 'error');
    }
  };

  const toggleScreenShare = async () => {
    if (!activeCallRef.current) return;
    if (screenSharing && screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
      setScreenSharing(false);
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      if (camTrack) {
        Object.values(peerConnsRef.current).forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(camTrack);
        });
      }
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const [screenTrack] = displayStream.getVideoTracks();
      if (!screenTrack) return;
      screenTrackRef.current = screenTrack;
      setScreenSharing(true);

      Object.values(peerConnsRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
        else if (localStreamRef.current) pc.addTrack(screenTrack, localStreamRef.current);
      });

      screenTrack.onended = () => {
        screenTrackRef.current = null;
        setScreenSharing(false);
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (camTrack) {
          Object.values(peerConnsRef.current).forEach((pc) => {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) sender.replaceTrack(camTrack);
          });
        }
      };
    } catch {
      toast('Screen share cancelled.', 'info');
    }
  };

  const subscribeMessages = useCallback((cb) => {
    messageListenersRef.current.add(cb);
    return () => messageListenersRef.current.delete(cb);
  }, []);

  const subscribeTyping = useCallback((cb) => {
    typingListenersRef.current.add(cb);
    return () => typingListenersRef.current.delete(cb);
  }, []);

  const subscribeReceipts = useCallback((cb) => {
    receiptListenersRef.current.add(cb);
    return () => receiptListenersRef.current.delete(cb);
  }, []);

  const formatDuration = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <TeamCallContext.Provider
      value={{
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
        refreshTeamsAndSockets,
        sendWs,
        startOrJoinCall,
        leaveCall: () => cleanupCall(true),
        toggleMute,
        toggleCamera,
        toggleScreenShare,
        subscribeMessages,
        subscribeTyping,
        subscribeReceipts,
      }}
    >
      {children}

      {incomingCall && (
        <div className="fixed bottom-6 right-6 z-50 w-80 rounded-2xl border border-[#6257E8]/40 bg-white dark:bg-[#1D1F3A] p-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <Avatar
              name={incomingCall.fromUser?.full_name}
              src={incomingCall.fromUser?.avatar_url}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6257E8] dark:text-[#A78BFA]">
                Incoming {incomingCall.mode} call
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {incomingCall.fromUser?.full_name}
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={declineIncomingCall}
              className="btn-danger flex-1 py-2 text-xs"
            >
              <PhoneOff className="h-3.5 w-3.5" /> Decline
            </button>
            <button
              type="button"
              onClick={() => acceptIncomingCall('audio')}
              className="btn-secondary flex-1 py-2 text-xs"
            >
              <Phone className="h-3.5 w-3.5" /> Audio
            </button>
            <button
              type="button"
              onClick={() => acceptIncomingCall('video')}
              className="btn-primary flex-1 py-2 text-xs bg-[#22C55E] hover:bg-emerald-600"
            >
              <Video className="h-3.5 w-3.5" /> Video
            </button>
          </div>
        </div>
      )}

      {activeCall && !window.location.pathname.startsWith('/chat') && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-2xl border border-[#6257E8]/40 bg-[#15162B] px-4 py-2.5 text-white shadow-2xl">
          <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E] animate-pulse" />
          <span className="text-xs font-semibold">
            In Team Call ({formatDuration(callSeconds)})
          </span>
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
            title={audioEnabled ? 'Mute' : 'Unmute'}
          >
            {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-red-400" />}
          </button>
          <button
            type="button"
            onClick={toggleScreenShare}
            className={`rounded-lg p-1.5 ${screenSharing ? 'bg-[#6257E8]' : 'bg-white/10 hover:bg-white/20'}`}
            title="Share Screen"
          >
            <MonitorUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate(`/chat?teamId=${activeCall.teamId}`)}
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20 inline-flex items-center gap-1"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Open
          </button>
          <button
            type="button"
            onClick={() => cleanupCall(true)}
            className="rounded-lg bg-[#EF4444] p-1.5 hover:bg-red-600"
            title="End Call"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}
    </TeamCallContext.Provider>
  );
}

export function useTeamCall() {
  const ctx = useContext(TeamCallContext);
  if (!ctx) throw new Error('useTeamCall must be used inside TeamCallProvider');
  return ctx;
}
