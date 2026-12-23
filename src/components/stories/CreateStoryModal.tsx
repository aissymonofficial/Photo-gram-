import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Image as ImageIcon,
  Sparkles,
  Upload,
  Camera,
  SlidersHorizontal,
  Video,
  RotateCcw,
  Type,
  Star,
  Globe,
  Scissors,
  Volume2,
  VolumeX,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Story } from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import {
  uploadMediaToTelegram,
  deleteTelegramMedia,
  extractVideoMetadata,
  captureVideoFrameAt,
  formatBytes,
} from '../../utils/telegramMedia';
import { CameraCaptureModal, CapturedMediaResult } from '../media/CameraCaptureModal';
import { ImageEditorModal, EditedImageResult } from '../media/ImageEditorModal';
import { VideoEditorPanel } from '../media/VideoEditorPanel';
import { FILTER_PRESETS, FILTER_CLASSES } from '../../utils/filterPresets';
import { useBackHandler } from '../../utils/backStack';
import { safeLocalStorageSet, compactStoriesForCache } from '../../utils/safeStorage';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (newStory: Story) => void;
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

type StoryToolTab = 'none' | 'filters' | 'text' | 'edit' | 'audience';
type OverlayStyle = 'pill' | 'solid' | 'classic';

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
  initialFile,
  onConsumeInitialFile,
}) => {
  const { currentUser } = useAuth();
  const { runManagedUploadTask, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>('');
  const [duration, setDuration] = useState<number>(5);
  const [rawVideoDuration, setRawVideoDuration] = useState<number>(15);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(15);
  const [trimModified, setTrimModified] = useState<boolean>(false);
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 1080,
    height: 1920,
  });

  const [caption, setCaption] = useState<string>('');
  const [overlayStyle, setOverlayStyle] = useState<OverlayStyle>('pill');
  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [audience, setAudience] = useState<'public' | 'close_friends'>('public');
  const [activeTool, setActiveTool] = useState<StoryToolTab>('none');

  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialFile) {
      void loadSelectedFile(initialFile);
      onConsumeInitialFile?.();
    }
  }, [isOpen, initialFile]);

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPublishing(false);
    resetUpload();
  };

  const handleCloseClean = () => {
    if (isPublishing) {
      handleCancelUpload();
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setMediaFile(null);
    setCoverFile(null);
    setCoverPreviewUrl('');
    setPreviewUrl('');
    setCaption('');
    setOverlayStyle('pill');
    setSelectedFilter('Normal');
    setAudience('public');
    setActiveTool('none');
    setTrimStart(0);
    setTrimEnd(15);
    setTrimModified(false);
    setMuteOriginalAudio(false);
    setErrorMsg(null);
    onClose();
  };

  useBackHandler(isOpen && !cameraOpen && !editorOpen, () => {
    if (activeTool !== 'none') {
      setActiveTool('none');
      return;
    }
    handleCloseClean();
  });

  if (!isOpen) return null;

  const loadSelectedFile = async (file: File) => {
    setErrorMsg(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);

    const isVid = file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    setMediaFile(file);
    setMediaType(isVid ? 'video' : 'image');
    setPreviewUrl(url);
    setTrimStart(0);
    setTrimModified(false);
    setMuteOriginalAudio(false);

    if (isVid) {
      const meta = await extractVideoMetadata(file);
      const rawDur = Number.isFinite(meta.duration) && meta.duration > 0 ? meta.duration : 15;
      const safeDur = Math.max(3, Math.min(60, Math.round(rawDur)));
      setRawVideoDuration(rawDur);
      setTrimEnd(Math.min(rawDur, 60));
      setDuration(safeDur);
      setDimensions({ width: meta.width, height: meta.height });
      try {
        const thumb = await captureVideoFrameAt(file, Math.min(0.4, Math.max(0.08, rawDur / 3)));
        setCoverFile(thumb);
        setCoverPreviewUrl(URL.createObjectURL(thumb));
      } catch {
        setCoverFile(null);
        setCoverPreviewUrl('');
      }
    } else {
      setDuration(5);
      setCoverFile(null);
      setCoverPreviewUrl('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadSelectedFile(file);
    e.target.value = '';
  };

  const handleCameraCapture = async (res: CapturedMediaResult) => {
    await loadSelectedFile(res.file);
  };

  const handleApplyImageEdit = (res: EditedImageResult) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setMediaFile(res.file);
    setMediaType('image');
    setPreviewUrl(res.previewUrl);
  };

  const handlePostStory = () => {
    if (!mediaFile || !currentUser || isPublishing) return;

    const mFile = mediaFile;
    const cFile = coverFile;
    const mType = mediaType;
    const effectiveTrimEnd = trimModified ? trimEnd : undefined;
    const effectiveTrimStart = trimModified && trimStart > 0.2 ? trimStart : undefined;
    const computedDuration =
      mType === 'video'
        ? Math.max(3, Math.min(60, Math.round((effectiveTrimEnd || duration) - (effectiveTrimStart || 0))))
        : duration;
    const sDims = { ...dimensions };
    const cleanCaptionVal = caption.trim() || undefined;
    const chosenFilter = selectedFilter !== 'Normal' ? selectedFilter : undefined;
    const chosenOverlayStyle = cleanCaptionVal ? overlayStyle : undefined;
    const chosenAudience = audience;
    const chosenMuteOriginal = mType === 'video' && muteOriginalAudio ? true : undefined;
    const storyAuthor = { ...currentUser };

    handleCloseClean();

    runManagedUploadTask({
      fileName: mFile.name || 'story_media',
      mediaType: mType,
      category: 'stories',
      task: async ({ signal, onProgress }) => {
        const uploadedRefs: {
          telegramMessageId: number;
          uniqueMediaId: string;
          telegramChatId?: string;
        }[] = [];

        try {
          const coverPromise =
            mType === 'video' && cFile
              ? uploadMediaToTelegram(cFile, {
                  category: 'stories',
                  username: storyAuthor.username,
                  caption: 'Story video cover',
                  mediaType: 'image',
                  signal,
                })
                  .then((res) => {
                    if (res) {
                      uploadedRefs.push({
                        telegramMessageId: res.telegramMessageId,
                        uniqueMediaId: res.uniqueMediaId,
                        telegramChatId: res.telegramChatId,
                      });
                    }
                    return res;
                  })
                  .catch(() => null)
              : Promise.resolve(null);

          const [uploadedMain, uploadedCover] = await Promise.all([
            uploadMediaToTelegram(mFile, {
              category: 'stories',
              username: storyAuthor.username,
              caption: cleanCaptionVal || 'Social City 24h Story',
              mediaType: mType,
              width: sDims.width,
              height: sDims.height,
              duration: mType === 'video' ? computedDuration : undefined,
              signal,
              onProgress: (pct, stage) => {
                const scaled = Math.min(98, Math.max(4, Math.round(pct)));
                onProgress(scaled, stage || (scaled >= 87 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে'));
              },
            }).then((res) => {
              uploadedRefs.push({
                telegramMessageId: res.telegramMessageId,
                uniqueMediaId: res.uniqueMediaId,
                telegramChatId: res.telegramChatId,
              });
              return res;
            }),
            coverPromise,
          ]);

          if (signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          let coverUrl = uploadedMain.url;
          if (uploadedCover) {
            coverUrl = uploadedCover.url;
          }

          onProgress(99, 'প্রসেসিং...');

          const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const newStory: Story = {
            id: storyId,
            authorId: storyAuthor.uid,
            authorUsername: storyAuthor.username,
            authorDisplayName: storyAuthor.displayName,
            authorPhotoURL: storyAuthor.photoURL,
            authorIsVerified: storyAuthor.isVerified,
            authorHasGoldCrown: storyAuthor.hasGoldCrown,
            imageUrl: mType === 'video' ? coverUrl : uploadedMain.url,
            mediaType: mType,
            videoUrl: mType === 'video' ? uploadedMain.url : undefined,
            coverImageUrl: mType === 'video' ? coverUrl : undefined,
            textOverlay: cleanCaptionVal,
            overlayStyle: chosenOverlayStyle,
            filter: chosenFilter,
            audience: chosenAudience,
            trimStart: effectiveTrimStart,
            trimEnd: effectiveTrimEnd,
            muteOriginalAudio: chosenMuteOriginal,
            telegramFileId: uploadedMain.telegramFileId,
            telegramMessageId: uploadedMain.telegramMessageId,
            telegramChatId: uploadedMain.telegramChatId,
            uniqueMediaId: uploadedMain.uniqueMediaId,
            duration: computedDuration,
            caption: cleanCaptionVal,
            createdAt: new Date(),
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
            viewsCount: 0,
            views: [],
          };

          const cleanStoryData = sanitizeFirestoreData({
            ...newStory,
            authorPhotoURL: storyAuthor.photoURL || '',
            authorIsVerified: !!storyAuthor.isVerified,
            authorHasGoldCrown: !!storyAuthor.hasGoldCrown,
            createdAt: serverTimestamp(),
            expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
          });

          try {
            const writePromise = setDoc(doc(db, 'stories', storyId), cleanStoryData);
            void writePromise.catch(async () => {
              for (const r of uploadedRefs) {
                await deleteTelegramMedia(r).catch(() => {});
              }
            });
            await Promise.race([
              writePromise,
              new Promise((resolve) => window.setTimeout(resolve, 2500)),
            ]);
          } catch (dbErr) {
            for (const r of uploadedRefs) {
              await deleteTelegramMedia(r).catch(() => {});
            }
            throw dbErr;
          }

          try {
            const cached = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
            safeLocalStorageSet(
              'aissymon_custom_stories',
              JSON.stringify(
                compactStoriesForCache(
                  [newStory, ...cached.filter((s: any) => s.id !== newStory.id)],
                  15
                )
              )
            );
          } catch {}

          onStoryCreated(newStory);
        } catch (err) {
          if (signal.aborted) {
            for (const r of uploadedRefs) {
              deleteTelegramMedia(r).catch(() => {});
            }
          }
          throw err;
        }
      },
    });
  };

  const filterClass = FILTER_CLASSES[selectedFilter] || '';
  const overlayPillClass =
    overlayStyle === 'solid'
      ? 'bg-white text-black px-4 py-1.5 rounded-xl font-extrabold shadow-lg'
      : overlayStyle === 'classic'
      ? 'text-white font-black drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] px-3 py-1 text-base'
      : 'bg-black/70 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full font-semibold border border-white/20 shadow-md';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 md:p-4 select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          className="w-full md:max-w-[460px] h-[100dvh] md:h-[92dvh] md:rounded-3xl bg-white dark:bg-black text-neutral-950 dark:text-white border-0 md:border md:border-neutral-200 md:dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Hidden Gallery Picker */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Top Bar */}
          <div className="shrink-0 px-3 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-white dark:bg-black">
            <button
              type="button"
              onClick={handleCloseClean}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 cursor-pointer"
              aria-label="Close"
            >
              <X size={22} />
            </button>

            <div className="flex items-center space-x-2">
              <Sparkles size={15} className="text-neutral-950 dark:text-white" />
              <h2 className="font-extrabold text-sm tracking-tight">২৪ ঘণ্টার স্টোরি স্টুডিও</h2>
            </div>

            <button
              type="button"
              onClick={handlePostStory}
              disabled={!mediaFile || isPublishing}
              className="min-h-[38px] px-4 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-extrabold disabled:opacity-35 active:scale-95 transition-transform cursor-pointer"
            >
              শেয়ার
            </button>
          </div>

          {errorMsg && (
            <div className="mx-3 mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center justify-between shrink-0">
              <span className="leading-snug">{errorMsg}</span>
              {mediaFile && (
                <button
                  type="button"
                  onClick={handlePostStory}
                  className="ml-2 px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold flex items-center space-x-1 shrink-0"
                >
                  <RotateCcw size={11} />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Full-Bleed 9:16 TikTok-Style Media Stage */}
          <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
            {previewUrl ? (
              <>
                {mediaType === 'video' ? (
                  <video
                    ref={previewVideoRef}
                    src={previewUrl}
                    autoPlay
                    muted={muteOriginalAudio}
                    loop
                    playsInline
                    onTimeUpdate={() => {
                      const v = previewVideoRef.current;
                      if (!v || !trimModified) return;
                      if (v.currentTime < trimStart) v.currentTime = trimStart;
                      else if (trimEnd > trimStart && v.currentTime >= trimEnd) {
                        v.currentTime = trimStart;
                      }
                    }}
                    className={`w-full h-full object-contain bg-black ${filterClass}`}
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Story preview"
                    className={`w-full h-full object-contain bg-black ${filterClass}`}
                  />
                )}

                {/* Live Top-Left Metadata */}
                <div className="absolute top-3 left-3 z-20 flex items-center space-x-1.5">
                  {mediaType === 'video' && (
                    <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[10px] font-bold flex items-center space-x-1 border border-white/15">
                      <Video size={11} className="text-rose-400" />
                      <span>
                        {trimModified
                          ? `${Math.max(1, Math.round(trimEnd - trimStart))}s`
                          : `${duration}s`}
                      </span>
                    </span>
                  )}
                  {audience === 'close_friends' && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-600/90 text-white text-[10px] font-bold flex items-center space-x-1">
                      <Star size={10} className="fill-white" />
                      <span>Close Friends</span>
                    </span>
                  )}
                  {mediaFile && (
                    <span className="px-2 py-1 rounded-full bg-black/60 text-neutral-300 text-[10px] border border-white/10">
                      {formatBytes(mediaFile.size)}
                    </span>
                  )}
                </div>

                {/* Live Quick Media Replacement + Mute Toggle */}
                <div className="absolute top-3 right-3 z-20 flex flex-col items-end space-y-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-w-[40px] min-h-[40px] px-2.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer active:scale-95"
                  >
                    <Upload size={13} />
                    <span>বদলান</span>
                  </button>
                  {mediaType === 'video' && (
                    <button
                      type="button"
                      onClick={() => setMuteOriginalAudio((m) => !m)}
                      className="min-w-[40px] min-h-[40px] rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer active:scale-95"
                      aria-label="Toggle story original audio"
                      title={muteOriginalAudio ? 'মূল সাউন্ড চালু করুন' : 'মূল সাউন্ড মিউট করুন'}
                    >
                      {muteOriginalAudio ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  )}
                </div>

                {/* Text Overlay Preview */}
                {caption.trim() && (
                  <div className="absolute bottom-5 inset-x-4 z-20 text-center pointer-events-none">
                    <span className={`inline-block text-xs max-w-[90%] break-words ${overlayPillClass}`}>
                      {caption.trim()}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="px-6 text-center space-y-5 max-w-xs mx-auto">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-neutral-900 border border-white/15 flex items-center justify-center text-white">
                  <ImageIcon size={30} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-white">স্টোরি তৈরি করুন</p>
                  <p className="text-xs text-neutral-400">
                    গ্যালারি থেকে ছবি বা ভিডিও বেছে নিন অথবা ক্যামেরা চালু করুন।
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-3 px-3 rounded-xl bg-white text-black text-xs font-extrabold flex items-center justify-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
                  >
                    <Upload size={15} />
                    <span>গ্যালারি</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="py-3 px-3 rounded-xl bg-neutral-900 border border-white/25 text-white text-xs font-bold flex items-center justify-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
                  >
                    <Camera size={15} />
                    <span>ক্যামেরা</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Expandable TikTok-Style Tool Drawer */}
          {activeTool !== 'none' && mediaFile && (
            <div className="shrink-0 max-h-[42dvh] overflow-y-auto bg-white dark:bg-black border-t border-neutral-200 dark:border-neutral-800 px-4 py-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 dark:text-white">
                  {activeTool === 'filters'
                    ? 'ফিল্টার ও কালার'
                    : activeTool === 'text'
                    ? 'টেক্সট ওভারলে'
                    : activeTool === 'edit'
                    ? mediaType === 'video'
                      ? 'ভিডিও কভার ও ট্রিম'
                      : 'ছবি ক্রপ ও এডিট'
                    : 'অডিয়েন্স সেটিংস'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTool('none')}
                  className="text-xs font-bold text-neutral-600 dark:text-neutral-300 px-2 py-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer flex items-center space-x-1"
                >
                  <Check size={14} />
                  <span>সম্পন্ন</span>
                </button>
              </div>

              {activeTool === 'filters' && (
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-1">
                  {FILTER_PRESETS.map((preset) => {
                    const active = selectedFilter === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setSelectedFilter(preset.name)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 border transition-all cursor-pointer ${
                          active
                            ? 'bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-950 dark:border-white'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTool === 'text' && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="স্টোরির টেক্সট লিখুন..."
                    className="w-full px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden focus:border-neutral-950 dark:focus:border-white"
                  />
                  <div className="flex items-center space-x-2">
                    {(
                      [
                        { id: 'pill', label: 'ডার্ক পিল' },
                        { id: 'solid', label: 'সাদা বক্স' },
                        { id: 'classic', label: 'ক্লাসিক' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setOverlayStyle(st.id)}
                        className={`flex-1 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          overlayStyle === st.id
                            ? 'bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-950 dark:border-white'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'edit' &&
                (mediaType === 'video' ? (
                  <VideoEditorPanel
                    file={mediaFile}
                    previewUrl={previewUrl}
                    duration={rawVideoDuration}
                    trimStart={trimStart}
                    trimEnd={trimEnd}
                    trimModified={trimModified}
                    coverPreviewUrl={coverPreviewUrl}
                    hidePreviewPlayer
                    onTrimModified={() => setTrimModified(true)}
                    onChangeTrim={(s, e) => {
                      setTrimStart(s);
                      setTrimEnd(e);
                    }}
                    onChangeCover={(cFile, cUrl) => {
                      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
                      setCoverFile(cFile);
                      setCoverPreviewUrl(cUrl);
                    }}
                  />
                ) : (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                    <span className="text-xs font-semibold">ছবি ক্রপ, রোটেট ও অ্যাডজাস্ট করুন</span>
                    <button
                      type="button"
                      onClick={() => setEditorOpen(true)}
                      className="px-3.5 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-extrabold cursor-pointer"
                    >
                      এডিটর খুলুন
                    </button>
                  </div>
                ))}

              {activeTool === 'audience' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAudience('public')}
                    className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                      audience === 'public'
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-950 dark:border-white'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 text-xs font-extrabold">
                      <Globe size={14} />
                      <span>সবাই (Your Story)</span>
                    </div>
                    <p className="text-[10px] opacity-75">ফলোয়ার ও প্রোফাইল দর্শকরা দেখবেন</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudience('close_friends')}
                    className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                      audience === 'close_friends'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 text-xs font-extrabold">
                      <Star size={14} />
                      <span>Close Friends</span>
                    </div>
                    <p className="text-[10px] opacity-75">শুধু কাছের বন্ধুরা দেখবেন</p>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Bottom TikTok-Style Tool Bar + Share Button */}
          <div className="shrink-0 px-3 py-2.5 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black flex items-center justify-between gap-2">
            <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="min-h-[42px] px-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white text-[11px] font-bold flex flex-col items-center justify-center space-y-0.5 cursor-pointer shrink-0"
              >
                <Camera size={15} />
                <span>ক্যামেরা</span>
              </button>

              {mediaFile && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTool((t) => (t === 'filters' ? 'none' : 'filters'))}
                    className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center space-y-0.5 cursor-pointer shrink-0 ${
                      activeTool === 'filters' || selectedFilter !== 'Normal'
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white'
                    }`}
                  >
                    <Sparkles size={15} />
                    <span>ফিল্টার</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTool((t) => (t === 'text' ? 'none' : 'text'))}
                    className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center space-y-0.5 cursor-pointer shrink-0 ${
                      activeTool === 'text' || caption.trim()
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white'
                    }`}
                  >
                    <Type size={15} />
                    <span>টেক্সট</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (mediaType === 'image') {
                        setEditorOpen(true);
                      } else {
                        setActiveTool((t) => (t === 'edit' ? 'none' : 'edit'));
                      }
                    }}
                    className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center space-y-0.5 cursor-pointer shrink-0 ${
                      activeTool === 'edit'
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white'
                    }`}
                  >
                    {mediaType === 'video' ? <Scissors size={15} /> : <SlidersHorizontal size={15} />}
                    <span>{mediaType === 'video' ? 'ট্রিম' : 'এডিট'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTool((t) => (t === 'audience' ? 'none' : 'audience'))}
                    className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center space-y-0.5 cursor-pointer shrink-0 ${
                      activeTool === 'audience' || audience === 'close_friends'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white'
                    }`}
                  >
                    <Star size={15} />
                    <span>অডিয়েন্স</span>
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handlePostStory}
              disabled={!mediaFile || isPublishing}
              className="min-h-[42px] px-4 rounded-xl bg-neutral-950 dark:bg-white hover:opacity-90 text-xs font-extrabold text-white dark:text-black shadow-lg disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer shrink-0"
            >
              পোস্ট করুন
            </button>
          </div>
        </motion.div>

        <CameraCaptureModal
          isOpen={cameraOpen}
          onClose={() => setCameraOpen(false)}
          mode="both"
          initialCaptureType="photo"
          onCapture={handleCameraCapture}
          onFallbackGallery={(files) => {
            if (files[0]) void loadSelectedFile(files[0]);
          }}
        />

        <ImageEditorModal
          isOpen={editorOpen}
          file={mediaType === 'image' ? mediaFile : null}
          defaultAspectRatio="4:5"
          onClose={() => setEditorOpen(false)}
          onApply={handleApplyImageEdit}
        />
      </div>
    </AnimatePresence>
  );
};
