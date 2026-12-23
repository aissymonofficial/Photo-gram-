import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Music,
  X,
  Sticker,
  Crop,
  Settings,
  Paintbrush,
  Play,
  Volume2,
  VolumeX,
  Trash2,
  Undo2,
  Check,
  Globe,
  Users,
  Star,
  Lock,
  Plus,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Wand2,
  RotateCw,
  FlipHorizontal2,
  Clock,
} from 'lucide-react';
import {
  MediaDrawStroke,
  MediaStickerOverlay,
  MediaTextOverlay,
  UserProfile,
} from '../../types';
import { FILTER_PRESETS, FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { Avatar } from '../common/Avatar';
import { MediaOverlaysLayer } from './MediaOverlaysLayer';
import { VideoEditorPanel } from '../media/VideoEditorPanel';
import { CropAspectRatio } from '../media/ImageEditorModal';
import { cancelAudioRecording, getLastMicError, startAudioRecording, stopAudioRecording } from '../../utils/audioUtils';
import { getSavedAudioTracks, SavedAudioTrack } from '../../utils/reelActions';
import { TikTokSoundPicker } from './TikTokSoundPicker';
import {
  STICKER_CATEGORIES,
  STICKER_ITEMS,
  CommentStickerArtwork,
  StickerCategory,
} from '../post/CommentExpressions';

export interface StudioMediaSlide {
  id: string;
  file: File;
  type: 'image' | 'video';
  previewUrl: string;
  duration?: number;
  width?: number;
  height?: number;
  trimStart: number;
  trimEnd: number;
  trimModified?: boolean;
  coverFile?: File;
  coverPreviewUrl?: string;
}

type ActiveStudioTool =
  | 'none'
  | 'sound'
  | 'text'
  | 'stickers'
  | 'filters'
  | 'video_edit'
  | 'privacy'
  | 'draw';

interface MediaEditPreviewStudioProps {
  currentUser: UserProfile | null;
  slides: StudioMediaSlide[];
  activeIndex: number;
  onSelectSlide: (idx: number) => void;
  onAddMoreMedia?: () => void;
  onRemoveSlide?: (idx: number) => void;
  canAddMoreSlides?: boolean;

  selectedFilter: string;
  onChangeFilter: (f: string) => void;
  enhance?: boolean;
  onToggleEnhance?: () => void;
  aspectRatio: CropAspectRatio;
  onChangeAspectRatio: (r: CropAspectRatio) => void;
  videoFit: 'contain' | 'cover';
  onChangeVideoFit: (fit: 'contain' | 'cover') => void;
  videoSpeed?: number;
  onChangeVideoSpeed?: (speed: number) => void;
  videoRotation?: number;
  onRotateVideo?: () => void;
  videoFlipX?: boolean;
  onToggleVideoFlipX?: () => void;
  onOpenImageCrop: () => void;

  onChangeVideoTrim: (start: number, end: number) => void;
  onVideoTrimModified: () => void;
  onChangeVideoCover: (coverFile: File, coverPreviewUrl: string) => void;

  textOverlays: MediaTextOverlay[];
  onChangeTextOverlays: (next: MediaTextOverlay[]) => void;
  stickerOverlays: MediaStickerOverlay[];
  onChangeStickerOverlays: (next: MediaStickerOverlay[]) => void;
  drawStrokes: MediaDrawStroke[];
  onChangeDrawStrokes: (next: MediaDrawStroke[]) => void;

  audioFile: File | null;
  audioTitle: string;
  audioPreviewUrl: string;
  muteOriginalAudio: boolean;
  originalAudioVolume?: number;
  onChangeOriginalAudioVolume?: (vol: number) => void;
  addedAudioVolume?: number;
  onChangeAddedAudioVolume?: (vol: number) => void;
  onSetAudio: (file: File | null, title: string, previewUrl: string) => void;
  onChangeAudioTitle: (t: string) => void;
  onToggleMuteOriginalAudio: () => void;

  audience: 'public' | 'followers' | 'close_friends' | 'private';
  onChangeAudience: (a: 'public' | 'followers' | 'close_friends' | 'private') => void;
  allowComments: boolean;
  onChangeAllowComments: (v: boolean) => void;
  hideLikesCount: boolean;
  onChangeHideLikesCount: (v: boolean) => void;
  allowSharing: boolean;
  onChangeAllowSharing: (v: boolean) => void;
  preserveOriginalQuality: boolean;
  onChangePreserveOriginalQuality: (v: boolean) => void;

  onSwitchMediaMode: (target: 'photo' | 'video') => void;
  onBack: () => void;
  onPostToStory: () => void;
  onNext: () => void;
  isPublishing?: boolean;
}

const TEXT_COLORS = [
  '#ffffff',
  '#0a0a0a',
  '#facc15',
  '#38bdf8',
  '#34d399',
  '#f43f5e',
  '#c084fc',
];

const DRAW_COLORS = [
  '#ffffff',
  '#0a0a0a',
  '#f43f5e',
  '#facc15',
  '#34d399',
  '#38bdf8',
  '#c084fc',
];

const BADGE_STICKERS: { content: string; label: string }[] = [
  { content: '📍', label: 'Location' },
  { content: '🔥', label: 'Trending' },
  { content: '✨', label: 'Aesthetic' },
  { content: '💯', label: '100%' },
  { content: '🎵', label: 'Vibe' },
  { content: '📸', label: 'Memories' },
  { content: '❤️', label: 'Love' },
  { content: '🌙', label: 'Night' },
];

const EMOJI_STICKERS = [
  '😂', '😍', '🔥', '❤️', '✨', '🙌', '🥳', '😎',
  '🤩', '💯', '🎵', '📸', '🫶', '💥', '🌟', '🎉',
  '🥰', '🤍', '👑', '⚡', '🌈', '🦋', '🌸', '☕',
];

const FilterCirclesIcon: React.FC<{ size?: number }> = ({ size = 23 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="8.5" r="4.5" />
    <circle cx="8.5" cy="14.8" r="4.5" />
    <circle cx="15.5" cy="14.8" r="4.5" />
  </svg>
);

export const MediaEditPreviewStudio: React.FC<MediaEditPreviewStudioProps> = ({
  currentUser,
  slides,
  activeIndex,
  onSelectSlide,
  onAddMoreMedia,
  onRemoveSlide,
  canAddMoreSlides = false,
  selectedFilter,
  onChangeFilter,
  enhance = false,
  onToggleEnhance,
  aspectRatio,
  onChangeAspectRatio,
  videoFit,
  onChangeVideoFit,
  videoSpeed = 1,
  onChangeVideoSpeed,
  videoRotation = 0,
  onRotateVideo,
  videoFlipX = false,
  onToggleVideoFlipX,
  onOpenImageCrop,
  onChangeVideoTrim,
  onVideoTrimModified,
  onChangeVideoCover,
  textOverlays,
  onChangeTextOverlays,
  stickerOverlays,
  onChangeStickerOverlays,
  drawStrokes,
  onChangeDrawStrokes,
  audioFile,
  audioTitle,
  audioPreviewUrl,
  muteOriginalAudio,
  originalAudioVolume = 1,
  onChangeOriginalAudioVolume,
  addedAudioVolume = 1,
  onChangeAddedAudioVolume,
  onSetAudio,
  onChangeAudioTitle,
  onToggleMuteOriginalAudio,
  audience,
  onChangeAudience,
  allowComments,
  onChangeAllowComments,
  hideLikesCount,
  onChangeHideLikesCount,
  allowSharing,
  onChangeAllowSharing,
  preserveOriginalQuality,
  onChangePreserveOriginalQuality,
  onSwitchMediaMode,
  onBack,
  onPostToStory,
  onNext,
  isPublishing = false,
}) => {
  const activeSlide = slides[activeIndex] || slides[0];
  const isVideo = activeSlide?.type === 'video';

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const voiceTimerRef = useRef<number | null>(null);

  const [activeTool, setActiveTool] = useState<ActiveStudioTool>('none');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);

  // Text composer states
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState<string>('');
  const [textStyle, setTextStyle] = useState<'pill' | 'solid' | 'classic'>('pill');
  const [textColor, setTextColor] = useState<string>('#ffffff');
  const [useTextDuration, setUseTextDuration] = useState<boolean>(false);
  const [textStartSec, setTextStartSec] = useState<number>(0);
  const [textEndSec, setTextEndSec] = useState<number>(5);

  // Draw states
  const [drawColor, setDrawColor] = useState<string>('#ffffff');
  const [drawWidth, setDrawWidth] = useState<number>(1.2);

  // Voiceover recording states
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceSec, setVoiceSec] = useState<number>(0);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [savedAudioTracks, setSavedAudioTracks] = useState<SavedAudioTrack[]>(() =>
    getSavedAudioTracks()
  );
  const [studioStickerTab, setStudioStickerTab] = useState<'stickers' | 'emoji'>('stickers');
  const [studioStickerCat, setStudioStickerCat] = useState<'All' | StickerCategory>('All');

  const baseCssFilter =
    selectedFilter && FILTER_CANVAS_CSS[selectedFilter] && FILTER_CANVAS_CSS[selectedFilter] !== 'none'
      ? FILTER_CANVAS_CSS[selectedFilter]
      : '';
  const enhanceCssFilter = enhance ? 'brightness(1.06) contrast(1.08) saturate(1.12)' : '';
  const combinedMediaFilter = [baseCssFilter, enhanceCssFilter].filter(Boolean).join(' ') || undefined;
  const mediaTransformParts: string[] = [];
  if (isVideo && videoRotation) mediaTransformParts.push(`rotate(${videoRotation}deg)`);
  if (isVideo && videoFlipX) mediaTransformParts.push('scaleX(-1)');
  const combinedMediaTransform = mediaTransformParts.length > 0 ? mediaTransformParts.join(' ') : undefined;

  const thumbForFilter =
    activeSlide?.type === 'video'
      ? activeSlide.coverPreviewUrl || activeSlide.previewUrl
      : activeSlide?.previewUrl;

  const effectiveVideoMuted =
    isMuted ||
    (Boolean(audioPreviewUrl) && muteOriginalAudio) ||
    originalAudioVolume === 0;

  React.useEffect(() => {
    const syncSaved = () => setSavedAudioTracks(getSavedAudioTracks());
    window.addEventListener('sc_saved_audio_sync', syncSaved);
    return () => window.removeEventListener('sc_saved_audio_sync', syncSaved);
  }, []);

  React.useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (v) {
      v.playbackRate = videoSpeed;
      v.volume = Math.max(0, Math.min(1, originalAudioVolume));
    }
    if (a) {
      a.playbackRate = videoSpeed;
      a.volume = Math.max(0, Math.min(1, addedAudioVolume));
    }
    if (isPlaying) {
      v?.play().catch(() => {});
      if (a && audioPreviewUrl) {
        a.muted = isMuted || addedAudioVolume === 0;
        a.play().catch(() => {});
      }
    } else {
      v?.pause();
      a?.pause();
    }
  }, [
    isPlaying,
    isMuted,
    audioPreviewUrl,
    activeSlide?.previewUrl,
    videoSpeed,
    originalAudioVolume,
    addedAudioVolume,
  ]);

  React.useEffect(() => {
    return () => {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      cancelAudioRecording();
    };
  }, []);

  const handleOpenTextTool = (existing?: MediaTextOverlay) => {
    const maxVidSec = Math.max(3, Math.round(activeSlide?.duration || 15));
    if (existing) {
      setEditingTextId(existing.id);
      setTextDraft(existing.text);
      setTextStyle(existing.style);
      setTextColor(existing.color);
      const hasDuration = typeof existing.startSec === 'number' || typeof existing.endSec === 'number';
      setUseTextDuration(hasDuration);
      setTextStartSec(existing.startSec ?? 0);
      setTextEndSec(existing.endSec ?? maxVidSec);
    } else {
      setEditingTextId(null);
      setTextDraft('');
      setTextStyle('pill');
      setTextColor('#ffffff');
      setUseTextDuration(false);
      setTextStartSec(0);
      setTextEndSec(Math.min(5, maxVidSec));
    }
    setActiveTool('text');
  };

  const handleSaveTextOverlay = () => {
    const clean = textDraft.trim();
    if (!clean) {
      if (editingTextId) {
        onChangeTextOverlays(textOverlays.filter((t) => t.id !== editingTextId));
      }
      setActiveTool('none');
      setEditingTextId(null);
      setTextDraft('');
      return;
    }
    const timingFields =
      isVideo && useTextDuration
        ? {
            startSec: Math.max(0, Math.min(textStartSec, textEndSec)),
            endSec: Math.max(textStartSec + 0.5, textEndSec),
          }
        : { startSec: undefined, endSec: undefined };

    if (editingTextId) {
      onChangeTextOverlays(
        textOverlays.map((t) =>
          t.id === editingTextId
            ? { ...t, text: clean, style: textStyle, color: textColor, ...timingFields }
            : t
        )
      );
      setSelectedOverlayId(editingTextId);
    } else {
      const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      onChangeTextOverlays([
        ...textOverlays,
        {
          id,
          text: clean,
          x: 50,
          y: 42 + ((textOverlays.length * 8) % 24),
          color: textColor,
          style: textStyle,
          scale: 1,
          ...timingFields,
        },
      ]);
      setSelectedOverlayId(id);
    }
    setActiveTool('none');
    setEditingTextId(null);
    setTextDraft('');
  };

  const handleAddSticker = (content: string, kind: 'emoji' | 'badge' | 'vector', label?: string) => {
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    onChangeStickerOverlays([
      ...stickerOverlays,
      {
        id,
        content,
        kind,
        label,
        x: 50 + ((stickerOverlays.length % 3) - 1) * 10,
        y: 38 + ((stickerOverlays.length * 9) % 28),
        scale: 1,
      },
    ]);
    setSelectedOverlayId(id);
    setActiveTool('none');
  };

  const handleAudioFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    const titleVal = f.name.replace(/\.[^/.]+$/, '') || 'Custom Sound';
    onSetAudio(f, titleVal, URL.createObjectURL(f));
    setAudioErr(null);
  };

  const handleToggleVoiceRecord = async () => {
    if (isRecordingVoice) {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      setIsRecordingVoice(false);
      const recorded = await stopAudioRecording(voiceSec);
      let blob = recorded.blob;
      if ((!blob || blob.size === 0) && recorded.dataUrl) {
        try {
          blob = await (await fetch(recorded.dataUrl)).blob();
        } catch {}
      }
      if (blob && blob.size > 0) {
        const mime = (recorded.mimeType || blob.type || 'audio/webm').split(';')[0].trim();
        const ext = mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : 'webm';
        const f = new File([blob], `studio_voice_${Date.now()}.${ext}`, { type: mime });
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        onSetAudio(f, `${currentUser?.username || 'Creator'} • Voice`, URL.createObjectURL(f));
      }
      setVoiceSec(0);
    } else {
      setAudioErr(null);
      const started = await startAudioRecording({ forceRetry: true });
      if (!started) {
        setAudioErr(
          getLastMicError() ||
            'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন Allow করে আবার চেষ্টা করুন।'
        );
        return;
      }
      setVoiceSec(0);
      setIsRecordingVoice(true);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSec((s) => s + 1);
      }, 1000);
    }
  };

  const selectedText = textOverlays.find((t) => t.id === selectedOverlayId);
  const selectedSticker = stickerOverlays.find((s) => s.id === selectedOverlayId);

  const hasCustomSound = Boolean(audioFile || audioPreviewUrl);
  const soundLabel = hasCustomSound
    ? audioTitle || 'Custom sound'
    : isVideo && muteOriginalAudio
    ? 'Sound muted'
    : isVideo
    ? 'original sound'
    : 'Add sound';

  const railButtons: {
    id: string;
    label: string;
    active: boolean;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'text',
      label: 'Text',
      active: activeTool === 'text',
      icon: <span className="text-[20px] font-black leading-none tracking-tight">Aa</span>,
      onClick: () => (activeTool === 'text' ? setActiveTool('none') : handleOpenTextTool()),
    },
    {
      id: 'stickers',
      label: 'Stickers',
      active: activeTool === 'stickers',
      icon: <Sticker size={22} strokeWidth={2} />,
      onClick: () => setActiveTool((t) => (t === 'stickers' ? 'none' : 'stickers')),
    },
    {
      id: 'filters',
      label: 'Filters',
      active: activeTool === 'filters' || selectedFilter !== 'Normal',
      icon: <FilterCirclesIcon size={22} />,
      onClick: () => setActiveTool((t) => (t === 'filters' ? 'none' : 'filters')),
    },
    ...(onToggleEnhance
      ? [
          {
            id: 'enhance',
            label: 'Enhance',
            active: enhance,
            icon: <Wand2 size={21} strokeWidth={2} />,
            onClick: onToggleEnhance,
          },
        ]
      : []),
    {
      id: 'crop',
      label: isVideo ? 'Edit' : 'Crop',
      active: activeTool === 'video_edit',
      icon: <Crop size={22} strokeWidth={2} />,
      onClick: () => {
        if (isVideo) {
          setActiveTool((t) => (t === 'video_edit' ? 'none' : 'video_edit'));
        } else {
          onOpenImageCrop();
        }
      },
    },
    {
      id: 'privacy',
      label: 'Privacy\nsettings',
      active: activeTool === 'privacy' || audience !== 'public',
      icon: <Settings size={22} strokeWidth={2} />,
      onClick: () => setActiveTool((t) => (t === 'privacy' ? 'none' : 'privacy')),
    },
    {
      id: 'draw',
      label: 'Draw',
      active: activeTool === 'draw',
      icon: <Paintbrush size={21} strokeWidth={2} />,
      onClick: () => setActiveTool((t) => (t === 'draw' ? 'none' : 'draw')),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-black text-white select-none relative overflow-hidden">
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
        className="hidden"
        onChange={handleAudioFilePicked}
      />

      {audioPreviewUrl && (
        <audio
          ref={audioRef}
          src={audioPreviewUrl}
          loop
          muted={isMuted}
          preload="auto"
          className="hidden"
        />
      )}

      {/* Top Bar: Back Arrow + Center Sound Pill */}
      <div className="h-14 px-3 flex items-center justify-between shrink-0 bg-black z-30">
        <button
          type="button"
          onClick={onBack}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-90 transition-transform cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft size={23} strokeWidth={2.2} />
        </button>

        {/* Sound Pill */}
        <div className="h-9 pl-3.5 pr-1.5 rounded-full bg-neutral-900 border border-white/10 flex items-center gap-2 max-w-[240px]">
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'sound' ? 'none' : 'sound'))}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer"
          >
            <Music size={14} className="shrink-0 text-white" />
            <span className="text-[13px] font-bold text-white truncate">{soundLabel}</span>
          </button>

          <span className="w-px h-4 bg-white/15 shrink-0" />

          <button
            type="button"
            onClick={() => {
              if (hasCustomSound) {
                if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) {
                  URL.revokeObjectURL(audioPreviewUrl);
                }
                onSetAudio(null, '', '');
              } else if (isVideo) {
                onToggleMuteOriginalAudio();
              } else {
                setActiveTool((t) => (t === 'sound' ? 'none' : 'sound'));
              }
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            aria-label={hasCustomSound ? 'Clear selected sound' : 'Sound options'}
          >
            <X size={14} />
          </button>
        </div>

        {/* Right Balance Slot (kept clean to match reference header) */}
        <div className="min-w-[44px]" />
      </div>

      {/* Center Media Stage + Floating Right Tool Rail */}
      <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
        {/* Media Canvas Frame */}
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
          {activeSlide && (
            isVideo ? (
              <video
                ref={videoRef}
                src={activeSlide.previewUrl}
                autoPlay
                loop
                muted={effectiveVideoMuted}
                playsInline
                onLoadedMetadata={(e) => {
                  e.currentTarget.playbackRate = videoSpeed;
                  e.currentTarget.volume = Math.max(0, Math.min(1, originalAudioVolume));
                }}
                onTimeUpdate={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  setCurrentTimeSec(v.currentTime || 0);
                  if (!activeSlide.trimModified && activeSlide.trimStart <= 0.25) return;
                  if (v.currentTime < activeSlide.trimStart) {
                    v.currentTime = activeSlide.trimStart;
                  } else if (activeSlide.trimEnd > activeSlide.trimStart && v.currentTime >= activeSlide.trimEnd) {
                    v.currentTime = activeSlide.trimStart;
                  }
                }}
                onClick={() => {
                  if (activeTool !== 'draw') setIsPlaying((p) => !p);
                }}
                style={{
                  ...(combinedMediaFilter ? { filter: combinedMediaFilter } : {}),
                  ...(combinedMediaTransform ? { transform: combinedMediaTransform } : {}),
                }}
                className={`w-full h-full transition-transform ${
                  videoFit === 'cover' ? 'object-cover' : 'object-contain'
                } cursor-pointer`}
              />
            ) : (
              <img
                src={activeSlide.previewUrl}
                alt="Editing preview"
                style={combinedMediaFilter ? { filter: combinedMediaFilter } : undefined}
                className="w-full h-full object-contain"
              />
            )
          )}

          {/* Live Interactive Overlays Layer (Drawings + Stickers + Draggable Styled Text) */}
          <MediaOverlaysLayer
            textOverlays={textOverlays}
            stickerOverlays={stickerOverlays}
            drawStrokes={drawStrokes}
            currentTimeSec={isVideo ? currentTimeSec : undefined}
            editable
            selectedId={selectedOverlayId}
            onSelectItem={setSelectedOverlayId}
            onMoveText={(id, x, y) =>
              onChangeTextOverlays(
                textOverlays.map((t) => (t.id === id ? { ...t, x, y } : t))
              )
            }
            onEditText={(item) => handleOpenTextTool(item)}
            onDeleteText={(id) => {
              onChangeTextOverlays(textOverlays.filter((t) => t.id !== id));
              if (selectedOverlayId === id) setSelectedOverlayId(null);
            }}
            onMoveSticker={(id, x, y) =>
              onChangeStickerOverlays(
                stickerOverlays.map((s) => (s.id === id ? { ...s, x, y } : s))
              )
            }
            onDeleteSticker={(id) => {
              onChangeStickerOverlays(stickerOverlays.filter((s) => s.id !== id));
              if (selectedOverlayId === id) setSelectedOverlayId(null);
            }}
            isDrawingMode={activeTool === 'draw'}
            activeDrawColor={drawColor}
            activeDrawWidth={drawWidth}
            onAddDrawStroke={(stroke) => onChangeDrawStrokes([...drawStrokes, stroke])}
            onBackgroundTap={() => {
              if (isVideo && activeTool !== 'draw') setIsPlaying((p) => !p);
            }}
          />
        </div>

        {/* Paused Overlay Icon for Video */}
        {isVideo && !isPlaying && activeTool !== 'draw' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <div className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center">
              <Play size={26} className="text-white fill-white ml-0.5" />
            </div>
          </div>
        )}

        {/* Carousel Slide Left/Right Arrows if Multiple Slides */}
        {slides.length > 1 && activeTool !== 'draw' && (
          <>
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={() => onSelectSlide(activeIndex - 1)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft size={18} />
              </button>
            )}
            {activeIndex < slides.length - 1 && (
              <button
                type="button"
                onClick={() => onSelectSlide(activeIndex + 1)}
                className="absolute right-16 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/60 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                aria-label="Next slide"
              >
                <ChevronRight size={18} />
              </button>
            )}
          </>
        )}

        {/* Selected Text / Sticker Quick Size Control */}
        {(selectedText || selectedSticker) && activeTool === 'none' && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-full bg-black/80 border border-white/20 backdrop-blur-md flex items-center gap-2.5">
            <span className="text-[11px] font-bold text-neutral-300">Size</span>
            <input
              type="range"
              min={0.7}
              max={1.9}
              step={0.1}
              value={selectedText?.scale || selectedSticker?.scale || 1}
              onChange={(e) => {
                const nextScale = Number(e.target.value);
                if (selectedText) {
                  onChangeTextOverlays(
                    textOverlays.map((t) =>
                      t.id === selectedText.id ? { ...t, scale: nextScale } : t
                    )
                  );
                } else if (selectedSticker) {
                  onChangeStickerOverlays(
                    stickerOverlays.map((s) =>
                      s.id === selectedSticker.id ? { ...s, scale: nextScale } : s
                    )
                  );
                }
              }}
              className="w-24 accent-white"
            />
            {selectedText && (
              <button
                type="button"
                onClick={() => handleOpenTextTool(selectedText)}
                className="px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold cursor-pointer"
              >
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (selectedText) {
                  onChangeTextOverlays(textOverlays.filter((t) => t.id !== selectedText.id));
                } else if (selectedSticker) {
                  onChangeStickerOverlays(stickerOverlays.filter((s) => s.id !== selectedSticker.id));
                }
                setSelectedOverlayId(null);
              }}
              className="text-rose-400 cursor-pointer"
              aria-label="Delete selected overlay"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}

        {/* Active Freehand Draw Floating Bar */}
        {activeTool === 'draw' && (
          <div className="absolute inset-x-3 bottom-3 z-40 p-3 rounded-2xl bg-neutral-950/95 border border-white/15 backdrop-blur-md space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {DRAW_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDrawColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      drawColor === c ? 'border-white scale-115' : 'border-white/30'
                    }`}
                    aria-label={`Draw color ${c}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                {([0.7, 1.2, 2.2] as const).map((w, idx) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setDrawWidth(w)}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border cursor-pointer ${
                      drawWidth === w
                        ? 'bg-white text-black border-white'
                        : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                    }`}
                    title={`Brush size ${idx + 1}`}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: 4 + idx * 4, height: 4 + idx * 4 }}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={drawStrokes.length === 0}
                  onClick={() => onChangeDrawStrokes(drawStrokes.slice(0, -1))}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 size={13} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  disabled={drawStrokes.length === 0}
                  onClick={() => onChangeDrawStrokes([])}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-bold text-rose-400 disabled:opacity-40 cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveTool('none')}
                className="px-4 py-1.5 rounded-lg bg-white text-black text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <Check size={13} />
                <span>Done</span>
              </button>
            </div>
          </div>
        )}

        {/* Floating Stage Mute Toggle (Bottom-Left) */}
        {(isVideo || Boolean(audioPreviewUrl)) && activeTool === 'none' && slides.length <= 1 && (
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="absolute bottom-3 left-3 z-20 w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
            aria-label="Toggle preview sound"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        )}

        {/* Right Floating Vertical Tool Rail (Exact Match to Reference Design) */}
        {activeTool !== 'draw' && (
          <div className="absolute right-2.5 top-3 z-30 flex flex-col items-center gap-3.5">
            {railButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={btn.onClick}
                className="flex flex-col items-center gap-0.5 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] active:scale-90 transition-transform cursor-pointer"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                    btn.active ? 'bg-white text-black' : 'text-white hover:bg-white/10'
                  }`}
                >
                  {btn.icon}
                </div>
                <span className="text-[10px] font-bold leading-[1.15] text-center whitespace-pre-line">
                  {btn.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Multi-Slide Strip (Only shown if multiple slides or user wants to add another photo/video) */}
        {slides.length > 1 && activeTool === 'none' && (
          <div className="absolute bottom-2.5 left-3 z-20 flex items-center gap-1.5 max-w-[75%] overflow-x-auto no-scrollbar">
            {slides.map((s, idx) => (
              <div key={s.id} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectSlide(idx)}
                  className={`w-10 h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    idx === activeIndex ? 'border-white scale-105' : 'border-white/30 opacity-70'
                  }`}
                >
                  {s.coverPreviewUrl || s.previewUrl ? (
                    s.type === 'video' && !s.coverPreviewUrl ? (
                      <video src={s.previewUrl} muted playsInline className="w-full h-full object-cover" />
                    ) : (
                      <img
                        src={s.coverPreviewUrl || s.previewUrl}
                        alt={`Slide ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    )
                  ) : null}
                </button>
                {onRemoveSlide && slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSlide(idx)}
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/40 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Remove slide"
                  >
                    <X size={9} />
                  </button>
                )}
              </div>
            ))}
            {canAddMoreSlides && onAddMoreMedia && (
              <button
                type="button"
                onClick={onAddMoreMedia}
                className="w-10 h-10 rounded-lg bg-black/60 border border-dashed border-white/40 flex items-center justify-center text-white shrink-0 cursor-pointer"
                aria-label="Add media slide"
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable Active Tool Panel (Sound | Text | Stickers | Filters | Video Trim/Cover | Privacy) */}
      {activeTool !== 'none' && activeTool !== 'draw' && (
        <div className="shrink-0 bg-neutral-950 border-t border-neutral-800 px-4 py-3 space-y-3 max-h-[42dvh] overflow-y-auto no-scrollbar z-30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-white">
              {activeTool === 'sound'
                ? 'Sound & Voiceover'
                : activeTool === 'text'
                ? 'Text Overlay'
                : activeTool === 'stickers'
                ? 'Stickers & Emojis'
                : activeTool === 'filters'
                ? 'Filters'
                : activeTool === 'video_edit'
                ? 'Crop, Cover & Trim'
                : 'Privacy settings'}
            </span>
            <button
              type="button"
              onClick={() => setActiveTool('none')}
              className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-xs font-bold text-white cursor-pointer"
            >
              Done
            </button>
          </div>

          {activeTool === 'sound' && (
            <div className="space-y-2.5">
              <TikTokSoundPicker
                compact
                selectedTitle={audioTitle}
                hasCustomSound={hasCustomSound}
                savedAudioTracks={savedAudioTracks}
                onSelectBuiltinTrack={(file, titleVal, preview) => {
                  if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) {
                    URL.revokeObjectURL(audioPreviewUrl);
                  }
                  onSetAudio(file, titleVal, preview);
                  setAudioErr(null);
                  setIsPlaying(true);
                }}
                onSelectSavedTrack={(track) => {
                  if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) {
                    URL.revokeObjectURL(audioPreviewUrl);
                  }
                  onSetAudio(null, track.title, track.url);
                  setAudioErr(null);
                  setIsPlaying(true);
                }}
                onUploadAudioClick={() => audioInputRef.current?.click()}
                onToggleVoiceRecord={handleToggleVoiceRecord}
                isRecordingVoice={isRecordingVoice}
                voiceSec={voiceSec}
                voiceError={audioErr}
                onClearSelectedSound={() => {
                  if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) {
                    URL.revokeObjectURL(audioPreviewUrl);
                  }
                  onSetAudio(null, '', '');
                }}
              />

              {hasCustomSound && (
                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="text"
                    value={audioTitle}
                    onChange={(e) => onChangeAudioTitle(e.target.value)}
                    placeholder="Sound title..."
                    className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-hidden"
                  />
                </div>
              )}

              {/* TikTok Audio Volume Mixing Sliders */}
              {(isVideo || hasCustomSound) && (onChangeOriginalAudioVolume || onChangeAddedAudioVolume) && (
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
                  {isVideo && onChangeOriginalAudioVolume && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-neutral-300 w-24 shrink-0">
                        Original sound
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={muteOriginalAudio ? 0 : Math.round(originalAudioVolume * 100)}
                        onChange={(e) => onChangeOriginalAudioVolume(Number(e.target.value) / 100)}
                        className="flex-1 accent-white h-1.5"
                      />
                      <span className="text-[11px] font-bold text-white tabular-nums w-8 text-right">
                        {muteOriginalAudio ? 0 : Math.round(originalAudioVolume * 100)}%
                      </span>
                    </div>
                  )}
                  {hasCustomSound && onChangeAddedAudioVolume && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-neutral-300 w-24 shrink-0">
                        Added sound
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(addedAudioVolume * 100)}
                        onChange={(e) => onChangeAddedAudioVolume(Number(e.target.value) / 100)}
                        className="flex-1 accent-white h-1.5"
                      />
                      <span className="text-[11px] font-bold text-white tabular-nums w-8 text-right">
                        {Math.round(addedAudioVolume * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              )}

              {isVideo && (
                <button
                  type="button"
                  onClick={onToggleMuteOriginalAudio}
                  className="w-full py-2 px-3 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-semibold flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    {muteOriginalAudio ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    <span>Mute original video sound</span>
                  </span>
                  <span className="font-bold text-white">{muteOriginalAudio ? 'ON' : 'OFF'}</span>
                </button>
              )}
            </div>
          )}

          {activeTool === 'text' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={90}
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTextOverlay();
                  }}
                  placeholder="Write text to place on photo/video..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-white"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveTextOverlay}
                  className="px-4 py-2.5 rounded-xl bg-white text-black text-xs font-extrabold cursor-pointer"
                >
                  {editingTextId ? 'Update' : 'Add'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'pill', label: 'Dark' },
                      { id: 'solid', label: 'Box' },
                      { id: 'classic', label: 'Plain' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTextStyle(st.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        textStyle === st.id
                          ? 'bg-white text-black border-white'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTextColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                        textColor === c ? 'border-white scale-115' : 'border-white/25'
                      }`}
                      aria-label={`Text color ${c}`}
                    />
                  ))}
                </div>
              </div>

              {isVideo && (
                <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-neutral-300 flex items-center gap-1.5">
                      <Clock size={12} />
                      <span>Set text duration</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setUseTextDuration((v) => !v)}
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer ${
                        useTextDuration ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {useTextDuration ? 'ON' : 'Full video'}
                    </button>
                  </div>
                  {useTextDuration && (() => {
                    const maxSec = Math.max(3, Math.round(activeSlide?.duration || 15));
                    return (
                      <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                        <label className="flex items-center justify-between gap-2 text-neutral-300">
                          <span>Start ({textStartSec.toFixed(1)}s)</span>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, maxSec - 0.5)}
                            step={0.5}
                            value={textStartSec}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setTextStartSec(next);
                              if (next >= textEndSec) setTextEndSec(Math.min(maxSec, next + 0.5));
                            }}
                            className="w-20 accent-white"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-neutral-300">
                          <span>End ({textEndSec.toFixed(1)}s)</span>
                          <input
                            type="range"
                            min={0.5}
                            max={maxSec}
                            step={0.5}
                            value={textEndSec}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              setTextEndSec(Math.max(textStartSec + 0.5, next));
                            }}
                            className="w-20 accent-white"
                          />
                        </label>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {activeTool === 'stickers' && (
            <div className="space-y-2.5">
              {/* Sub-Tabs: Official Stickers | Badges & Emojis */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-0.5 rounded-xl bg-neutral-900 border border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setStudioStickerTab('stickers')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      studioStickerTab === 'stickers'
                        ? 'bg-white text-black'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Stickers
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioStickerTab('emoji')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      studioStickerTab === 'emoji'
                        ? 'bg-white text-black'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Emoji & Tags
                  </button>
                </div>
              </div>

              {studioStickerTab === 'stickers' ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(['All', ...STICKER_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setStudioStickerCat(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                          studioStickerCat === cat
                            ? 'bg-white text-black'
                            : 'bg-neutral-900 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto no-scrollbar py-0.5">
                    {STICKER_ITEMS.filter(
                      (st) => studioStickerCat === 'All' || st.category === studioStickerCat
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleAddSticker(st.id, 'vector', st.title)}
                        className="p-1.5 rounded-2xl hover:bg-neutral-900 active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
                        title={st.title}
                        aria-label={st.title}
                      >
                        <CommentStickerArtwork id={st.id} size="sm" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {BADGE_STICKERS.map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => handleAddSticker(b.content, 'badge', b.label)}
                        className="px-3 py-1.5 rounded-xl bg-white text-black text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <span>{b.content}</span>
                        <span>{b.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {EMOJI_STICKERS.map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => handleAddSticker(emo, 'emoji')}
                        className="h-10 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-xl flex items-center justify-center cursor-pointer"
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTool === 'filters' && (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5">
              {FILTER_PRESETS.map((preset) => {
                const active = selectedFilter === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => onChangeFilter(preset.name)}
                    className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <div
                      className={`w-12 h-12 rounded-xl overflow-hidden border-2 transition-all ${
                        active ? 'border-white scale-105' : 'border-neutral-800 opacity-75'
                      }`}
                    >
                      {thumbForFilter ? (
                        <img
                          src={thumbForFilter}
                          alt={preset.name}
                          className={`w-full h-full object-cover ${preset.filterClass}`}
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-800" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-semibold ${
                        active ? 'text-white font-bold' : 'text-neutral-400'
                      }`}
                    >
                      {preset.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTool === 'video_edit' && isVideo && activeSlide && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                  <Maximize2 size={13} />
                  <span>Video Framing</span>
                </span>
                <div className="flex items-center gap-1 bg-neutral-900 p-0.5 rounded-lg border border-neutral-800">
                  <button
                    type="button"
                    onClick={() => onChangeVideoFit('contain')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      videoFit === 'contain' ? 'bg-white text-black' : 'text-neutral-400'
                    }`}
                  >
                    Fit (Full)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeVideoFit('cover')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      videoFit === 'cover' ? 'bg-white text-black' : 'text-neutral-400'
                    }`}
                  >
                    Crop Fill
                  </button>
                </div>
              </div>

              {(onChangeVideoSpeed || onRotateVideo || onToggleVideoFlipX) && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900 border border-neutral-800">
                  {onChangeVideoSpeed && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-neutral-400 mr-1">Speed</span>
                      {[0.5, 1, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => onChangeVideoSpeed(spd)}
                          className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                            videoSpeed === spd
                              ? 'bg-white text-black'
                              : 'bg-neutral-800 text-neutral-300 hover:text-white'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {onRotateVideo && (
                      <button
                        type="button"
                        onClick={onRotateVideo}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          videoRotation !== 0
                            ? 'bg-white text-black'
                            : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                        }`}
                      >
                        <RotateCw size={12} />
                        <span>{videoRotation ? `${videoRotation}°` : 'Rotate'}</span>
                      </button>
                    )}
                    {onToggleVideoFlipX && (
                      <button
                        type="button"
                        onClick={onToggleVideoFlipX}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          videoFlipX
                            ? 'bg-white text-black'
                            : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                        }`}
                      >
                        <FlipHorizontal2 size={12} />
                        <span>Flip</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <VideoEditorPanel
                file={activeSlide.file}
                previewUrl={activeSlide.previewUrl}
                duration={activeSlide.duration || 15}
                trimStart={activeSlide.trimStart}
                trimEnd={activeSlide.trimEnd}
                trimModified={Boolean(activeSlide.trimModified)}
                coverPreviewUrl={activeSlide.coverPreviewUrl}
                darkSurface
                hidePreviewPlayer
                onChangeTrim={onChangeVideoTrim}
                onTrimModified={onVideoTrimModified}
                onChangeCover={onChangeVideoCover}
              />
            </div>
          )}

          {activeTool === 'privacy' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'public', label: 'Everyone', icon: Globe },
                    { id: 'followers', label: 'Followers', icon: Users },
                    { id: 'close_friends', label: 'Close Friends', icon: Star },
                    { id: 'private', label: 'Only you', icon: Lock },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = audience === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeAudience(opt.id)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                      }`}
                    >
                      <Icon size={14} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {[
                { label: 'Allow comments', val: allowComments, toggle: () => onChangeAllowComments(!allowComments) },
                { label: 'Hide likes count', val: hideLikesCount, toggle: () => onChangeHideLikesCount(!hideLikesCount) },
                { label: 'Allow sharing', val: allowSharing, toggle: () => onChangeAllowSharing(!allowSharing) },
                { label: 'High-quality upload', val: preserveOriginalQuality, toggle: () => onChangePreserveOriginalQuality(!preserveOriginalQuality) },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-1">
                  <span className="text-xs font-semibold text-neutral-200">{row.label}</span>
                  <button
                    type="button"
                    onClick={row.toggle}
                    className={`w-10 h-5.5 rounded-full transition-colors relative cursor-pointer ${
                      row.val ? 'bg-white' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-4.5 h-4.5 rounded-full transition-transform ${
                        row.val ? 'translate-x-5 bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Mode Switcher ([ Photo | Video ]) + Dual Buttons ([ Your Story ] | [ Next ]) */}
      <div className="shrink-0 bg-black pt-2 pb-safe">
        {/* Centered Photo / Video Mode Pill */}
        <div className="flex items-center justify-center pb-3">
          <div className="inline-flex items-center p-1 rounded-full bg-neutral-900 border border-white/10">
            <button
              type="button"
              onClick={() => onSwitchMediaMode('photo')}
              className={`px-5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                !isVideo
                  ? 'bg-neutral-700 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Photo
            </button>
            <button
              type="button"
              onClick={() => onSwitchMediaMode('video')}
              className={`px-5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                isVideo
                  ? 'bg-neutral-700 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Video
            </button>
          </div>
        </div>

        {/* Dual Action Footer: White Your Story | Neutral Next (No Pink) */}
        <div className="grid grid-cols-2 gap-3 px-4 pb-4">
          <button
            type="button"
            disabled={isPublishing}
            onClick={onPostToStory}
            className="h-12 rounded-xl bg-white hover:bg-neutral-100 text-black text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50 cursor-pointer"
          >
            <Avatar
              src={currentUser?.photoURL}
              alt={currentUser?.username || 'You'}
              size="xs"
              showCrownCorner={false}
            />
            <span>Your Story</span>
          </button>

          <button
            type="button"
            disabled={isPublishing}
            onClick={onNext}
            className="h-12 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-white/15 text-white text-sm font-extrabold flex items-center justify-center active:scale-[0.98] transition-transform disabled:opacity-50 cursor-pointer"
          >
            <span>Next</span>
          </button>
        </div>
      </div>
    </div>
  );
};
