import React, { useState, useRef, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import { UserProfile } from '../../types';

interface MentionAutocompleteInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  className?: string;
  tagListMode?: boolean;
  dropdownDirection?: 'up' | 'down';
  disabled?: boolean;
  inputId?: string;
  onKeyDownExtra?: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}

export const MentionAutocompleteInput: React.FC<MentionAutocompleteInputProps> = ({
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  maxLength,
  className = '',
  tagListMode = false,
  dropdownDirection = 'down',
  disabled = false,
  inputId,
  onKeyDownExtra,
}) => {
  const { allAccounts, currentUser } = useAuth();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(value.length);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const mentionMatch = useMemo(() => {
    const pos = Math.min(cursorPos, value.length);
    const beforeCursor = value.slice(0, pos);
    if (tagListMode) {
      // Match the last comma-separated token (with or without leading @)
      const m = beforeCursor.match(/(?:^|,\s*)@?([a-zA-Z0-9._]*)$/);
      if (!m) return null;
      const token = m[1] ?? '';
      // Show dropdown only if user typed '@' OR started typing >=1 char after comma/start
      const rawSeg = beforeCursor.split(',').pop()?.trimStart() || '';
      if (!rawSeg.startsWith('@') && token.length === 0) return null;
      const startIndex = beforeCursor.length - rawSeg.length;
      return {
        query: token.toLowerCase(),
        startIndex,
        endIndex: pos,
        triggerKey: `${startIndex}:${token}`,
      };
    }

    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9._]*)$/);
    if (!match) return null;
    const queryText = match[1] ?? '';
    const atIndex = beforeCursor.lastIndexOf('@');
    if (atIndex === -1) return null;
    return {
      query: queryText.toLowerCase(),
      startIndex: atIndex,
      endIndex: pos,
      triggerKey: `${atIndex}:${queryText}`,
    };
  }, [value, cursorPos, tagListMode]);

  const suggestions = useMemo(() => {
    if (!mentionMatch || dismissedAt === mentionMatch.triggerKey) return [];
    const q = mentionMatch.query;
    const pool = (allAccounts || []).filter((u) => !u.isSuspended && u.username);

    const scored = pool
      .map((user) => {
        const uname = (user.username || '').toLowerCase();
        const dname = (user.displayName || '').toLowerCase();
        let score = -1;
        if (!q) {
          score = user.uid === currentUser?.uid ? 1 : 3;
        } else if (uname === q) {
          score = 100;
        } else if (uname.startsWith(q)) {
          score = 80;
        } else if (dname.startsWith(q)) {
          score = 60;
        } else if (uname.includes(q) || dname.includes(q)) {
          score = 40;
        }
        if (score > 0 && user.isVerified) score += 2;
        return { user, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.user);

    return scored;
  }, [allAccounts, mentionMatch, currentUser?.uid, dismissedAt]);

  const insertMention = (user: UserProfile) => {
    if (!mentionMatch) return;
    const before = value.slice(0, mentionMatch.startIndex);
    const after = value.slice(mentionMatch.endIndex);
    const inserted = tagListMode ? `@${user.username}, ` : `@${user.username} `;
    const next = `${before}${inserted}${after.replace(/^\s+/, '')}`;
    onChange(next);
    const nextCursor = before.length + inserted.length;
    setCursorPos(nextCursor);
    setActiveIdx(0);
    setDismissedAt(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(nextCursor, nextCursor);
        } catch {}
      }
    });
  };

  const handleSelectCursor = (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    setCursorPos(target.selectionStart ?? value.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(suggestions[activeIdx] || suggestions[0]);
        return;
      }
      if (e.key === 'Escape' && mentionMatch) {
        e.preventDefault();
        setDismissedAt(mentionMatch.triggerKey);
        return;
      }
    }
    onKeyDownExtra?.(e);
  };

  const dropdownPositionClass =
    dropdownDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';

  return (
    <div className="relative w-full">
      {multiline ? (
        <textarea
          ref={(el) => {
            inputRef.current = el;
          }}
          id={inputId}
          rows={rows}
          maxLength={maxLength}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            setDismissedAt(null);
            setActiveIdx(0);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            onChange(e.target.value);
          }}
          onClick={handleSelectCursor}
          onKeyUp={handleSelectCursor}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
        />
      ) : (
        <input
          ref={(el) => {
            inputRef.current = el;
          }}
          id={inputId}
          type="text"
          maxLength={maxLength}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            setDismissedAt(null);
            setActiveIdx(0);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            onChange(e.target.value);
          }}
          onClick={handleSelectCursor}
          onKeyUp={handleSelectCursor}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
        />
      )}

      {suggestions.length > 0 && (
        <div
          className={`absolute left-0 right-0 z-[90] ${dropdownPositionClass} rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden max-h-52 overflow-y-auto no-scrollbar`}
        >
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-500 border-b border-neutral-100 dark:border-neutral-900">
            মেনশন করুন
          </div>
          {suggestions.map((user, idx) => (
            <button
              key={user.uid}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(user);
              }}
              className={`w-full px-3 py-2 flex items-center space-x-2.5 text-left transition-colors ${
                idx === activeIdx
                  ? 'bg-neutral-100 dark:bg-neutral-900'
                  : 'hover:bg-neutral-50 dark:hover:bg-neutral-950'
              }`}
            >
              <Avatar
                src={user.photoURL}
                alt={user.username}
                size="sm"
                hasGoldCrown={user.hasGoldCrown}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center space-x-1">
                  <span className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                    @{user.username}
                  </span>
                  {user.isVerified && <VerifiedBadge size={12} />}
                </div>
                <p className="text-[11px] text-neutral-500 truncate">
                  {user.displayName || user.username}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
