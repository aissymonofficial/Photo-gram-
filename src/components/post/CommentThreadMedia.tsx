import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Check,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
  Images,
  Sparkles,
} from 'lucide-react';
import { Comment, CommentMediaItem, CommentPoll } from '../../types';
import { voicePlayer } from '../../utils/audioUtils';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import {
  CommentStickerArtwork,
  AnimatedReactionGifCard,
  GIF_REACTION_ITEMS,
  STICKER_ITEMS,
} from './CommentExpressions';

/* ==================== VOICE COMMENT PLAYER ==================== */
interface CommentVoicePlayerProps {
  commentId: string;
  voiceUrl: string;
  duration?: number;
  waveform?: number[];
  transcript?: string;
}

const DEFAULT_WAVEFORM = [
  28, 48, 72, 42, 86, 60, 94, 52, 74, 38, 82, 65, 90, 44, 68, 55, 78, 40, 62, 34,
];

const formatAudioSec = (sec?: number): string => {
  const s = Math.max(1, Math.round(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
};

export const CommentVoicePlayer: React.FC<CommentVoicePlayerProps> = ({
  commentId,
  voiceUrl,
  duration = 4,
  waveform,
  transcript,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progressRatio, setProgressRatio] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [playError, setPlayError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const bars = waveform && waveform.length > 6 ? waveform.slice(0, 20) : DEFAULT_WAVEFORM;
  const totalSec = Math.max(1, Math.round(duration || 4));

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (voicePlayer.isPlaying(commentId)) {
        voicePlayer.stop();
      }
    };
  }, [commentId]);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleTogglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPlayError(null);
    if (isPlaying) {
      voicePlayer.stop();
      stopTimer();
      setIsPlaying(false);
      setProgressRatio(0);
      return;
    }

    setIsPlaying(true);
    setProgressRatio(0.05);
    const startedAt = Date.now();
    stopTimer();
    timerRef.current = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const ratio = Math.min(1, elapsed / totalSec);
      setProgressRatio(ratio);
      if (ratio >= 1) {
        stopTimer();
      }
    }, 80);

    voicePlayer.play(
      commentId,
      voiceUrl,
      () => {
        stopTimer();
        setIsPlaying(false);
        setProgressRatio(0);
      },
      (errMsg) => {
        stopTimer();
        setIsPlaying(false);
        setProgressRatio(0);
        if (errMsg) setPlayError(errMsg);
      }
    );
  };

  return (
    <div className="mt-1.5 space-y-1.5 max-w-[270px]">
      <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
        <button
          type="button"
          onClick={handleTogglePlay}
          className="w-8 h-8 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black flex items-center justify-center shrink-0 active:scale-90 transition-transform cursor-pointer"
          aria-label={isPlaying ? 'Pause voice comment' : 'Play voice comment'}
        >
          {isPlaying ? (
            <Pause size={14} className="fill-current" />
          ) : (
            <Play size={14} className="fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 flex items-center gap-[3px] h-7 min-w-0">
          {bars.map((val, idx) => {
            const barPos = (idx + 1) / bars.length;
            const active = isPlaying && barPos <= progressRatio + 0.05;
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  active ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-400/70 dark:bg-neutral-600'
                }`}
                style={{ height: `${Math.max(22, Math.min(100, val))}%` }}
              />
            );
          })}
        </div>

        <span className="text-[11px] font-semibold tabular-nums text-neutral-600 dark:text-neutral-300 shrink-0 pr-0.5">
          {formatAudioSec(totalSec)}
        </span>
      </div>

      {playError && (
        <p className="text-[11px] text-rose-500 font-medium">{playError}</p>
      )}

      {transcript && (
        <div>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
          >
            {showTranscript ? 'Hide transcript' : 'View transcript'}
          </button>
          {showTranscript && (
            <p className="mt-0.5 text-xs text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-900/70 rounded-xl px-2.5 py-1.5 border border-neutral-200/60 dark:border-neutral-800">
              {transcript}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

/* ==================== INTERACTIVE COMMENT POLL CARD ==================== */
interface CommentPollCardProps {
  commentId: string;
  poll: CommentPoll;
  userSelectedOptionId?: string;
  isCreatorViewing: boolean;
  onVote: (commentId: string, optionId: string) => void;
}

export const CommentPollCard: React.FC<CommentPollCardProps> = ({
  commentId,
  poll,
  userSelectedOptionId,
  isCreatorViewing,
  onVote,
}) => {
  const expiresAtDate = poll.expiresAt ? parseFirestoreDate(poll.expiresAt) : null;
  const nowMs = Date.now();
  const isEnded = Boolean(expiresAtDate && expiresAtDate.getTime() <= nowMs);
  const totalVotes = Math.max(
    0,
    poll.totalVotes || poll.options.reduce((sum, opt) => sum + (opt.votesCount || 0), 0)
  );
  const showResults = Boolean(userSelectedOptionId) || isEnded || (isCreatorViewing && totalVotes > 0);

  const timeLeftLabel = (() => {
    if (!expiresAtDate) return `${poll.durationHours || 24}h poll`;
    const diffMs = expiresAtDate.getTime() - nowMs;
    if (diffMs <= 0) return 'Final results';
    const hrs = Math.floor(diffMs / 3600000);
    if (hrs >= 24) {
      const days = Math.floor(hrs / 24);
      return `${days}d left`;
    }
    if (hrs >= 1) return `${hrs}h left`;
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    return `${mins}m left`;
  })();

  return (
    <div className="mt-2 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2 max-w-[320px]">
      {poll.question && (
        <p className="text-[13px] font-bold text-neutral-950 dark:text-white leading-snug">
          {poll.question}
        </p>
      )}

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votes = Math.max(0, opt.votesCount || 0);
          const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const isChosen = userSelectedOptionId === opt.id;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isEnded}
              onClick={() => onVote(commentId, opt.id)}
              className={`w-full relative overflow-hidden rounded-xl border text-left px-3 py-2 transition-all cursor-pointer disabled:cursor-default ${
                isChosen
                  ? 'border-neutral-950 dark:border-white bg-neutral-950/5 dark:bg-white/10'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-black hover:border-neutral-400 dark:hover:border-neutral-500'
              }`}
            >
              {showResults && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    isChosen
                      ? 'bg-neutral-950/15 dark:bg-white/20'
                      : 'bg-neutral-200/70 dark:bg-neutral-800/80'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}

              <div className="relative flex items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold truncate flex items-center gap-1.5 ${
                    isChosen
                      ? 'text-neutral-950 dark:text-white'
                      : 'text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  <span className="truncate">{opt.text}</span>
                  {isChosen && <Check size={13} strokeWidth={2.75} className="shrink-0" />}
                </span>

                {showResults && (
                  <span className="font-bold tabular-nums text-[11px] text-neutral-700 dark:text-neutral-200 shrink-0">
                    {pct}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums pt-0.5">
        <span>
          {totalVotes.toLocaleString()} {totalVotes === 1 ? 'vote' : 'votes'}
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <Clock size={11} />
          <span>{timeLeftLabel}</span>
        </span>
      </div>
    </div>
  );
};

/* ==================== PHOTO CAROUSEL & LIVE PHOTO COMMENT GALLERY ==================== */
interface CommentPhotoGalleryProps {
  mediaItems: CommentMediaItem[];
  onOpenLightbox: (items: CommentMediaItem[], startIndex: number) => void;
}

const LivePhotoItemTile: React.FC<{
  item: CommentMediaItem;
  className?: string;
  onClick: () => void;
}> = ({ item, className = '', onClick }) => {
  const [isMotionPlaying, setIsMotionPlaying] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => {
        if (item.type === 'live_photo' && item.motionVideoUrl) setIsMotionPlaying(true);
      }}
      onMouseLeave={() => setIsMotionPlaying(false)}
      className={`relative overflow-hidden bg-neutral-200 dark:bg-neutral-800 cursor-pointer group ${className}`}
    >
      {item.type === 'live_photo' && item.motionVideoUrl ? (
        <video
          src={item.motionVideoUrl}
          poster={item.url || undefined}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className={`w-full h-full object-cover transition-transform duration-300 ${
            isMotionPlaying ? 'scale-[1.02]' : ''
          }`}
        />
      ) : item.url ? (
        <img
          src={item.url}
          alt="Comment photo"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover transition-transform duration-300 ${
            item.type === 'live_photo' ? 'animate-[pulse_4s_ease-in-out_infinite]' : ''
          }`}
        />
      ) : null}

      {item.type === 'live_photo' && (
        <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-white text-[10px] font-bold tracking-wide">
          <span className="w-2 h-2 rounded-full border border-dashed border-white" />
          <span>LIVE</span>
        </span>
      )}
    </div>
  );
};

export const CommentPhotoGallery: React.FC<CommentPhotoGalleryProps> = ({
  mediaItems,
  onOpenLightbox,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (!mediaItems || mediaItems.length === 0) return null;

  if (mediaItems.length === 1) {
    return (
      <div className="mt-2 max-w-[185px]">
        <LivePhotoItemTile
          item={mediaItems[0]}
          className="aspect-[3/4] rounded-2xl border border-neutral-200/70 dark:border-neutral-800"
          onClick={() => onOpenLightbox(mediaItems, 0)}
        />
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-1.5 max-w-[300px]">
      <div className="relative">
        <div
          ref={scrollerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const itemWidth = 148;
            const idx = Math.min(
              mediaItems.length - 1,
              Math.max(0, Math.round(el.scrollLeft / itemWidth))
            );
            setActiveIndex(idx);
          }}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth"
        >
          {mediaItems.map((item, idx) => (
            <div key={item.id || idx} className="shrink-0 w-[142px] snap-start relative">
              <LivePhotoItemTile
                item={item}
                className="aspect-[3/4] rounded-xl border border-neutral-200/70 dark:border-neutral-800"
                onClick={() => onOpenLightbox(mediaItems, idx)}
              />
            </div>
          ))}
        </div>

        <div className="mt-1 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1 font-medium tabular-nums">
            <Images size={12} />
            <span>
              {activeIndex + 1}/{mediaItems.length} photos
            </span>
          </span>

          <div className="flex items-center gap-1">
            {mediaItems.map((_, idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full transition-all ${
                  idx === activeIndex
                    ? 'w-3 bg-neutral-900 dark:bg-white'
                    : 'w-1 bg-neutral-300 dark:bg-neutral-700'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== VISUAL STICKER & GIF COMMENT RENDERERS ==================== */
export const CommentStickerBubble: React.FC<{ comment: Comment }> = ({ comment }) => {
  if (comment.commentType === 'sticker') {
    const matchedSticker = STICKER_ITEMS.find((s) => s.id === comment.stickerId);
    if (matchedSticker || comment.stickerId) {
      return (
        <div className="mt-1.5 inline-flex items-center justify-center">
          <CommentStickerArtwork id={matchedSticker?.id || comment.stickerId || 'lol_cry'} size="lg" />
        </div>
      );
    }
    const label = comment.stickerLabel || comment.text;
    return <div className="mt-1 text-4xl leading-none select-none">{label}</div>;
  }

  if (comment.commentType === 'gif') {
    const matchedGif =
      (comment.gifId ? GIF_REACTION_ITEMS.find((g) => g.id === comment.gifId) : undefined) ||
      (comment.gifTitle
        ? GIF_REACTION_ITEMS.find((g) => g.title.toLowerCase() === comment.gifTitle!.toLowerCase())
        : undefined) ||
      GIF_REACTION_ITEMS[0];
    const resolvedUrl = comment.gifUrl || matchedGif.url;
    const resolvedTitle = comment.gifTitle || comment.text || matchedGif.title;

    return (
      <div className="mt-1.5 inline-block">
        <AnimatedReactionGifCard url={resolvedUrl} title={resolvedTitle} size="lg" />
      </div>
    );
  }

  return null;
};

/* ==================== FULLSCREEN MEDIA LIGHTBOX ==================== */
interface CommentMediaLightboxProps {
  items: CommentMediaItem[];
  initialIndex: number;
  onClose: () => void;
}

export const CommentMediaLightbox: React.FC<CommentMediaLightboxProps> = ({
  items,
  initialIndex,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex]);

  if (!items || items.length === 0) return null;
  const active = items[index] || items[0];

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/95 flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg flex items-center justify-between text-white pb-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
          <span>
            {index + 1} / {items.length}
          </span>
          {active.type === 'live_photo' && (
            <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px]">LIVE PHOTO</span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          aria-label="Close viewer"
        >
          <X size={20} />
        </button>
      </div>

      <div
        className="relative w-full max-w-lg max-h-[75dvh] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {active.type === 'live_photo' && active.motionVideoUrl ? (
          <video
            src={active.motionVideoUrl}
            poster={active.url || undefined}
            autoPlay
            loop
            playsInline
            controls
            className="max-h-[74dvh] max-w-full rounded-2xl object-contain bg-black"
          />
        ) : active.url ? (
          <img
            src={active.url}
            alt="Comment media full view"
            referrerPolicy="no-referrer"
            className="max-h-[74dvh] max-w-full rounded-2xl object-contain"
          />
        ) : null}

        {items.length > 1 && (
          <>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
              aria-label="Previous photo"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              disabled={index >= items.length - 1}
              onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
              aria-label="Next photo"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
