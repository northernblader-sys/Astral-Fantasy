import React, { useEffect, useMemo, useState } from 'react';
import {
  getEffectivePlayerCosmetics,
  getGoldTagById,
  type PlayerCosmetics,
} from '../data/goldStylePack';
import {
  formatDiscordCompactTime,
  formatDiscordDayDivider,
  formatDiscordHeaderTime,
  isJumboEmoteOnly,
  isSameCalendarDay,
  parseDiscordMarkdown,
  parseMessageSegments,
  shouldGroupChatMessages,
  type DiscordInlineNode,
} from '../engine/emotes';
import { canBlockPlayer, type ChatVisualStyle } from '../engine/gameRules';
import {
  subscribeMessageReactions,
  toggleFirestoreReaction,
  type ChatReactionSummary,
} from '../services/chatService';
import { GoldTagChip, StyledPlayerName } from './GoldElements';
import { GoldIcon, PlayerAvatarImg } from './Icons';

export interface DiscordStreamMessage {
  id: string;
  senderKey: string;
  senderFirebaseUid?: string;
  astralUid?: string;
  senderName: string;
  senderAvatar?: string;
  body: string;
  replyToId?: string;
  replyToSender?: string;
  replyToSnippet?: string;
  imageUrl?: string;
  moderationFlag?: 'clean' | 'sensitive';
  createdAtMs: number;
  canDelete: boolean;
}

interface DiscordMessageStreamProps {
  channelTitle: string;
  channelPrefix: '#' | '@';
  channelDescription: string;
  roomId?: string;
  myFirebaseUid?: string | null;
  messages: DiscordStreamMessage[];
  loading: boolean;
  error: string | null;
  statusNote?: string | null;
  emptyPrompt: string;
  playerStyles: Record<string, PlayerCosmetics>;
  currentPlayerName?: string;
  chatStyle?: ChatVisualStyle;
  enableMarkdown?: boolean;
  largeEmotes?: boolean;
  showChatImages?: boolean;
  blurChatImages?: boolean;
  blockedSenderKeys?: Set<string>;
  onOpenPlayer?: (uid: string) => void;
  onReplyMessage?: (msg: DiscordStreamMessage) => void;
  onReplyMention: (senderName: string) => void;
  onBlockSender?: (msg: DiscordStreamMessage) => void;
  onReportMessage?: (msg: DiscordStreamMessage) => void;
  onDeleteMessage?: (id: string) => void;
  onRetry?: () => void;
  endRef: React.RefObject<HTMLDivElement | null>;
}

const QUICK_REACTION_EMOJIS = ['🔥', '❤️', '😂', '🥺', '👍', '✨'];

function EmoteInlineImage({
  url,
  urlLarge,
  name,
  jumbo,
}: {
  url: string;
  urlLarge: string;
  name: string;
  jumbo: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url, urlLarge]);

  if (failed) {
    return (
      <span className="inline-block px-1 py-0.5 rounded bg-white/[0.06] text-[11px] font-mono text-white/70 align-middle">
        :{name}:
      </span>
    );
  }

  return (
    <img
      src={jumbo ? urlLarge : url}
      alt={`:${name}:`}
      title={`:${name}:`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={
        jumbo
          ? 'inline-block w-11 h-11 sm:w-12 sm:h-12 object-contain align-middle mx-0.5 my-0.5 select-none'
          : 'inline-block w-6 h-6 object-contain align-middle mx-0.5 -mt-0.5 select-none'
      }
    />
  );
}

function SpoilerSpan({ children }: { children: React.ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setRevealed((v) => !v)}
      title={revealed ? 'Hide spoiler' : 'Reveal spoiler'}
      className={`inline px-1.5 py-0.5 rounded transition-colors cursor-pointer align-baseline ${
        revealed
          ? 'bg-white/[0.09] text-[#e4e6eb]'
          : 'bg-white/[0.16] text-transparent hover:bg-white/[0.22] select-none'
      }`}
    >
      <span className={revealed ? '' : 'opacity-0'}>{children}</span>
    </button>
  );
}

function renderInlineNodes(
  nodes: DiscordInlineNode[],
  jumbo: boolean,
  keyPrefix = 'n'
): React.ReactNode {
  return nodes.map((node, idx) => {
    const k = `${keyPrefix}_${idx}`;
    switch (node.type) {
      case 'emote':
        return (
          <EmoteInlineImage
            key={k}
            url={node.url}
            urlLarge={node.urlLarge}
            name={node.name}
            jumbo={jumbo}
          />
        );
      case 'bold':
        return <strong key={k} className="font-extrabold text-white">{renderInlineNodes(node.children, jumbo, k)}</strong>;
      case 'italic':
        return <em key={k} className="italic">{renderInlineNodes(node.children, jumbo, k)}</em>;
      case 'bold_italic':
        return <strong key={k} className="font-extrabold italic text-white">{renderInlineNodes(node.children, jumbo, k)}</strong>;
      case 'underline':
        return <span key={k} className="underline underline-offset-2">{renderInlineNodes(node.children, jumbo, k)}</span>;
      case 'strike':
        return <s key={k} className="line-through text-white/50">{renderInlineNodes(node.children, jumbo, k)}</s>;
      case 'spoiler':
        return <SpoilerSpan key={k}>{renderInlineNodes(node.children, jumbo, k)}</SpoilerSpan>;
      case 'code':
        return (
          <code
            key={k}
            className="px-1.5 py-0.5 rounded bg-[#0c0c12] border border-white/[0.09] font-mono text-[12px] text-[#f5df9c]"
          >
            {node.value}
          </code>
        );
      case 'mention':
        return (
          <span
            key={k}
            className="px-1 py-0.5 rounded bg-[var(--gold2)]/20 text-[var(--gold1)] font-semibold"
          >
            {node.value}
          </span>
        );
      case 'channel':
        return (
          <span
            key={k}
            className="px-1 py-0.5 rounded bg-[#5865f2]/20 text-[#9aa5ff] font-semibold"
          >
            {node.value}
          </span>
        );
      case 'text':
      default:
        if (/^https?:\/\/[^\s<>]+$/i.test(node.value)) {
          return (
            <a
              key={k}
              href={node.value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#8cb4ff] hover:underline break-all"
            >
              {node.value}
            </a>
          );
        }
        return <React.Fragment key={k}>{node.value}</React.Fragment>;
    }
  });
}

function MessageReactionBar({
  roomId,
  messageId,
  myFirebaseUid,
}: {
  roomId: string;
  messageId: string;
  myFirebaseUid: string;
}) {
  const [reactions, setReactions] = useState<ChatReactionSummary[]>([]);

  useEffect(() => {
    return subscribeMessageReactions(roomId, messageId, myFirebaseUid, setReactions);
  }, [myFirebaseUid, messageId, roomId]);

  if (reactions.length === 0) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {reactions.map((rx) => (
        <button
          key={rx.emoji}
          type="button"
          onClick={() => void toggleFirestoreReaction(roomId, messageId, myFirebaseUid, rx.emoji)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums border cursor-pointer transition-colors ${
            rx.reactedByMe
              ? 'bg-[var(--gold2)]/20 border-[var(--gold1)]/55 text-[var(--gold1)]'
              : 'bg-white/[0.05] border-white/[0.09] text-white/80 hover:bg-white/[0.1]'
          }`}
        >
          <span>{rx.emoji}</span>
          <span>{rx.count}</span>
        </button>
      ))}
    </div>
  );
}

function formatReadableCopyText(body: string): string {
  return body.replace(
    /\[\[emote:(?:7tv|ffz|bttv):[a-zA-Z0-9_-]{1,48}:([a-zA-Z0-9_~!.-]{1,40})\]\]/g,
    ':$1:'
  );
}

export function DiscordMessageStream({
  channelTitle,
  channelPrefix,
  channelDescription,
  roomId,
  myFirebaseUid,
  messages,
  loading,
  error,
  statusNote,
  emptyPrompt,
  playerStyles,
  currentPlayerName,
  chatStyle = 'glass',
  enableMarkdown = true,
  largeEmotes = true,
  showChatImages = true,
  blurChatImages = false,
  blockedSenderKeys,
  onOpenPlayer,
  onReplyMessage,
  onReplyMention,
  onBlockSender,
  onReportMessage,
  onDeleteMessage,
  onRetry,
  endRef,
}: DiscordMessageStreamProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [revealedImages, setRevealedImages] = useState<Set<string>>(() => new Set());
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const visibleMessages = useMemo(() => {
    if (!blockedSenderKeys || blockedSenderKeys.size === 0) return messages;
    return messages.filter(
      (m) =>
        !blockedSenderKeys.has(m.senderKey) &&
        !(m.senderFirebaseUid && blockedSenderKeys.has(m.senderFirebaseUid)) &&
        !(m.astralUid && blockedSenderKeys.has(m.astralUid))
    );
  }, [blockedSenderKeys, messages]);

  const handleCopy = (msg: DiscordStreamMessage) => {
    const clean = formatReadableCopyText(msg.body);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(clean).catch(() => {});
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 1500);
    }
  };

  const myMentionNeedle = useMemo(() => {
    const n = (currentPlayerName || '').trim().replace(/\s+/g, '');
    return n ? `@${n.toLowerCase()}` : '';
  }, [currentPlayerName]);

  const glassMode = chatStyle === 'glass';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#050507] flex flex-col justify-between">
      <div className="flex-1 flex flex-col justify-end py-4">
        {statusNote ? (
          <div className="my-auto py-12 px-6 text-center max-w-md mx-auto space-y-2.5">
            <div className="w-12 h-12 mx-auto rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[var(--gold1)]">
              <GoldIcon name="chat" className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-white/85">{channelTitle}</p>
            <p className="text-xs text-white/50 leading-relaxed">{statusNote}</p>
          </div>
        ) : loading && visibleMessages.length === 0 ? (
          <div className="px-4 sm:px-6 space-y-5 my-auto">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3.5 animate-pulse">
                <div className="w-10 h-10 rounded-full bg-white/[0.06] shrink-0" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-3 w-28 rounded bg-white/[0.08]" />
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="my-auto py-12 px-6 text-center space-y-3">
            <p className="text-xs font-semibold text-[var(--bad)]">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Discord Channel Intro Header */}
            <div className="px-4 sm:px-6 pt-4 pb-5 border-b border-white/[0.06] mb-2">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.05] backdrop-blur-md border border-white/[0.09] flex items-center justify-center text-2xl font-extrabold text-[var(--gold1)] mb-3">
                {channelPrefix}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                {channelPrefix === '#'
                  ? `Welcome to #${channelTitle}!`
                  : `Beginning of direct messages with ${channelTitle}`}
              </h2>
              <p className="text-xs text-white/50 mt-1 leading-relaxed">{channelDescription}</p>
            </div>

            {visibleMessages.length === 0 ? (
              <div className="py-10 px-6 text-center text-xs text-white/40">
                {emptyPrompt}
              </div>
            ) : (
              <div className="pb-2">
                {visibleMessages.map((msg, idx) => {
                  const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                  const showDayDivider =
                    !prev || !isSameCalendarDay(prev.createdAtMs, msg.createdAtMs);
                  const grouped =
                    !showDayDivider && !msg.replyToSender && shouldGroupChatMessages(prev, msg);

                  const astralKey = msg.astralUid || '';
                  const style = astralKey ? playerStyles[astralKey] : undefined;
                  const cosmetics = style
                    ? getEffectivePlayerCosmetics(astralKey, true, playerStyles)
                    : null;
                  const customTag = cosmetics?.tagIds?.[0]
                    ? getGoldTagById(cosmetics.tagIds[0])
                    : undefined;

                  const segments = parseMessageSegments(msg.body);
                  const jumbo = Boolean(largeEmotes && !msg.imageUrl && isJumboEmoteOnly(segments));
                  const blocks = parseDiscordMarkdown(msg.body, enableMarkdown);

                  const mentionsMe = Boolean(
                    myMentionNeedle &&
                      msg.body.toLowerCase().includes(myMentionNeedle)
                  );
                  const isReactionLive = Boolean(
                    roomId && myFirebaseUid && idx >= Math.max(0, visibleMessages.length - 30)
                  );
                  const canBlockThisSender = Boolean(
                    onBlockSender &&
                      msg.senderFirebaseUid &&
                      msg.senderFirebaseUid !== myFirebaseUid &&
                      canBlockPlayer({
                        uid: msg.senderFirebaseUid,
                        selfUid: myFirebaseUid,
                        name: msg.senderName,
                      }).allowed
                  );

                  const shouldBlurImg = Boolean(
                    (blurChatImages || msg.moderationFlag === 'sensitive') &&
                      !revealedImages.has(msg.id)
                  );

                  const renderBodyContent = () => (
                    <>
                      {msg.body && (
                        <div className="text-[14px] leading-[1.45] text-[#e4e6eb] break-words space-y-1">
                          {blocks.map((blk, bIdx) => {
                            if (blk.type === 'codeblock') {
                              return (
                                <pre
                                  key={bIdx}
                                  className="my-1 p-2.5 rounded-xl bg-[#07070b] border border-white/[0.08] font-mono text-[12px] text-[#e7e2d3] overflow-x-auto"
                                >
                                  {blk.lang && (
                                    <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1">
                                      {blk.lang}
                                    </div>
                                  )}
                                  <code>{blk.value}</code>
                                </pre>
                              );
                            }
                            if (blk.type === 'quote') {
                              return (
                                <div
                                  key={bIdx}
                                  className="pl-2.5 border-l-2 border-white/25 text-white/80 italic whitespace-pre-wrap"
                                >
                                  {renderInlineNodes(blk.children, jumbo, `q${bIdx}`)}
                                </div>
                              );
                            }
                            return (
                              <div key={bIdx} className="whitespace-pre-wrap">
                                {renderInlineNodes(blk.children, jumbo, `p${bIdx}`)}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {msg.imageUrl && showChatImages && (
                        <div className="mt-2 relative inline-block max-w-xs sm:max-w-sm rounded-2xl overflow-hidden border border-white/[0.1] bg-black/60">
                          <button
                            type="button"
                            onClick={() => {
                              if (shouldBlurImg) {
                                setRevealedImages((prev) => new Set(prev).add(msg.id));
                              } else {
                                setLightboxImage(msg.imageUrl!);
                              }
                            }}
                            aria-label={shouldBlurImg ? 'Reveal chat image' : 'Open attached image'}
                            className="block cursor-pointer text-left"
                          >
                            <img
                              src={msg.imageUrl}
                              alt="Shared chat media"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className={`max-h-72 w-auto object-cover transition-all ${
                                shouldBlurImg ? 'blur-lg scale-105 opacity-70' : 'hover:brightness-105'
                              }`}
                            />
                            {shouldBlurImg && (
                              <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 text-white px-4 text-center">
                                <span className="px-3 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold">
                                  Tap to Reveal Media
                                </span>
                              </span>
                            )}
                          </button>
                        </div>
                      )}

                      {isReactionLive && roomId && myFirebaseUid && (
                        <MessageReactionBar
                          roomId={roomId}
                          messageId={msg.id}
                          myFirebaseUid={myFirebaseUid}
                        />
                      )}
                    </>
                  );

                  return (
                    <React.Fragment key={msg.id}>
                      {showDayDivider && (
                        <div className="flex items-center gap-3 px-4 sm:px-6 my-4 select-none">
                          <div className="flex-1 h-px bg-white/[0.07]" />
                          <span className="text-[11px] font-semibold text-white/40 tabular-nums">
                            {formatDiscordDayDivider(msg.createdAtMs)}
                          </span>
                          <div className="flex-1 h-px bg-white/[0.07]" />
                        </div>
                      )}

                      <div
                        className={`group relative transition-colors ${
                          glassMode
                            ? grouped
                              ? 'mx-2 sm:mx-4 px-3 sm:px-4 py-1 rounded-xl'
                              : 'mx-2 sm:mx-4 mt-2 px-3 sm:px-4 py-2.5 rounded-2xl bg-white/[0.028] backdrop-blur-md border border-white/[0.055]'
                            : grouped
                              ? 'px-4 sm:px-6 py-[3px]'
                              : 'px-4 sm:px-6 pt-2.5 pb-[3px] mt-1.5'
                        } ${
                          mentionsMe
                            ? 'ring-1 ring-[var(--gold2)]/40 bg-[var(--gold2)]/[0.06] hover:bg-[var(--gold2)]/[0.09]'
                            : 'hover:bg-white/[0.035]'
                        }`}
                      >
                        {/* Floating Discord Hover / Tap Action Bar */}
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-3 right-3 sm:right-4 z-10 flex items-center rounded-lg bg-[#09090e]/95 backdrop-blur-md border border-white/[0.12] shadow-xl overflow-visible">
                          {roomId && myFirebaseUid && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setReactPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                }
                                title="Add reaction"
                                aria-label="Add reaction"
                                className="px-2 py-1 text-[11px] font-semibold text-white/70 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                              >
                                ☺
                              </button>
                              {reactPickerMsgId === msg.id && (
                                <div className="absolute right-0 bottom-full mb-1.5 flex items-center gap-1 px-2 py-1 rounded-xl bg-[#0d0d14] border border-white/[0.12] shadow-2xl z-20">
                                  {QUICK_REACTION_EMOJIS.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => {
                                        setReactPickerMsgId(null);
                                        void toggleFirestoreReaction(
                                          roomId,
                                          msg.id,
                                          myFirebaseUid,
                                          em
                                        );
                                      }}
                                      className="w-7 h-7 rounded-lg hover:bg-white/[0.1] flex items-center justify-center text-sm cursor-pointer"
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (onReplyMessage) onReplyMessage(msg);
                              else onReplyMention(msg.senderName);
                            }}
                            title={`Reply to ${msg.senderName}`}
                            aria-label={`Reply to ${msg.senderName}`}
                            className="px-2 py-1 text-[11px] font-semibold text-white/70 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                          >
                            Reply
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(msg)}
                            title="Copy message"
                            aria-label="Copy message"
                            className="px-2 py-1 text-[11px] font-semibold text-white/70 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                          >
                            {copiedId === msg.id ? 'Copied' : 'Copy'}
                          </button>

                          {canBlockThisSender && onBlockSender && (
                            <button
                              type="button"
                              onClick={() => onBlockSender(msg)}
                              title={`Block ${msg.senderName}`}
                              aria-label={`Block ${msg.senderName}`}
                              className="px-2 py-1 text-[11px] font-semibold text-white/60 hover:text-rose-300 hover:bg-white/[0.08] cursor-pointer"
                            >
                              Block
                            </button>
                          )}

                          {onReportMessage && msg.senderFirebaseUid !== myFirebaseUid && (
                            <button
                              type="button"
                              onClick={() => onReportMessage(msg)}
                              title="Report message"
                              aria-label="Report message"
                              className="px-2 py-1 text-[11px] font-semibold text-white/55 hover:text-amber-300 hover:bg-white/[0.08] cursor-pointer"
                            >
                              Report
                            </button>
                          )}

                          {msg.canDelete && onDeleteMessage && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(msg.id)}
                              title="Delete message"
                              aria-label="Delete message"
                              className="px-2 py-1 text-[11px] font-semibold text-white/55 hover:text-[var(--bad)] hover:bg-white/[0.08] cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>

                        {/* Curved Discord Reply Thread Spine */}
                        {msg.replyToSender && (
                          <div className="flex items-center gap-1.5 mb-1 pl-4 text-[11px] text-white/55 min-w-0">
                            <span
                              aria-hidden="true"
                              className="w-5 h-2.5 border-l-2 border-t-2 border-white/25 rounded-tl-md mt-1 shrink-0"
                            />
                            <span className="font-bold text-[var(--gold1)] shrink-0">
                              @{msg.replyToSender}
                            </span>
                            <span className="truncate text-white/45">
                              {msg.replyToSnippet || 'Original message'}
                            </span>
                          </div>
                        )}

                        {grouped ? (
                          <div className="flex items-start gap-3 sm:gap-3.5">
                            <span className="w-9 sm:w-10 shrink-0 text-right pr-0.5 pt-0.5 text-[10px] text-white/30 tabular-nums opacity-0 group-hover:opacity-100 select-none">
                              {formatDiscordCompactTime(msg.createdAtMs)}
                            </span>
                            <div className="min-w-0 flex-1">{renderBodyContent()}</div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3 sm:gap-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (msg.astralUid && onOpenPlayer) {
                                  onOpenPlayer(msg.astralUid);
                                }
                              }}
                              aria-label={`View ${msg.senderName}`}
                              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-white/[0.06] shrink-0 mt-0.5 cursor-pointer flex items-center justify-center text-xs font-extrabold text-white/80 hover:brightness-110"
                            >
                              <PlayerAvatarImg
                                src={msg.senderAvatar}
                                name={msg.senderName}
                                className="w-full h-full object-cover"
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline gap-2 leading-tight">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (msg.astralUid && onOpenPlayer) {
                                      onOpenPlayer(msg.astralUid);
                                    }
                                  }}
                                  className="text-[14px] font-bold hover:underline cursor-pointer"
                                >
                                  <StyledPlayerName
                                    name={msg.senderName}
                                    styleId={cosmetics?.nameStyleId}
                                    enabled={Boolean(cosmetics)}
                                    compact
                                  />
                                </button>
                                {customTag && <GoldTagChip tag={customTag} size="sm" />}
                                <span className="text-[11px] text-white/35 tabular-nums font-medium">
                                  {formatDiscordHeaderTime(msg.createdAtMs)}
                                </span>
                              </div>

                              <div className="mt-0.5">{renderBodyContent()}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Simple Lightbox Overlay for Chat Images */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="relative max-w-4xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxImage}
              alt="Full size chat attachment"
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-2xl object-contain border border-white/15"
            />
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/80 text-white hover:text-[var(--gold1)] flex items-center justify-center cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
