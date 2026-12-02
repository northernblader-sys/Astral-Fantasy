import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerCosmetics } from '../data/goldStylePack';
import { formatReplySnippet } from '../engine/emotes';
import type { PlayerState } from '../engine/gameRules';
import {
  deleteGuildChatMessage,
  fetchGuildChatMessages,
  postGuildChatMessage,
  type GuildChatMessage,
} from '../services/botApi';
import { DiscordComposer, type ComposerReplyTarget } from './DiscordComposer';
import {
  DiscordMessageStream,
  type DiscordStreamMessage,
} from './DiscordMessageStream';
import { GoldIcon } from './Icons';

interface GuildChatPanelProps {
  state: PlayerState;
  guildId: string;
  guildName: string;
  playerStyles?: Record<string, PlayerCosmetics>;
  embedded?: boolean;
  onRequireLogin: () => void;
  onOpenPlayer?: (uid: string) => void;
  onToast?: (msg: string) => void;
}

export function GuildChatPanel({
  state,
  guildId,
  guildName,
  playerStyles = {},
  embedded = false,
  onRequireLogin,
  onOpenPlayer,
  onToast,
}: GuildChatPanelProps) {
  const apiBase = state.settings.botApiUrl;
  const [messages, setMessages] = useState<GuildChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());
  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastTsRef = useRef<number>(0);

  // Strictly enforce guild membership: non-members cannot view or post in another guild
  const isMyGuild = Boolean(state.signedIn && state.guildId && state.guildId === guildId);
  const canModerate = Boolean(state.isMod || state.isAdmin || state.role === 'owner');
  const channelSlug = guildName.trim().toLowerCase().replace(/\s+/g, '-') || 'guild-hall';

  const loadInitial = useCallback(async () => {
    if (!state.signedIn || !isMyGuild) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchGuildChatMessages(apiBase, guildId, 0);
      setMessages(list);
      lastTsRef.current = list.length > 0 ? list[list.length - 1].createdAt : 0;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load guild chat.');
    } finally {
      setLoading(false);
    }
  }, [apiBase, guildId, isMyGuild, state.signedIn]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!state.signedIn || !isMyGuild) return;
    const timer = window.setInterval(() => {
      fetchGuildChatMessages(apiBase, guildId, lastTsRef.current)
        .then((incoming) => {
          if (incoming.length === 0) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of incoming) {
              if (!seen.has(m.id)) {
                seen.add(m.id);
                merged.push(m);
              }
            }
            merged.sort((a, b) => a.createdAt - b.createdAt);
            if (merged.length > 0) {
              lastTsRef.current = merged[merged.length - 1].createdAt;
            }
            return merged;
          });
        })
        .catch(() => {
          // keep quiet on background poll failures
        });
    }, 2800);
    return () => window.clearInterval(timer);
  }, [apiBase, guildId, isMyGuild, state.signedIn]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const saved = await postGuildChatMessage(
        apiBase,
        guildId,
        body,
        replyTarget
          ? {
              replyToId: replyTarget.id,
              replyToSender: replyTarget.senderName,
              replyToSnippet: replyTarget.snippet,
            }
          : undefined
      );
      setDraft('');
      setReplyTarget(null);
      setMessages((prev) => {
        if (prev.some((m) => m.id === saved.id)) return prev;
        const next = [...prev, saved].sort((a, b) => a.createdAt - b.createdAt);
        lastTsRef.current = Math.max(lastTsRef.current, saved.createdAt);
        return next;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send message.';
      onToast?.(msg);
      setErrorMsg(msg);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId: string) => {
    if (deletingIds.has(msgId)) return;
    setDeletingIds((prev) => new Set(prev).add(msgId));
    try {
      await deleteGuildChatMessage(apiBase, guildId, msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not delete message.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(msgId);
        return next;
      });
    }
  };

  const handleReplyMessage = (msg: DiscordStreamMessage) => {
    setReplyTarget({
      id: msg.id,
      senderName: msg.senderName,
      snippet: formatReplySnippet(msg.body, 96),
    });
    window.setTimeout(() => inputRef.current?.focus(), 10);
  };

  const streamMessages: DiscordStreamMessage[] = useMemo(
    () =>
      messages.map((m) => ({
        id: m.id,
        senderKey: m.senderUid,
        astralUid: m.senderUid,
        senderName: m.senderName,
        senderAvatar: m.senderAvatar,
        body: m.body,
        replyToId: m.replyToId,
        replyToSender: m.replyToSender,
        replyToSnippet: m.replyToSnippet,
        createdAtMs: m.createdAt,
        canDelete: m.senderUid === state.uid || canModerate,
      })),
    [canModerate, messages, state.uid]
  );

  if (!state.signedIn) {
    return (
      <div
        className={`${
          embedded ? 'flex-1 min-h-0' : 'border-t border-b border-white/[0.06] py-14 -mx-4 sm:-mx-6'
        } bg-[#050507] flex flex-col items-center justify-center p-8 text-center space-y-3`}
      >
        <div className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-[var(--gold1)]">
          <GoldIcon name="chat" className="w-5 h-5" />
        </div>
        <h3 className="text-base font-extrabold text-white">#{channelSlug}</h3>
        <p className="text-xs text-white/50 max-w-sm">
          Sign in with your Astral hunter account to read and chat with fellow {guildName} members.
        </p>
        <button type="button" onClick={onRequireLogin} className="btn-gold px-5 py-2 text-xs cursor-pointer">
          Sign in to Chat
        </button>
      </div>
    );
  }

  if (!isMyGuild) {
    return (
      <div
        className={`${
          embedded ? 'flex-1 min-h-0' : 'border-t border-b border-white/[0.06] py-14 -mx-4 sm:-mx-6'
        } bg-[#050507] flex flex-col items-center justify-center p-8 text-center space-y-2.5`}
      >
        <div className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/70">
          <GoldIcon name="lock" className="w-5 h-5" />
        </div>
        <h3 className="text-base font-extrabold text-white">Members-Only Guild Hall</h3>
        <p className="text-xs text-white/50 max-w-sm">
          You are not a member of {guildName}. Only active guild members can message in #{channelSlug}.
        </p>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'flex-1 min-h-0 flex flex-col bg-[#050507]'
          : '-mx-4 sm:-mx-6 h-[540px] sm:h-[600px] border-t border-white/[0.06] flex flex-col bg-[#050507]'
      }
    >
      {!embedded && (
        <div className="h-12 px-4 sm:px-6 border-b border-white/[0.06] bg-[#040406] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-white/40 font-extrabold text-base">#</span>
            <span className="text-sm font-bold text-white truncate">{channelSlug}</span>
            <span className="hidden sm:inline text-xs text-white/40 truncate">
              · {guildName} Squad Channel
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadInitial()}
            className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.11] text-[11px] font-semibold text-white/80 cursor-pointer shrink-0"
          >
            Refresh
          </button>
        </div>
      )}

      <DiscordMessageStream
        channelTitle={channelSlug}
        channelPrefix="#"
        channelDescription={`Private hall for ${guildName} hunters. Supports Markdown (**bold**, ||spoiler||), replies, and live online emotes.`}
        messages={streamMessages}
        loading={loading}
        error={errorMsg}
        emptyPrompt={`No messages in #${channelSlug} yet. Break the ice!`}
        playerStyles={playerStyles}
        currentPlayerName={state.settings.name}
        chatStyle={state.settings.chatStyle}
        enableMarkdown={state.settings.enableMarkdown}
        largeEmotes={state.settings.largeEmotes}
        showChatImages={state.settings.showChatImages}
        blurChatImages={state.settings.blurChatImages}
        onOpenPlayer={onOpenPlayer}
        onReplyMessage={handleReplyMessage}
        onReplyMention={(name) => {
          setDraft((prev) => `${prev ? `${prev.trimEnd()} ` : ''}@${name.replace(/\s+/g, '')} `.slice(0, 500));
          window.setTimeout(() => inputRef.current?.focus(), 10);
        }}
        onDeleteMessage={(id) => void handleDelete(id)}
        onRetry={() => void loadInitial()}
        endRef={listEndRef}
      />

      <DiscordComposer
        draft={draft}
        onChangeDraft={setDraft}
        onSend={() => void handleSend()}
        sending={sending}
        enterToSend={state.settings.enterToSend}
        replyTarget={replyTarget}
        onClearReply={() => setReplyTarget(null)}
        placeholder={`Message #${channelSlug}`}
        ariaLabel={`Message #${channelSlug}`}
        inputRef={inputRef}
      />
    </div>
  );
}
