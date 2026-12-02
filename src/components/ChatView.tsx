import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { GuildSummary, LeaderboardEntry } from '../data/botData';
import type { PlayerCosmetics } from '../data/goldStylePack';
import { formatDiscordCompactTime, formatReplySnippet } from '../engine/emotes';
import {
  canBlockPlayer,
  formatFriendlyFirestoreError,
  type PlayerState,
} from '../engine/gameRules';
import { searchBotPlayers, uploadChatImageDataUrl } from '../services/botApi';
import {
  blockPlayerInFirestore,
  deleteFirestoreChatMessage,
  ensureGlobalChatRoom,
  openOrCreateDmRoom,
  sendFirestoreChatMessage,
  subscribeMyDmRooms,
  subscribeRoomMessages,
  unblockPlayerInFirestore,
  type BlockedUserEntry,
  type FirestoreChatMessage,
  type FirestoreChatRoom,
} from '../services/chatService';
import { signInWithGoogleForFirebase, signOutFirebase } from '../services/firebaseClient';
import { DiscordComposer, type ComposerReplyTarget } from './DiscordComposer';
import {
  DiscordMessageStream,
  type DiscordStreamMessage,
} from './DiscordMessageStream';
import { GuildChatPanel } from './GuildChatPanel';
import { GoldIcon, PlayerAvatarImg } from './Icons';

export type ChatChannelTab = 'global' | 'guild' | 'dm';

interface ChatViewProps {
  state: PlayerState;
  firebaseUser: User | null;
  blockedUsers?: BlockedUserEntry[];
  guilds: GuildSummary[];
  leaderboard: LeaderboardEntry[];
  playerStyles: Record<string, PlayerCosmetics>;
  initialChannel?: ChatChannelTab;
  initialDmTargetUid?: string | null;
  initialDmTargetName?: string | null;
  onChannelUrlChange?: (channel: ChatChannelTab, targetUid?: string | null) => void;
  onRequireLogin: () => void;
  onOpenPlayer: (uid: string) => void;
  onOpenGuilds: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function ChatView({
  state,
  firebaseUser,
  blockedUsers = [],
  guilds,
  leaderboard,
  playerStyles,
  initialChannel = 'global',
  initialDmTargetUid = null,
  initialDmTargetName = null,
  onChannelUrlChange,
  onRequireLogin,
  onOpenPlayer,
  onOpenGuilds,
  onBack,
  onToast,
}: ChatViewProps) {
  const [channel, setChannel] = useState<ChatChannelTab>(initialChannel);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const [globalRoom, setGlobalRoom] = useState<FirestoreChatRoom | null>(null);
  const [dmRooms, setDmRooms] = useState<FirestoreChatRoom[]>([]);
  const [activeDmRoom, setActiveDmRoom] = useState<FirestoreChatRoom | null>(null);
  const [dmStatusNote, setDmStatusNote] = useState<string | null>(null);

  const [messages, setMessages] = useState<FirestoreChatMessage[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(null);
  const [attachedImageUrl, setAttachedImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [dmSearchQuery, setDmSearchQuery] = useState('');
  const [dmSearchResults, setDmSearchResults] = useState<LeaderboardEntry[]>([]);
  const [searchingPlayers, setSearchingPlayers] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const openedDmTargetRef = useRef<string>('');

  useEffect(() => {
    setChannel(initialChannel);
  }, [initialChannel]);

  useEffect(() => {
    if (!firebaseUser) {
      setGlobalRoom(null);
      setActiveDmRoom(null);
      setDmStatusNote(null);
      setRoomError(null);
      setMessages([]);
      setReplyTarget(null);
      setAttachedImageUrl(null);
      openedDmTargetRef.current = '';
    }
  }, [firebaseUser]);

  const myGuild: GuildSummary | null = useMemo(() => {
    if (!state.guildId) return null;
    const found = guilds.find((g) => g.id === state.guildId);
    if (found) return found;
    return {
      id: state.guildId,
      name: state.guildId.replace(/_/g, ' '),
      image: '',
      images: { banner: null, pfp: null },
      rank: 0,
      power: 0,
      memberCount: 1,
      treasury: 0,
      leader: null,
      tier: null,
      nextTier: null,
      perks: null,
    };
  }, [guilds, state.guildId]);

  const guildSlug = useMemo(
    () =>
      (myGuild?.name || 'guild-hall')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-'),
    [myGuild]
  );

  const blockedKeysSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of blockedUsers) {
      if (b.uid) s.add(b.uid);
      if (b.astralUid) s.add(b.astralUid);
    }
    return s;
  }, [blockedUsers]);

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      await signInWithGoogleForFirebase();
      onToast('Cloud Chat connected!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to connect Google Cloud Chat.';
      onToast(
        msg.includes('popup')
          ? 'Please allow popups for this window to connect Google Chat.'
          : msg
      );
    } finally {
      setConnectingGoogle(false);
    }
  };

  useEffect(() => {
    if (!firebaseUser || channel !== 'global') return;
    let active = true;
    setLoadingRoom(true);
    setRoomError(null);
    ensureGlobalChatRoom(firebaseUser.uid)
      .then((room) => {
        if (!active) return;
        setGlobalRoom(room);
      })
      .catch((err) => {
        if (!active) return;
        setRoomError(formatFriendlyFirestoreError(err, 'Unable to open Global Chat.'));
      })
      .finally(() => {
        if (active) setLoadingRoom(false);
      });
    return () => {
      active = false;
    };
  }, [channel, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) {
      setDmRooms([]);
      return;
    }
    return subscribeMyDmRooms(
      firebaseUser.uid,
      (rooms) => setDmRooms(rooms),
      (err) => setRoomError(formatFriendlyFirestoreError(err, 'Unable to load direct messages.'))
    );
  }, [firebaseUser]);

  const openDmWithTarget = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!firebaseUser) return;
      if (targetUid === state.uid) {
        onToast('You cannot direct-message yourself.');
        return;
      }
      setLoadingRoom(true);
      setDmStatusNote(null);
      setRoomError(null);
      setReplyTarget(null);
      setAttachedImageUrl(null);
      try {
        const res = await openOrCreateDmRoom(firebaseUser.uid, targetUid, targetName);
        if (res.status === 'target_not_connected') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `${res.targetName || targetName} hasn't connected Cloud Chat yet. Once they open Realm Chat & connect, you can message them here.`
          );
        } else if (res.status === 'dms_disabled') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `${res.targetName || targetName} has turned off Private DMs in their Settings.`
          );
        } else if (res.status === 'blocked') {
          setActiveDmRoom(null);
          setMessages([]);
          setDmStatusNote(
            `Direct messaging with ${res.targetName || targetName} is unavailable because one of you has blocked the other.`
          );
        } else if (res.room) {
          setActiveDmRoom(res.room);
          onChannelUrlChange?.('dm', targetUid);
        }
      } catch (err) {
        setRoomError(formatFriendlyFirestoreError(err, 'Unable to open DM room.'));
      } finally {
        setLoadingRoom(false);
      }
    },
    [firebaseUser, onChannelUrlChange, onToast, state.uid]
  );

  useEffect(() => {
    if (!firebaseUser || channel !== 'dm' || !initialDmTargetUid) {
      if (!initialDmTargetUid || channel !== 'dm') {
        openedDmTargetRef.current = '';
      }
      return;
    }
    const targetKey = `${firebaseUser.uid}:${initialDmTargetUid}`;
    if (openedDmTargetRef.current === targetKey) return;
    openedDmTargetRef.current = targetKey;
    const matchName =
      initialDmTargetName ||
      leaderboard.find((r) => r.uid === initialDmTargetUid)?.name ||
      initialDmTargetUid;
    void openDmWithTarget(initialDmTargetUid, matchName);
  }, [channel, firebaseUser, initialDmTargetName, initialDmTargetUid, leaderboard, openDmWithTarget]);

  const activeFirestoreRoom =
    channel === 'global' ? globalRoom : channel === 'dm' ? activeDmRoom : null;

  useEffect(() => {
    if (!firebaseUser || !activeFirestoreRoom) {
      setMessages([]);
      return;
    }
    setLoadingRoom(true);
    setRoomError(null);
    const unsub = subscribeRoomMessages(
      activeFirestoreRoom,
      firebaseUser.uid,
      (list) => {
        setMessages(list);
        setLoadingRoom(false);
      },
      (err) => {
        setRoomError(formatFriendlyFirestoreError(err, 'Unable to load room messages.'));
        setLoadingRoom(false);
      }
    );
    return () => unsub();
  }, [activeFirestoreRoom, firebaseUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => {
    const q = dmSearchQuery.trim();
    if (!q) {
      setDmSearchResults([]);
      setSearchingPlayers(false);
      return;
    }
    const localHits = leaderboard.filter(
      (r) =>
        r.uid !== state.uid &&
        (r.name.toLowerCase().includes(q.toLowerCase()) ||
          r.uid.toLowerCase().includes(q.toLowerCase()) ||
          (r.handle && r.handle.toLowerCase().includes(q.toLowerCase())))
    );
    setDmSearchResults(localHits.slice(0, 6));
    let active = true;
    const t = window.setTimeout(() => {
      setSearchingPlayers(true);
      searchBotPlayers(state.settings.botApiUrl, q)
        .then((res) => {
          if (!active) return;
          const combined = [...res.matches];
          const lm = res.lookupMatch;
          if (
            lm &&
            lm.handle &&
            !combined.some((c) => c.uid === lm.handle || c.handle === lm.handle)
          ) {
            combined.unshift({
              uid: lm.handle,
              position: 0,
              name: lm.name,
              handle: lm.username ?? lm.handle,
              level: lm.level ?? 1,
              score: 0,
              display: '',
              rankTitle: lm.rank?.title,
              accent: '#d4af37',
              avatarUrl: lm.avatarUrl,
            });
          }
          setDmSearchResults(combined.filter((r) => r.uid !== state.uid).slice(0, 8));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingPlayers(false);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [dmSearchQuery, leaderboard, state.settings.botApiUrl, state.uid]);

  const handlePickImageFile = (file: File) => {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onToast('Choose a PNG, JPG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 6_000_000) {
      onToast('Image must be smaller than 6 MB.');
      return;
    }
    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) throw new Error('Unable to read image.');

        const uploadTarget = await new Promise<string>((resolve) => {
          if (file.type === 'image/gif' || raw.length <= 450_000) {
            resolve(raw);
            return;
          }
          const img = new Image();
          img.onload = () => {
            const maxDim = 1200;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(raw);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.84));
          };
          img.onerror = () => resolve(raw);
          img.src = raw;
        });

        const uploadedUrl = await uploadChatImageDataUrl(
          state.settings.botApiUrl,
          uploadTarget,
          firebaseUser?.uid
        );
        setAttachedImageUrl(uploadedUrl);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Unable to upload image.');
      } finally {
        setUploadingImage(false);
      }
    };
    reader.onerror = () => {
      setUploadingImage(false);
      onToast('Unable to read image.');
    };
    reader.readAsDataURL(file);
  };

  const handleSendFirestore = async () => {
    if (!firebaseUser || !activeFirestoreRoom || sending) return;
    if (!draft.trim() && !attachedImageUrl) return;
    setSending(true);
    try {
      await sendFirestoreChatMessage(activeFirestoreRoom, firebaseUser, state, draft, {
        ...(replyTarget
          ? {
              replyToId: replyTarget.id,
              replyToSender: replyTarget.senderName,
              replyToSnippet: replyTarget.snippet,
            }
          : {}),
        ...(attachedImageUrl && channel === 'global' ? { imageUrl: attachedImageUrl } : {}),
      });
      setDraft('');
      setReplyTarget(null);
      setAttachedImageUrl(null);
    } catch (err) {
      onToast(formatFriendlyFirestoreError(err, 'Unable to send message.'));
    } finally {
      setSending(false);
    }
  };

  const handleDeleteFirestore = async (msgId: string) => {
    if (!activeFirestoreRoom) return;
    try {
      await deleteFirestoreChatMessage(activeFirestoreRoom.id, msgId);
    } catch (err) {
      onToast(formatFriendlyFirestoreError(err, 'Unable to delete message.'));
    }
  };

  const handleBlockFromStream = async (msg: DiscordStreamMessage) => {
    if (!firebaseUser) return;
    try {
      await blockPlayerInFirestore(firebaseUser.uid, {
        firebaseUid: msg.senderFirebaseUid,
        astralUid: msg.astralUid,
        displayName: msg.senderName,
      });
      onToast(`Blocked ${msg.senderName}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to block hunter.');
    }
  };

  const switchChannel = (next: ChatChannelTab) => {
    setChannel(next);
    setDmStatusNote(null);
    setRoomError(null);
    setReplyTarget(null);
    setAttachedImageUrl(null);
    onChannelUrlChange?.(next, next === 'dm' && !activeDmRoom ? initialDmTargetUid : null);
  };

  const needsCloudConnect = Boolean(state.signedIn && !firebaseUser && channel !== 'guild');
  const isFirebaseModerator =
    firebaseUser?.email?.toLowerCase() === 'northernblader@gmail.com';

  const activeDmOtherUid = useMemo(() => {
    if (!activeDmRoom || !firebaseUser) return undefined;
    return activeDmRoom.memberAUid === firebaseUser.uid
      ? activeDmRoom.memberBUid
      : activeDmRoom.memberAUid;
  }, [activeDmRoom, firebaseUser]);

  const activeDmMatchedBlock = useMemo(() => {
    if (!activeDmOtherUid) return undefined;
    return blockedUsers.find((b) => b.uid === activeDmOtherUid);
  }, [activeDmOtherUid, blockedUsers]);

  const activeDmCanBlock = useMemo(() => {
    if (!activeDmRoom || !activeDmOtherUid || !firebaseUser) return false;
    return canBlockPlayer({
      uid: activeDmOtherUid,
      selfUid: firebaseUser.uid,
      name: activeDmRoom.title,
      isProtectedStaff: activeDmRoom.otherProtectedStaff,
    }).allowed;
  }, [activeDmOtherUid, activeDmRoom, firebaseUser]);

  const streamMessages: DiscordStreamMessage[] = useMemo(
    () =>
      messages.map((m) => ({
        id: m.id,
        senderKey: m.senderAstralUid || m.senderUid,
        senderFirebaseUid: m.senderUid,
        astralUid: m.senderAstralUid || undefined,
        senderName: m.senderName,
        senderAvatar: m.senderAvatar,
        body: m.body,
        replyToId: m.replyToId,
        replyToSender: m.replyToSender,
        replyToSnippet: m.replyToSnippet,
        imageUrl: m.imageUrl,
        moderationFlag: m.moderationFlag,
        createdAtMs: m.createdAtMs,
        canDelete: m.senderUid === firebaseUser?.uid || isFirebaseModerator,
      })),
    [firebaseUser?.uid, isFirebaseModerator, messages]
  );

  const headerTitle =
    channel === 'global'
      ? 'global-realm'
      : channel === 'guild'
        ? guildSlug
        : activeDmRoom?.title || 'direct-messages';

  const headerPrefix = channel === 'dm' ? '@' : '#';

  const headerTopic =
    channel === 'global'
      ? 'Live Astral Realm · Images, replies, Markdown & online emotes'
      : channel === 'guild'
        ? myGuild
          ? `${myGuild.name} private squad hall`
          : 'Members-only guild hall'
        : activeDmRoom
          ? 'Encrypted 1-on-1 direct thread'
          : 'Select or search any hunter to message';

  const showMobileDmDirectory = Boolean(
    channel === 'dm' && state.signedIn && firebaseUser && !activeDmRoom && !dmStatusNote
  );

  const stagePaneKey = `${channel}:${
    channel === 'dm' ? activeDmRoom?.id ?? (dmStatusNote ? 'note' : 'directory') : 'stream'
  }`;

  return (
    <div className="relative flex-1 h-[100dvh] overflow-hidden flex flex-col lg:flex-row bg-[#050507] text-white">
      {/* Subtle engraved top obsidian ambient sheen bridging app canvas into Chats */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 40% at 58% -8%, color-mix(in srgb, var(--gold2) 9%, transparent), transparent 68%)',
        }}
        aria-hidden="true"
      />

      {/* Desktop Frosted Dark Glass Left Rail */}
      <aside className="relative z-10 hidden lg:flex w-[278px] shrink-0 flex-col border-r border-white/[0.07] bg-[#07070c]/92 backdrop-blur-2xl shadow-[inset_-1px_0_0_rgba(255,255,255,0.03)]">
        {/* Realm Bar */}
        <div className="h-13 px-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-bold text-white cursor-pointer whitespace-nowrap transition-colors"
          >
            <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold1)]" />
            <span>Back</span>
          </button>
          <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--gold1)]/75 truncate">
            Astral Comms
          </span>
        </div>

        {/* Scrollable Channel + DM Navigation */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3.5 space-y-5">
          {/* 3 Section Switchers */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/40">
              Realm Channels
            </div>
            <button
              type="button"
              onClick={() => switchChannel('global')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer transition-all ${
                channel === 'global'
                  ? 'bg-gradient-to-r from-[var(--gold2)]/18 via-white/[0.08] to-white/[0.03] backdrop-blur-md border border-[var(--gold2)]/35 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="text-[var(--gold1)] font-bold text-base leading-none">#</span>
              <span className="truncate">Global Realm</span>
            </button>

            <button
              type="button"
              onClick={() => switchChannel('guild')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer transition-all ${
                channel === 'guild'
                  ? 'bg-gradient-to-r from-[var(--gold2)]/18 via-white/[0.08] to-white/[0.03] backdrop-blur-md border border-[var(--gold2)]/35 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="text-[var(--gold1)] font-bold text-base leading-none">#</span>
              <span className="truncate flex-1 text-left">
                {myGuild ? guildSlug : 'Guild Chat'}
              </span>
              {!myGuild && (
                <GoldIcon name="lock" className="w-3.5 h-3.5 text-white/40 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchChannel('dm')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer transition-all ${
                channel === 'dm'
                  ? 'bg-gradient-to-r from-[var(--gold2)]/18 via-white/[0.08] to-white/[0.03] backdrop-blur-md border border-[var(--gold2)]/35 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span className="text-[var(--gold1)] font-bold text-sm leading-none">@</span>
              <span className="truncate flex-1 text-left">Direct Messages</span>
              {dmRooms.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/[0.07] text-[10px] text-white/65 tabular-nums">
                  {dmRooms.length}
                </span>
              )}
            </button>
          </div>

          {/* Direct Messages Directory List */}
          <div className="space-y-2 border-t border-white/[0.06] pt-3.5">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/40">
                DM Conversations
              </span>
            </div>

            {state.signedIn && firebaseUser && (
              <div className="px-0.5">
                <div className="relative">
                  <GoldIcon
                    name="search"
                    className="w-3.5 h-3.5 text-white/35 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={dmSearchQuery}
                    onChange={(e) => {
                      setDmSearchQuery(e.target.value);
                      if (channel !== 'dm') switchChannel('dm');
                    }}
                    placeholder="Find hunter to DM..."
                    aria-label="Search hunter to direct message"
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-black/75 border border-white/[0.09] focus:border-[var(--gold2)]/45 focus:outline-none text-xs text-white placeholder:text-white/35"
                  />
                </div>

                {dmSearchQuery.trim() && (
                  <div className="mt-1.5 space-y-0.5 max-h-48 overflow-y-auto">
                    {searchingPlayers && dmSearchResults.length === 0 ? (
                      <div className="text-[11px] text-white/40 px-2 py-1.5">Searching...</div>
                    ) : dmSearchResults.length === 0 ? (
                      <div className="text-[11px] text-white/40 px-2 py-1.5">No hunters found.</div>
                    ) : (
                      dmSearchResults.map((hunter) => (
                        <button
                          key={hunter.uid}
                          type="button"
                          onClick={() => {
                            setDmSearchQuery('');
                            if (channel !== 'dm') setChannel('dm');
                            void openDmWithTarget(hunter.uid, hunter.name);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.07] text-left cursor-pointer"
                        >
                          <div className="w-6 h-6 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center text-[10px] font-bold">
                            <PlayerAvatarImg
                              src={hunter.avatarUrl}
                              name={hunter.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-xs font-medium text-white truncate flex-1">
                            {hunter.name}
                          </span>
                          <span className="text-[10px] text-white/40 tabular-nums">
                            Lv {hunter.level}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              {dmRooms.length === 0 ? (
                <div className="px-2.5 py-2 text-[11px] text-white/35 leading-relaxed">
                  No active DM threads yet. Search any hunter above to start one.
                </div>
              ) : (
                dmRooms.map((room) => {
                  const selected = channel === 'dm' && activeDmRoom?.id === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        setChannel('dm');
                        setDmStatusNote(null);
                        setRoomError(null);
                        setReplyTarget(null);
                        setActiveDmRoom(room);
                        onChannelUrlChange?.('dm', null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-white/[0.1] border border-white/[0.1] text-white'
                          : 'text-white/60 hover:text-white hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center text-[10px]">
                          <PlayerAvatarImg
                            src={room.otherAvatar}
                            name={room.title}
                            className="w-full h-full object-cover"
                          />
                        </span>
                        <span className="truncate">{room.title}</span>
                      </span>
                      <span className="text-[10px] text-white/35 tabular-nums shrink-0">
                        {formatDiscordCompactTime(room.updatedAtMs)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Bottom-Left Status Dock */}
        <div className="h-14 px-3 border-t border-white/[0.06] bg-[#040406] flex items-center justify-between gap-2 shrink-0">
          {state.signedIn ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-8 h-8 rounded-full overflow-hidden bg-white/[0.08] shrink-0 flex items-center justify-center text-xs font-extrabold">
                  <PlayerAvatarImg
                    src={state.pfpUrl}
                    name={state.settings.name || 'A'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {state.settings.name}
                  </div>
                  <div className="text-[10px] text-white/45 truncate">
                    {firebaseUser ? 'Cloud Online' : 'Account Signed In'}
                  </div>
                </div>
              </div>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void signOutFirebase()}
                  title="Disconnect Cloud Chat"
                  aria-label="Disconnect Cloud Chat"
                  className="px-2 py-1 rounded text-[10px] font-semibold text-white/45 hover:text-white hover:bg-white/[0.06] cursor-pointer shrink-0"
                >
                  Sign out
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireLogin}
              className="w-full py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-white cursor-pointer"
            >
              Sign in to Astral
            </button>
          )}
        </div>
      </aside>

      {/* Main Chat Column */}
      <div className="relative z-10 flex-1 min-w-0 min-h-0 flex flex-col bg-transparent">
        {/* Mobile Header + 3-Section Switcher */}
        <header className="lg:hidden shrink-0 bg-[#07070c]/95 backdrop-blur-2xl border-b border-white/[0.07]">
          <div className="h-12 px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-bold text-white cursor-pointer shrink-0 transition-colors"
              >
                <GoldIcon name="back" className="w-3.5 h-3.5 text-[var(--gold1)]" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[var(--gold1)] font-extrabold text-sm">{headerPrefix}</span>
                <span className="text-sm font-bold text-white truncate">{headerTitle}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {channel === 'dm' && activeDmRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveDmRoom(null);
                    setDmStatusNote(null);
                    onChannelUrlChange?.('dm', null);
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-white/90 cursor-pointer whitespace-nowrap"
                >
                  All DMs
                </button>
              )}

              {channel === 'dm' && activeDmRoom && activeDmCanBlock && activeDmOtherUid && firebaseUser && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeDmMatchedBlock) {
                      void unblockPlayerInFirestore(firebaseUser.uid, activeDmMatchedBlock.uid)
                        .then(() => onToast(`Unblocked ${activeDmRoom.title}.`))
                        .catch((err) => onToast(err instanceof Error ? err.message : 'Unable to unblock.'));
                    } else {
                      void blockPlayerInFirestore(firebaseUser.uid, {
                        firebaseUid: activeDmOtherUid,
                        astralUid: activeDmRoom.otherAstralUid,
                        displayName: activeDmRoom.title,
                        isProtectedStaff: activeDmRoom.otherProtectedStaff,
                      })
                        .then(() => {
                          onToast(`Blocked ${activeDmRoom.title}.`);
                          setActiveDmRoom(null);
                        })
                        .catch((err) => onToast(err instanceof Error ? err.message : 'Unable to block.'));
                    }
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/[0.06] text-white/75 hover:text-rose-300 cursor-pointer"
                >
                  {activeDmMatchedBlock ? 'Unblock' : 'Block'}
                </button>
              )}

              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void signOutFirebase()}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-white/50 hover:text-white hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Mobile 3-Section Segmented Bar */}
          <div className="px-3 pb-2.5">
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/70 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
              role="tablist"
              aria-label="Chat sections"
            >
              {(
                [
                  { id: 'global', label: 'Global' },
                  { id: 'dms', tabId: 'dm', label: dmRooms.length > 0 ? `DMs (${dmRooms.length})` : 'DMs' },
                  { id: 'guild', label: 'Guild Chat' },
                ] as const
              ).map((item) => {
                const tabId = 'tabId' in item ? item.tabId : item.id;
                const active = channel === tabId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchChannel(tabId)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold truncate cursor-pointer transition-all ${
                      active
                        ? 'bg-gradient-to-b from-white/[0.13] to-white/[0.06] text-[var(--gold1)] shadow-sm border border-[var(--gold2)]/35'
                        : 'text-white/50 hover:text-white/85 border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Desktop Channel Top Bar */}
        <header className="hidden lg:flex h-13 px-5 border-b border-white/[0.07] bg-[#07070c]/85 backdrop-blur-xl items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[var(--gold1)] font-extrabold text-lg leading-none">
              {headerPrefix}
            </span>
            <h1 className="text-sm font-bold text-white truncate">{headerTitle}</h1>
            <span className="text-white/20">·</span>
            <span className="text-xs text-white/45 truncate">{headerTopic}</span>
          </div>

          {channel === 'dm' && activeDmRoom && activeDmCanBlock && activeDmOtherUid && firebaseUser && (
            <button
              type="button"
              onClick={() => {
                if (activeDmMatchedBlock) {
                  void unblockPlayerInFirestore(firebaseUser.uid, activeDmMatchedBlock.uid)
                    .then(() => onToast(`Unblocked ${activeDmRoom.title}.`))
                    .catch((err) => onToast(err instanceof Error ? err.message : 'Unable to unblock.'));
                } else {
                  void blockPlayerInFirestore(firebaseUser.uid, {
                    firebaseUid: activeDmOtherUid,
                    astralUid: activeDmRoom.otherAstralUid,
                    displayName: activeDmRoom.title,
                    isProtectedStaff: activeDmRoom.otherProtectedStaff,
                  })
                    .then(() => {
                      onToast(`Blocked ${activeDmRoom.title}.`);
                      setActiveDmRoom(null);
                    })
                    .catch((err) => onToast(err instanceof Error ? err.message : 'Unable to block.'));
                }
              }}
              className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.1] hover:border-rose-400/40 text-xs font-semibold text-white/75 hover:text-rose-200 cursor-pointer shrink-0 transition-colors"
            >
              {activeDmMatchedBlock ? 'Unblock Hunter' : 'Block Hunter'}
            </button>
          )}
        </header>

        {/* Stage Content (glides smoothly when switching Global / DMs / Guild Chat) */}
        <div key={stagePaneKey} className="chat-pane-enter flex-1 min-h-0 flex flex-col">
        {!state.signedIn ? (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-transparent">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.05] backdrop-blur-md border border-white/[0.09] flex items-center justify-center text-[var(--gold1)]">
              <GoldIcon name="chat" className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-white">Sign in to Join Realm Chat</h2>
            <p className="text-xs sm:text-sm text-white/50 max-w-md">
              Sign in with your Astral hunter account first so your name, level, guild hall, and Style Studio look carry into every conversation.
            </p>
            <button
              type="button"
              onClick={onRequireLogin}
              className="btn-gold px-6 py-2.5 text-xs cursor-pointer"
            >
              Sign in to Astral Account
            </button>
          </div>
        ) : channel === 'guild' ? (
          myGuild ? (
            <GuildChatPanel
              state={state}
              guildId={myGuild.id}
              guildName={myGuild.name}
              playerStyles={playerStyles}
              embedded
              onRequireLogin={onRequireLogin}
              onOpenPlayer={onOpenPlayer}
              onToast={onToast}
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-transparent">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-white/70">
                <GoldIcon name="lock" className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-extrabold text-white">Guild Chat Locked</h2>
              <p className="text-xs sm:text-sm text-white/50 max-w-md">
                You must belong to a guild to view or message in Guild Chat. Join a guild in Astral Town to unlock your private squad hall.
              </p>
              <button
                type="button"
                onClick={onOpenGuilds}
                className="btn-outline-gold px-5 py-2 text-xs cursor-pointer"
              >
                Browse Guild Halls
              </button>
            </div>
          )
        ) : needsCloudConnect ? (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-transparent">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.05] backdrop-blur-md border border-white/[0.09] flex items-center justify-center text-[var(--gold1)]">
              <GoldIcon name="sparkle" className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-white">Connect Cloud Chat</h2>
              <p className="text-xs sm:text-sm text-white/50 max-w-md">
                Signed in as <strong className="text-[var(--gold1)]">{state.settings.name}</strong>. Link Google once to unlock Global Realm, media sharing, reactions, and 1-on-1 DMs.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={connectingGoogle}
                onClick={() => void handleConnectGoogle()}
                className="btn-gold px-6 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {connectingGoogle ? 'Connecting...' : 'Continue with Google'}
              </button>
              {myGuild && (
                <button
                  type="button"
                  onClick={() => switchChannel('guild')}
                  className="btn-outline-gold px-5 py-2.5 text-xs font-bold cursor-pointer"
                >
                  Open #{guildSlug} Instead
                </button>
              )}
            </div>
          </div>
        ) : showMobileDmDirectory ? (
          /* Mobile DM People List + Search Stage */
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 bg-transparent pb-24">
            <div className="relative">
              <GoldIcon
                name="search"
                className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={dmSearchQuery}
                onChange={(e) => setDmSearchQuery(e.target.value)}
                placeholder="Search any hunter name or UID..."
                aria-label="Search hunter to direct message"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#0c0c12]/90 border border-white/[0.1] focus:border-[var(--gold2)]/50 focus:outline-none text-sm text-white placeholder:text-white/35"
              />
            </div>

            {dmSearchQuery.trim() ? (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45 px-1">
                  Search Results
                </div>
                {searchingPlayers && dmSearchResults.length === 0 ? (
                  <div className="text-xs text-white/45 px-2 py-4">Searching hunters...</div>
                ) : dmSearchResults.length === 0 ? (
                  <div className="text-xs text-white/45 px-2 py-4">No matching hunters found.</div>
                ) : (
                  dmSearchResults.map((hunter) => (
                    <button
                      key={hunter.uid}
                      type="button"
                      onClick={() => {
                        setDmSearchQuery('');
                        void openDmWithTarget(hunter.uid, hunter.name);
                      }}
                      className="w-full rounded-2xl bg-white/[0.035] hover:bg-white/[0.07] border border-white/[0.07] px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-full overflow-hidden bg-white/[0.08] shrink-0">
                          <PlayerAvatarImg
                            src={hunter.avatarUrl}
                            name={hunter.name}
                            className="w-full h-full object-cover"
                          />
                        </span>
                        <div className="min-w-0 text-left">
                          <div className="text-sm font-bold text-white truncate">{hunter.name}</div>
                          <div className="text-[11px] text-white/50 tabular-nums">Lv {hunter.level}</div>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[var(--gold1)] shrink-0">Message →</span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45 px-1">
                  Your Direct Messages ({dmRooms.length})
                </div>
                {dmRooms.length === 0 ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 text-center text-xs text-white/50 leading-relaxed">
                    No direct conversations yet. Search any hunter above or tap Direct Message on a player profile.
                  </div>
                ) : (
                  dmRooms.map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        setDmStatusNote(null);
                        setRoomError(null);
                        setActiveDmRoom(room);
                        onChannelUrlChange?.('dm', null);
                      }}
                      className="w-full rounded-2xl bg-white/[0.035] hover:bg-white/[0.07] border border-white/[0.07] px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-full overflow-hidden bg-white/[0.08] shrink-0">
                          <PlayerAvatarImg
                            src={room.otherAvatar}
                            name={room.title}
                            className="w-full h-full object-cover"
                          />
                        </span>
                        <div className="min-w-0 text-left">
                          <div className="text-sm font-bold text-white truncate">{room.title}</div>
                          <div className="text-[11px] text-white/45 truncate">
                            Tap to open encrypted DM
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                        {formatDiscordCompactTime(room.updatedAtMs)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <DiscordMessageStream
              channelTitle={headerTitle}
              channelPrefix={headerPrefix}
              channelDescription={
                channel === 'global'
                  ? 'Real-time global Astral server. Share images, Markdown, replies, reactions, and online emotes.'
                  : activeDmRoom
                    ? `Private real-time thread with ${activeDmRoom.title}.`
                    : 'Pick a conversation from the DM list or search any hunter by name or UID.'
              }
              roomId={activeFirestoreRoom?.id}
              myFirebaseUid={firebaseUser?.uid}
              messages={streamMessages}
              loading={loadingRoom}
              error={roomError}
              statusNote={
                dmStatusNote ||
                (channel === 'dm' && !activeDmRoom
                  ? 'Select a conversation on the left or search any hunter to begin.'
                  : null)
              }
              emptyPrompt="No messages here yet. Drop an emote or say hello!"
              playerStyles={playerStyles}
              currentPlayerName={state.settings.name}
              chatStyle={state.settings.chatStyle}
              enableMarkdown={state.settings.enableMarkdown}
              largeEmotes={state.settings.largeEmotes}
              showChatImages={state.settings.showChatImages}
              blurChatImages={state.settings.blurChatImages}
              blockedSenderKeys={blockedKeysSet}
              onOpenPlayer={onOpenPlayer}
              onReplyMessage={(m) => {
                setReplyTarget({
                  id: m.id,
                  senderName: m.senderName,
                  snippet: formatReplySnippet(m.body, 96),
                });
                window.setTimeout(() => composerInputRef.current?.focus(), 10);
              }}
              onReplyMention={(name) => {
                const tag = `@${name.trim().replace(/\s+/g, '')} `;
                setDraft((prev) => `${prev ? `${prev.trimEnd()} ` : ''}${tag}`.slice(0, 500));
                window.setTimeout(() => composerInputRef.current?.focus(), 10);
              }}
              onBlockSender={(m) => void handleBlockFromStream(m)}
              onReportMessage={(m) =>
                onToast(`Reported message from ${m.senderName} to Astral moderators.`)
              }
              onDeleteMessage={(id) => void handleDeleteFirestore(id)}
              endRef={messagesEndRef}
            />

            <DiscordComposer
              draft={draft}
              onChangeDraft={setDraft}
              onSend={() => void handleSendFirestore()}
              disabled={!activeFirestoreRoom}
              sending={sending}
              enterToSend={state.settings.enterToSend}
              allowImages={channel === 'global'}
              attachedImageUrl={attachedImageUrl}
              uploadingImage={uploadingImage}
              onPickImageFile={handlePickImageFile}
              onAttachImageUrl={(url) => setAttachedImageUrl(url)}
              onClearImage={() => setAttachedImageUrl(null)}
              replyTarget={replyTarget}
              onClearReply={() => setReplyTarget(null)}
              placeholder={
                activeFirestoreRoom
                  ? `Message ${headerPrefix}${headerTitle}`
                  : 'Select a hunter to start messaging...'
              }
              ariaLabel={`Message ${headerPrefix}${headerTitle}`}
              inputRef={composerInputRef}
            />
          </>
        )}
        </div>
      </div>
    </div>
  );
}
