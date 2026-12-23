import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Play,
  Pause,
  Search,
  Check,
  Upload,
  Mic,
  Square,
  Bookmark,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILTIN_SOUND_TRACKS,
  BuiltinSoundCategory,
  BuiltinSoundTrack,
  createBuiltinSoundPreviewUrl,
  createBuiltinSoundSelection,
} from '../../utils/builtinSounds';
import { SavedAudioTrack } from '../../utils/reelActions';

type SoundTab = 'Discover' | BuiltinSoundCategory | 'Saved';

interface TikTokSoundPickerProps {
  selectedTitle: string;
  hasCustomSound: boolean;
  savedAudioTracks: SavedAudioTrack[];
  onSelectBuiltinTrack: (file: File, title: string, previewUrl: string) => void;
  onSelectSavedTrack: (track: SavedAudioTrack) => void;
  onUploadAudioClick: () => void;
  onToggleVoiceRecord: () => void;
  isRecordingVoice: boolean;
  voiceSec: number;
  voiceError?: string | null;
  onClearSelectedSound?: () => void;
  onClose?: () => void;
  compact?: boolean;
}

const SOUND_TABS: { id: SoundTab; label: string }[] = [
  { id: 'Discover', label: 'For You' },
  { id: 'Trending', label: 'Trending' },
  { id: 'Beat', label: 'Beats' },
  { id: 'Chill', label: 'Chill' },
  { id: 'Acoustic', label: 'Acoustic' },
  { id: 'Saved', label: 'Saved' },
];

export const TikTokSoundPicker: React.FC<TikTokSoundPickerProps> = ({
  selectedTitle,
  hasCustomSound,
  savedAudioTracks,
  onSelectBuiltinTrack,
  onSelectSavedTrack,
  onUploadAudioClick,
  onToggleVoiceRecord,
  isRecordingVoice,
  voiceSec,
  voiceError,
  onClearSelectedSound,
  onClose,
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<SoundTab>('Discover');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [localSavedIds, setLocalSavedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('sc_builtin_saved_sounds');
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  });

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewBlobUrlRef = useRef<string | null>(null);

  const stopPreview = () => {
    const a = previewAudioRef.current;
    if (a) {
      try {
        a.pause();
        a.currentTime = 0;
        a.removeAttribute('src');
      } catch {}
    }
    if (previewBlobUrlRef.current && previewBlobUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(previewBlobUrlRef.current);
      previewBlobUrlRef.current = null;
    }
    setPlayingTrackId(null);
  };

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, []);

  const toggleBuiltinPreview = (track: BuiltinSoundTrack) => {
    if (playingTrackId === track.id) {
      stopPreview();
      return;
    }
    stopPreview();
    const url = createBuiltinSoundPreviewUrl(track);
    previewBlobUrlRef.current = url;
    const a = previewAudioRef.current;
    if (a) {
      a.src = url;
      a.currentTime = 0;
      a.play().catch(() => {});
      setPlayingTrackId(track.id);
    }
  };

  const toggleSavedPreview = (track: SavedAudioTrack) => {
    if (playingTrackId === track.key) {
      stopPreview();
      return;
    }
    stopPreview();
    const a = previewAudioRef.current;
    if (a && track.url) {
      a.src = track.url;
      a.currentTime = 0;
      a.play().catch(() => {});
      setPlayingTrackId(track.key);
    }
  };

  const toggleSaveBuiltin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLocalSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem('sc_builtin_saved_sounds', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredBuiltins = BUILTIN_SOUND_TRACKS.filter((t) => {
    if (activeTab === 'Saved') {
      if (!localSavedIds.has(t.id)) return false;
    } else if (activeTab !== 'Discover' && t.category !== activeTab) {
      return false;
    }
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  const filteredSavedReels = savedAudioTracks.filter((t) => {
    if (activeTab !== 'Discover' && activeTab !== 'Saved') return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.authorUsername.toLowerCase().includes(q)
    );
  });

  const handleUseBuiltin = (track: BuiltinSoundTrack) => {
    stopPreview();
    const sel = createBuiltinSoundSelection(track);
    onSelectBuiltinTrack(sel.file, sel.title, sel.previewUrl);
  };

  const handleUseSaved = (track: SavedAudioTrack) => {
    stopPreview();
    onSelectSavedTrack(track);
  };

  const formatDur = (sec: number) => `0:${String(sec).padStart(2, '0')}`;

  return (
    <div className="space-y-2.5 text-white">
      <audio
        ref={previewAudioRef}
        loop
        playsInline
        className="hidden"
        onEnded={() => setPlayingTrackId(null)}
      />

      {voiceError && (
        <p className="text-[11px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
          {voiceError}
        </p>
      )}

      {/* Currently Active Sound Row */}
      {hasCustomSound && selectedTitle && onClearSelectedSound && (
        <div className="px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <Music size={14} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-neutral-400 leading-none mb-0.5">Selected sound</p>
              <p className="text-xs font-bold text-white truncate">{selectedTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopPreview();
              onClearSelectedSound();
            }}
            className="min-h-[36px] px-2.5 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center gap-1 text-xs font-bold cursor-pointer shrink-0"
          >
            <Trash2 size={13} />
            <span>Remove</span>
          </button>
        </div>
      )}

      {/* Quick Device Upload + Voiceover Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isRecordingVoice}
          onClick={() => {
            stopPreview();
            onUploadAudioClick();
          }}
          className="min-h-[42px] py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <Upload size={14} />
          <span>Device Audio</span>
        </button>

        <button
          type="button"
          onClick={() => {
            stopPreview();
            onToggleVoiceRecord();
          }}
          className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
            isRecordingVoice
              ? 'bg-rose-600 border-rose-500 text-white'
              : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-white'
          }`}
        >
          {isRecordingVoice ? <Square size={12} className="fill-white" /> : <Mic size={14} />}
          <span className="tabular-nums">
            {isRecordingVoice
              ? `Stop (0:${String(voiceSec).padStart(2, '0')})`
              : 'Record Voice'}
          </span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative flex items-center">
        <Search size={14} className="absolute left-3 text-neutral-400 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search sounds, beats, moods..."
          className="w-full h-9 pl-8 pr-8 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-white/40"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2 p-1 text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {SOUND_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-black'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable TikTok Sounds List */}
      <div
        className={`${
          compact ? 'max-h-48' : 'max-h-64'
        } overflow-y-auto no-scrollbar space-y-1.5 pr-0.5`}
      >
        {filteredSavedReels.map((track) => {
          const isPlaying = playingTrackId === track.key;
          const isSelected = hasCustomSound && selectedTitle === track.title;
          return (
            <div
              key={track.key}
              className={`p-2 rounded-xl border flex items-center gap-2.5 transition-colors ${
                isSelected
                  ? 'bg-white/10 border-white/40'
                  : 'bg-neutral-900/90 hover:bg-neutral-900 border-neutral-800'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleSavedPreview(track)}
                className="w-11 h-11 rounded-xl bg-gradient-to-br from-neutral-700 to-neutral-900 border border-white/15 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                aria-label={isPlaying ? 'Pause sound' : 'Play sound'}
              >
                {isPlaying ? (
                  <Pause size={16} className="text-white fill-white" />
                ) : (
                  <Play size={16} className="text-white fill-white ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleUseSaved(track)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <p className="text-xs font-bold text-white truncate">{track.title}</p>
                <p className="text-[11px] text-neutral-400 truncate">
                  @{track.authorUsername} · Saved reel audio
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleUseSaved(track)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold shrink-0 flex items-center gap-1 cursor-pointer active:scale-95 transition-transform ${
                  isSelected
                    ? 'bg-emerald-500 text-white'
                    : 'bg-rose-500 hover:bg-rose-600 text-white'
                }`}
              >
                {isSelected && <Check size={12} strokeWidth={2.5} />}
                <span>{isSelected ? 'Using' : 'Use'}</span>
              </button>
            </div>
          );
        })}

        {filteredBuiltins.map((track) => {
          const isPlaying = playingTrackId === track.id;
          const fullTitle = `${track.title} · ${track.artist}`;
          const isSelected = hasCustomSound && selectedTitle === fullTitle;
          const isSaved = localSavedIds.has(track.id);

          return (
            <div
              key={track.id}
              className={`p-2 rounded-xl border flex items-center gap-2.5 transition-colors ${
                isSelected
                  ? 'bg-white/10 border-white/40'
                  : 'bg-neutral-900/90 hover:bg-neutral-900 border-neutral-800'
              }`}
            >
              {/* Artwork + Play/Pause Button */}
              <button
                type="button"
                onClick={() => toggleBuiltinPreview(track)}
                className={`w-11 h-11 rounded-xl bg-gradient-to-br ${track.gradient} flex items-center justify-center shrink-0 relative cursor-pointer active:scale-95 transition-transform shadow-sm`}
                aria-label={isPlaying ? `Pause ${track.title}` : `Preview ${track.title}`}
              >
                {isPlaying ? (
                  <Pause size={16} className="text-white fill-white drop-shadow" />
                ) : (
                  <Play size={16} className="text-white fill-white ml-0.5 drop-shadow" />
                )}
              </button>

              {/* Title & Clean Metadata */}
              <button
                type="button"
                onClick={() => handleUseBuiltin(track)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <p className="text-xs font-bold text-white truncate">{track.title}</p>
                <p className="text-[11px] text-neutral-400 truncate tabular-nums">
                  {track.artist} · {formatDur(track.durationSec)} · {track.category}
                </p>
              </button>

              {/* Bookmark */}
              <button
                type="button"
                onClick={(e) => toggleSaveBuiltin(track.id, e)}
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer shrink-0"
                aria-label={isSaved ? 'Remove bookmark' : 'Bookmark sound'}
              >
                <Bookmark
                  size={15}
                  className={isSaved ? 'fill-amber-400 text-amber-400' : ''}
                />
              </button>

              {/* Use CTA */}
              <button
                type="button"
                onClick={() => handleUseBuiltin(track)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold shrink-0 flex items-center gap-1 cursor-pointer active:scale-95 transition-transform ${
                  isSelected
                    ? 'bg-emerald-500 text-white'
                    : 'bg-rose-500 hover:bg-rose-600 text-white'
                }`}
              >
                {isSelected && <Check size={12} strokeWidth={2.5} />}
                <span>{isSelected ? 'Using' : 'Use'}</span>
              </button>
            </div>
          );
        })}

        {filteredBuiltins.length === 0 && filteredSavedReels.length === 0 && (
          <div className="py-8 text-center space-y-1">
            <Music size={24} className="mx-auto text-neutral-600" />
            <p className="text-xs font-semibold text-neutral-400">
              {activeTab === 'Saved' ? 'No saved sounds yet' : 'No matching sounds found'}
            </p>
          </div>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={() => {
            stopPreview();
            onClose();
          }}
          className="w-full py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 hover:text-white cursor-pointer"
        >
          Done
        </button>
      )}
    </div>
  );
};
