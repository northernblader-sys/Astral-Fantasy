import React, { useMemo, useRef, useState } from 'react';
import {
  extractEmoteTokensFromDraft,
  formatEmoteToken,
  isAllowedChatImageUrl,
  type OnlineEmote,
} from '../engine/emotes';
import { DiscordEmotePicker } from './DiscordEmotePicker';
import { GoldIcon } from './Icons';

export interface ComposerReplyTarget {
  id: string;
  senderName: string;
  snippet: string;
}

interface DiscordComposerProps {
  draft: string;
  onChangeDraft: (next: string) => void;
  onSend: () => void;
  disabled?: boolean;
  sending?: boolean;
  enterToSend?: boolean;
  allowImages?: boolean;
  attachedImageUrl?: string | null;
  uploadingImage?: boolean;
  onPickImageFile?: (file: File) => void;
  onAttachImageUrl?: (url: string) => void;
  onClearImage?: () => void;
  replyTarget?: ComposerReplyTarget | null;
  onClearReply?: () => void;
  placeholder: string;
  ariaLabel: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

const MARKDOWN_ACTIONS = [
  { label: 'B', title: 'Bold (**text**)', wrapLeft: '**', wrapRight: '**' },
  { label: 'I', title: 'Italic (*text*)', wrapLeft: '*', wrapRight: '*' },
  { label: 'U', title: 'Underline (__text__)', wrapLeft: '__', wrapRight: '__' },
  { label: 'S', title: 'Strike (~~text~~)', wrapLeft: '~~', wrapRight: '~~' },
  { label: '>', title: 'Quote (> text)', wrapLeft: '> ', wrapRight: '' },
  { label: '`', title: 'Code (`text`)', wrapLeft: '`', wrapRight: '`' },
  { label: '||', title: 'Spoiler (||text||)', wrapLeft: '||', wrapRight: '||' },
];

export function DiscordComposer({
  draft,
  onChangeDraft,
  onSend,
  disabled = false,
  sending = false,
  enterToSend = true,
  allowImages = false,
  attachedImageUrl = null,
  uploadingImage = false,
  onPickImageFile,
  onAttachImageUrl,
  onClearImage,
  replyTarget = null,
  onClearReply,
  placeholder,
  ariaLabel,
  inputRef,
}: DiscordComposerProps) {
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const localRef = useRef<HTMLTextAreaElement>(null);
  const resolvedRef = inputRef ?? localRef;

  const selectedEmotes = useMemo(
    () => extractEmoteTokensFromDraft(draft),
    [draft]
  );

  const canSubmit = Boolean(
    !disabled && !sending && !uploadingImage && (draft.trim() || attachedImageUrl)
  );

  const insertSnippet = (snippet: string, keepOpen = false) => {
    const el = resolvedRef.current;
    const needsLeadSpace =
      draft.length > 0 && !/\s$/.test(draft) && snippet.startsWith('[[');
    const addition = `${needsLeadSpace ? ' ' : ''}${snippet}${snippet.startsWith('[[') ? ' ' : ''}`;
    let next = draft + addition;

    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const before = draft.slice(0, start);
      const after = draft.slice(end);
      const spaceBefore =
        before.length > 0 && !/\s$/.test(before) && snippet.startsWith('[[')
          ? ' '
          : '';
      const spaceAfter =
        after.length > 0 && !/^\s/.test(after) && snippet.startsWith('[[')
          ? ' '
          : '';
      next = `${before}${spaceBefore}${snippet}${spaceAfter}${after}`;
    }

    if (next.length > 500) {
      next = next.slice(0, 500);
    }
    onChangeDraft(next);
    if (!keepOpen) {
      setEmoteOpen(false);
    }
    window.setTimeout(() => {
      resolvedRef.current?.focus();
    }, 10);
  };

  const applyWrapFormatting = (left: string, right: string) => {
    const el = resolvedRef.current;
    if (!el || typeof el.selectionStart !== 'number') {
      insertSnippet(`${left}text${right}`, true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd ?? start;
    const selected = draft.slice(start, end);
    const middle = selected || 'text';
    const next = `${draft.slice(0, start)}${left}${middle}${right}${draft.slice(end)}`.slice(0, 500);
    onChangeDraft(next);
    window.setTimeout(() => {
      const target = resolvedRef.current;
      if (!target) return;
      target.focus();
      const cursor = start + left.length + middle.length;
      target.setSelectionRange(start + left.length, cursor);
    }, 10);
  };

  const handleSelectEmote = (emote: OnlineEmote, keepOpen?: boolean) => {
    insertSnippet(formatEmoteToken(emote), Boolean(keepOpen));
  };

  const handleSelectUnicode = (emoji: string, keepOpen?: boolean) => {
    insertSnippet(emoji, Boolean(keepOpen));
  };

  const removeEmoteToken = (token: string) => {
    const next = draft
      .split(token)
      .join('')
      .replace(/ {2,}/g, ' ')
      .trimStart();
    onChangeDraft(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSubmit) {
        setEmoteOpen(false);
        onSend();
      }
    }
  };

  return (
    <div className="px-3 sm:px-5 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] bg-[#050507] shrink-0">
      <div className="relative space-y-1.5">
        <DiscordEmotePicker
          open={emoteOpen && !disabled}
          onClose={() => setEmoteOpen(false)}
          onSelectEmote={handleSelectEmote}
          onSelectUnicode={handleSelectUnicode}
        />

        {/* Markdown & Discord Tricks Quick Format Bar */}
        {formatBarOpen && !disabled && (
          <div className="rounded-xl bg-[#0b0b12]/95 backdrop-blur-md border border-white/[0.1] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {MARKDOWN_ACTIONS.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  title={act.title}
                  onClick={() => applyWrapFormatting(act.wrapLeft, act.wrapRight)}
                  className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] text-xs font-mono font-bold text-white cursor-pointer"
                >
                  {act.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-white/45">
              Supports @mentions · #channels · ```code```
            </span>
          </div>
        )}

        {/* Global Chat Image Attachment Popover */}
        {allowImages && imagePopoverOpen && !disabled && (
          <div className="rounded-xl bg-[#0b0b12]/95 backdrop-blur-md border border-white/[0.12] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Attach Image to Global Chat</span>
              <button
                type="button"
                onClick={() => setImagePopoverOpen(false)}
                aria-label="Close image attachment panel"
                className="text-xs text-white/50 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onPickImageFile && (
                <label className="px-3 py-1.5 rounded-lg bg-[var(--gold2)]/20 border border-[var(--gold1)]/40 text-xs font-bold text-[var(--gold1)] hover:bg-[var(--gold2)]/30 cursor-pointer whitespace-nowrap">
                  Upload File
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = '';
                      if (file) {
                        setImagePopoverOpen(false);
                        onPickImageFile(file);
                      }
                    }}
                  />
                </label>
              )}
              {onAttachImageUrl && (
                <div className="flex-1 min-w-[200px] flex gap-1.5">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Or paste https:// image URL..."
                    aria-label="Paste image URL"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/75 border border-white/[0.1] text-xs text-white placeholder:text-white/35 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!isAllowedChatImageUrl(imageUrlInput)}
                    onClick={() => {
                      onAttachImageUrl(imageUrlInput.trim());
                      setImageUrlInput('');
                      setImagePopoverOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Attach
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active Reply Target Pill */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0d0d14]/90 backdrop-blur-md border border-white/[0.09] px-3 py-1.5 text-xs">
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="text-white/50">Replying to</span>
              <span className="font-bold text-[var(--gold1)] shrink-0">@{replyTarget.senderName}</span>
              <span className="truncate text-white/45">· {replyTarget.snippet}</span>
            </div>
            {onClearReply && (
              <button
                type="button"
                onClick={onClearReply}
                aria-label="Cancel reply"
                className="text-white/50 hover:text-white cursor-pointer shrink-0 font-bold"
              >
                ×
              </button>
            )}
          </div>
        )}

        {/* Attached Image Preview */}
        {(attachedImageUrl || uploadingImage) && (
          <div className="flex items-center gap-2.5 rounded-xl bg-[#0d0d14]/90 border border-white/[0.1] px-3 py-2">
            {uploadingImage ? (
              <span className="text-xs text-white/65">Uploading image...</span>
            ) : attachedImageUrl ? (
              <>
                <img
                  src={attachedImageUrl}
                  alt="Attachment preview"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-white/10"
                />
                <span className="text-xs text-white/75 flex-1 truncate">Image ready to post</span>
                {onClearImage && (
                  <button
                    type="button"
                    onClick={onClearImage}
                    aria-label="Remove attached image"
                    className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-xs text-white/70 hover:text-[var(--bad)] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </>
            ) : null}
          </div>
        )}

        {selectedEmotes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {selectedEmotes.map((item) => (
              <span
                key={item.token}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] text-white/75"
              >
                <img
                  src={item.url}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-contain"
                />
                <span className="font-mono text-[10px]">:{item.name}:</span>
                <button
                  type="button"
                  onClick={() => removeEmoteToken(item.token)}
                  aria-label={`Remove ${item.name} emote`}
                  className="text-white/40 hover:text-white cursor-pointer ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) {
              setEmoteOpen(false);
              onSend();
            }
          }}
          className="flex items-end gap-1 rounded-2xl bg-[#0c0c12]/90 backdrop-blur-md border border-white/[0.1] focus-within:border-[var(--gold2)]/50 pl-2.5 pr-2 py-1.5 transition-colors"
        >
          {allowImages && (
            <button
              type="button"
              disabled={disabled || uploadingImage}
              onClick={() => {
                setImagePopoverOpen((v) => !v);
                setEmoteOpen(false);
              }}
              aria-label="Attach image"
              title="Attach image"
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
                imagePopoverOpen || attachedImageUrl
                  ? 'bg-white/[0.12] text-[var(--gold1)]'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="w-4 h-4" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2.5" />
                <circle cx="8.5" cy="9.5" r="1.5" />
                <path d="M21 15l-5-4.5-6 6-3-2.5-4 4" />
              </svg>
            </button>
          )}

          <button
            type="button"
            disabled={disabled}
            onClick={() => setFormatBarOpen((v) => !v)}
            aria-label="Toggle text formatting tricks"
            title="Discord text formatting tricks"
            className={`w-8 h-9 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              formatBarOpen
                ? 'bg-white/[0.12] text-[var(--gold1)]'
                : 'text-white/50 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            Aa
          </button>

          <textarea
            ref={resolvedRef}
            rows={1}
            value={draft}
            disabled={disabled}
            maxLength={500}
            onChange={(e) => onChangeDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className="flex-1 min-w-0 max-h-24 py-2 px-1 bg-transparent border-0 focus:outline-none resize-none text-[14px] leading-snug text-white placeholder:text-white/35 disabled:opacity-45"
          />

          {draft.length > 380 && (
            <span
              className={`text-[10px] font-mono tabular-nums self-center px-1 shrink-0 ${
                draft.length >= 485 ? 'text-[var(--bad)]' : 'text-white/40'
              }`}
            >
              {500 - draft.length}
            </span>
          )}

          <button
            type="button"
            data-emote-trigger="true"
            disabled={disabled}
            onClick={() => setEmoteOpen((prev) => !prev)}
            aria-label="Open emote picker"
            aria-expanded={emoteOpen}
            title="Search online emotes"
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              emoteOpen
                ? 'bg-white/[0.12] text-[var(--gold1)]'
                : 'text-white/55 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2" />
              <circle cx="9.2" cy="9.8" r="0.8" fill="currentColor" />
              <circle cx="14.8" cy="9.8" r="0.8" fill="currentColor" />
            </svg>
          </button>

          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Send message"
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed ${
              canSubmit
                ? 'gold-fill hover:brightness-110'
                : 'bg-white/[0.06] text-white/45'
            }`}
          >
            <GoldIcon name="send" className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
