import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Image as ImageIcon,
  MapPin,
  Tag,
  Sliders,
  Camera,
  Video,
  Globe,
  Users,
  Star,
  Lock,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Crop,
  Trash2,
  Plus,
  Loader2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Post, TelegramMediaItem } from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import {
  uploadMediaToTelegram,
  deleteTelegramMedia,
  extractVideoMetadata,
  captureVideoFrameAt,
  formatBytes,
} from '../../utils/telegramMedia';
import { CameraCaptureModal, CapturedMediaResult } from '../media/CameraCaptureModal';
import { ImageEditorModal, EditedImageResult, CropAspectRatio } from '../media/ImageEditorModal';
import { VideoEditorPanel } from '../media/VideoEditorPanel';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: Post) => void;
  initialFiles?: File[] | null;
  onConsumeInitialFiles?: () => void;
}

interface DraftMediaItem {
  id: string;
  file: File;
  type: 'image' | 'video';
  previewUrl: string;
  filter: string;
  aspectRatio: CropAspectRatio;
  width?: number;
  height?: number;
  duration?: number;
  trimStart: number;
  trimEnd: number;
  coverFile?: File;
  coverPreviewUrl?: string;
}

const FILTER_PRESETS = [
  { name: 'Normal', filterClass: 'filter-none' },
  { name: 'Clarendon', filterClass: 'contrast-125 saturate-125 brightness-105' },
  { name: 'Juno', filterClass: 'contrast-115 saturate-140 hue-rotate-5' },
  { name: 'Ludwig', filterClass: 'contrast-105 brightness-110 saturate-90' },
  { name: 'Valencia', filterClass: 'sepia-[0.25] contrast-110 brightness-105' },
  { name: 'Noir', filterClass: 'grayscale contrast-135 brightness-95' },
  { name: 'Warm', filterClass: 'sepia-[0.35] saturate-130 hue-rotate-[-10deg]' },
  { name: 'Cyber', filterClass: 'contrast-130 saturate-150 hue-rotate-30' },
];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  initialFiles,
  onConsumeInitialFiles,
}) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [draftItems, setDraftItems] = useState<DraftMediaItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const [title, setTitle] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [taggedPeople, setTaggedPeople] = useState<string>('');
  const [altText, setAltText] = useState<string>('');
  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>('4:5');
  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [preserveOriginalQuality, setPreserveOriginalQuality] = useState<boolean>(false);

  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [hideLikesCount, setHideLikesCount] = useState<boolean>(false);
  const [allowSharing, setAllowSharing] = useState<boolean>(true);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [editingImageIdx, setEditingImageIdx] = useState<number | null>(null);

  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialFiles && initialFiles.length > 0) {
      addFilesToDraft(initialFiles);
      onConsumeInitialFiles?.();
    }
  }, [isOpen, initialFiles]);

  if (!isOpen) return null;

  const activeItem = draftItems[activeIndex] || null;

  const addFilesToDraft = async (files: FileList | File[]) => {
    setErrorMsg(null);
    const list = Array.from(files).slice(0, Math.max(1, 10 - draftItems.length));

    const added = await Promise.all(
      list.map(async (file): Promise<DraftMediaItem> => {
        const isVideo = file.type.startsWith('video/');
        const previewUrl = URL.createObjectURL(file);
        const id = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        if (isVideo) {
          const meta = await extractVideoMetadata(file);
          const safeDur =
            Number.isFinite(meta.duration) && meta.duration > 0 ? meta.duration : 15;
          let coverFile: File | undefined;
          let coverPreviewUrl: string | undefined;
          try {
            coverFile = await captureVideoFrameAt(file, Math.min(0.4, Math.max(0.08, safeDur / 4)));
            coverPreviewUrl = URL.createObjectURL(coverFile);
          } catch {}
          return {
            id,
            file,
            type: 'video',
            previewUrl,
            filter: 'Normal',
            aspectRatio,
            width: meta.width,
            height: meta.height,
            duration: safeDur,
            trimStart: 0,
            trimEnd: Math.max(1, Math.round(safeDur)),
            coverFile,
            coverPreviewUrl,
          };
        }

        return {
          id,
          file,
          type: 'image',
          previewUrl,
          filter: selectedFilter,
          aspectRatio,
          trimStart: 0,
          trimEnd: 0,
        };
      })
    );

    if (added.length > 0) {
      setDraftItems((prev) => {
        const next = [...prev, ...added].slice(0, 10);
        setActiveIndex(prev.length);
        return next;
      });
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await addFilesToDraft(e.target.files);
      e.target.value = '';
    }
  };

  const handleCameraCaptured = async (res: CapturedMediaResult) => {
    await addFilesToDraft([res.file]);
  };

  const handleRemoveItem = (idx: number) => {
    setDraftItems((prev) => {
      const item = prev[idx];
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item?.coverPreviewUrl) URL.revokeObjectURL(item.coverPreviewUrl);
      const next = prev.filter((_, i) => i !== idx);
      setActiveIndex((cur) => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
  };

  const handleApplyImageEdit = (res: EditedImageResult) => {
    if (editingImageIdx === null) return;
    setDraftItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== editingImageIdx) return item;
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        return {
          ...item,
          file: res.file,
          previewUrl: res.previewUrl,
          aspectRatio: res.aspectRatio,
        };
      })
    );
    setAspectRatio(res.aspectRatio);
  };

  const extractHashtags = (text?: string) => {
    if (!text) return [];
    const matches = text.match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g);
    return matches ? matches.map((m) => m.slice(1)) : [];
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPublishing(false);
    setUploadPercent(0);
    setUploadStage('');
    resetUpload();
  };

  const cleanupFormAndClose = () => {
    draftItems.forEach((d) => {
      if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      if (d.coverPreviewUrl) URL.revokeObjectURL(d.coverPreviewUrl);
    });
    setDraftItems([]);
    setActiveIndex(0);
    setTitle('');
    setCaption('');
    setLocation('');
    setTaggedPeople('');
    setAltText('');
    setErrorMsg(null);
    onClose();
  };

  const handlePublish = async () => {
    if (draftItems.length === 0 || !currentUser || isPublishing) return;

    setErrorMsg(null);
    setIsPublishing(true);
    setUploadPercent(4);
    setUploadStage('প্রসেসিং...');
    startUpload('প্রসেসিং...');

    const controller = new AbortController();
    abortRef.current = controller;

    const uploadedTelegramRefs: { telegramMessageId: number; uniqueMediaId: string; telegramChatId?: string }[] = [];

    try {
      const total = draftItems.length;
      const itemPercents = new Array<number>(total).fill(0);
      const updateOverallProgress = () => {
        const avg = itemPercents.reduce((sum, v) => sum + v, 0) / Math.max(1, total);
        const overall = Math.min(90, Math.max(4, Math.round(avg * 0.9)));
        setUploadPercent(overall);
        setUploadStage('প্রসেসিং...');
        updateProgress(overall, 'প্রসেসিং...');
      };

      const uploadedMediaItems: TelegramMediaItem[] = new Array(total);
      let nextIdx = 0;

      const uploadDraftAt = async (i: number) => {
        const item = draftItems[i];
        const safeDuration =
          typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
            ? item.duration
            : undefined;

        const mainPromise = uploadMediaToTelegram(item.file, {
          category: 'posts',
          username: currentUser.username,
          caption: title.trim() || caption.trim(),
          mediaType: item.type,
          width: item.width,
          height: item.height,
          duration: safeDuration,
          preserveOriginalQuality,
          signal: controller.signal,
          onProgress: (pct) => {
            itemPercents[i] = pct;
            updateOverallProgress();
          },
        });

        const coverPromise =
          item.type === 'video' && item.coverFile
            ? uploadMediaToTelegram(item.coverFile, {
                category: 'posts',
                username: currentUser.username,
                caption: 'Video cover thumbnail',
                mediaType: 'image',
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null);

        const [uploaded, coverUp] = await Promise.all([mainPromise, coverPromise]);

        uploadedTelegramRefs.push({
          telegramMessageId: uploaded.telegramMessageId,
          uniqueMediaId: uploaded.uniqueMediaId,
          telegramChatId: uploaded.telegramChatId,
        });

        let coverImageUrl: string | undefined;
        let coverTelegramFileId: string | undefined;
        let coverTelegramMessageId: number | undefined;

        if (coverUp) {
          uploadedTelegramRefs.push({
            telegramMessageId: coverUp.telegramMessageId,
            uniqueMediaId: coverUp.uniqueMediaId,
            telegramChatId: coverUp.telegramChatId,
          });
          coverImageUrl = coverUp.url;
          coverTelegramFileId = coverUp.telegramFileId;
          coverTelegramMessageId = coverUp.telegramMessageId;
        }

        uploadedMediaItems[i] = {
          ...uploaded,
          coverImageUrl,
          coverTelegramFileId,
          coverTelegramMessageId,
          filter: item.filter || selectedFilter,
          aspectRatio: item.aspectRatio || aspectRatio,
          trimStart: item.type === 'video' && Number.isFinite(item.trimStart) ? item.trimStart : undefined,
          trimEnd: item.type === 'video' && Number.isFinite(item.trimEnd) ? item.trimEnd : undefined,
        };
      };

      const concurrency = Math.min(3, total);
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (nextIdx < total) {
            if (controller.signal.aborted) break;
            const current = nextIdx++;
            await uploadDraftAt(current);
          }
        })
      );

      setUploadPercent(94);
      setUploadStage('প্রসেসিং...');
      updateProgress(94, 'প্রসেসিং...');

      const first = uploadedMediaItems[0];
      const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const hashtags = extractHashtags(`${title} ${caption}`);
      const isCarousel = uploadedMediaItems.length > 1;
      const postMediaType: 'image' | 'video' | 'carousel' = isCarousel
        ? 'carousel'
        : first.type === 'video'
        ? 'video'
        : 'image';

      let closeFriendIds: string[] = [];
      if (audience === 'close_friends') {
        try {
          closeFriendIds = JSON.parse(localStorage.getItem('aissymon_close_friends') || '[]');
        } catch {}
      }

      const cleanTitle = title.trim() || undefined;
      const newPost: Post = {
        id: postId,
        authorId: currentUser.uid,
        authorUsername: currentUser.username,
        authorDisplayName: currentUser.displayName,
        authorPhotoURL: currentUser.photoURL,
        authorIsVerified: currentUser.isVerified,
        authorHasGoldCrown: currentUser.hasGoldCrown,
        imageUrl: first.type === 'video' ? first.coverImageUrl || first.url : first.url,
        mediaType: postMediaType,
        videoUrl: first.type === 'video' ? first.url : undefined,
        coverImageUrl: first.coverImageUrl,
        mediaItems: uploadedMediaItems,
        telegramFileId: first.telegramFileId,
        telegramMessageId: first.telegramMessageId,
        telegramChatId: first.telegramChatId,
        uniqueMediaId: first.uniqueMediaId,
        isReel: !isCarousel && first.type === 'video',
        duration: first.duration,
        trimStart: first.trimStart,
        trimEnd: first.trimEnd,
        preserveOriginalQuality,
        title: cleanTitle,
        caption: caption.trim(),
        filter: selectedFilter,
        aspectRatio,
        location: location.trim() || undefined,
        taggedUsers: taggedPeople
          ? taggedPeople.split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean)
          : undefined,
        hashtags: hashtags.length > 0 ? hashtags : ['SocialCity'],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        audience,
        hideComments: !allowComments,
        hideLikesCount,
        allowSharing,
        altText: altText.trim() || undefined,
        createdAt: new Date(),
      };

      const cleanPostData = sanitizeFirestoreData({
        ...newPost,
        ...(audience === 'close_friends' ? { allowedCloseFriendIds: closeFriendIds } : {}),
        location: location.trim() || null,
        altText: altText.trim() || null,
        taggedUsers: taggedPeople
          ? taggedPeople.split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean)
          : [],
        createdAt: serverTimestamp(),
      });

      try {
        await setDoc(doc(db, 'posts', postId), cleanPostData);
        await setDoc(
          doc(db, 'users', currentUser.uid),
          {
            postsCount: increment(1),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      } catch (dbErr) {
        for (const ref of uploadedTelegramRefs) {
          await deleteTelegramMedia(ref);
        }
        throw dbErr;
      }

      try {
        const cached = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        localStorage.setItem(
          'aissymon_custom_posts',
          JSON.stringify([newPost, ...cached.filter((p: any) => p.id !== newPost.id)].slice(0, 40))
        );
      } catch {}

      finishUpload('✓ সম্পন্ন হয়েছে');
      onPostCreated(newPost);
      setIsPublishing(false);
      cleanupFormAndClose();
    } catch (err: any) {
      resetUpload();
      setIsPublishing(false);
      setUploadPercent(0);
      if (err?.name === 'AbortError') {
        setErrorMsg('আপলোড বাতিল করা হয়েছে।');
      } else {
        setErrorMsg(err?.message || 'পোস্ট আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
      }
    } finally {
      abortRef.current = null;
    }
  };

  const aspectClass =
    aspectRatio === '4:5'
      ? 'aspect-[4/5]'
      : aspectRatio === '16:9'
      ? 'aspect-[16/9]'
      : 'aspect-square';

  const currentFilterClass =
    FILTER_PRESETS.find((f) => f.name === selectedFilter)?.filterClass || 'filter-none';

  return (
    <AnimatePresence>
      <motion.div
        id="create-post-modal"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 30 }}
        transition={{ type: 'spring', damping: 26, stiffness: 280 }}
        className="fixed inset-0 z-50 bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 flex flex-col max-w-[430px] mx-auto overflow-hidden select-none"
      >
        {/* Top Instagram Share Header */}
        <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-10">
          <div className="flex items-center space-x-3">
            <button
              onClick={isPublishing ? handleCancelUpload : cleanupFormAndClose}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 active:scale-90 transition-all"
              aria-label="Close"
            >
              {draftItems.length > 0 ? <ChevronLeft size={22} /> : <X size={22} />}
            </button>
            <div className="flex flex-col">
              <h1 className="font-extrabold text-sm tracking-tight text-neutral-900 dark:text-white">
                নতুন পোস্ট
              </h1>
              <span className="text-[10px] text-neutral-400">
                {draftItems.length > 0 ? 'টাইটেল, থাম্বনেইল ও প্রাইভেসি সেট করুন' : 'গ্যালারি বা ক্যামেরা থেকে বেছে নিন'}
              </span>
            </div>
          </div>

          <button
            id="create-post-share-btn"
            onClick={handlePublish}
            disabled={draftItems.length === 0 || isPublishing}
            className="text-xs font-extrabold bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-black px-4 py-1.5 rounded-full shadow-xs active:scale-95 transition-all"
          >
            {isPublishing ? `${uploadPercent}%` : 'Share'}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={handleFileInput}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4 pb-12">
          {isPublishing && (
            <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-900 dark:text-white">
                <span className="flex items-center space-x-1.5">
                  <Loader2 size={14} className="animate-spin" />
                  <span>{uploadStage || 'প্রসেসিং...'}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="text-rose-500 hover:underline text-[11px]"
                >
                  Cancel
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 dark:bg-white transition-all duration-200"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 font-semibold">
              <span className="flex-1 pr-2">{errorMsg}</span>
              <button
                type="button"
                onClick={handlePublish}
                disabled={draftItems.length === 0 || isPublishing}
                className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold flex items-center space-x-1 shrink-0"
              >
                <RotateCcw size={11} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Show large pickers only when empty; compact action row once media is selected */}
          {draftItems.length === 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => fileInputRef.current?.click()}
                className="p-5 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white rounded-2xl flex flex-col items-center justify-center text-center bg-neutral-50 dark:bg-neutral-900/50 transition-all active:scale-98"
              >
                <div className="p-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white mb-1.5">
                  <ImageIcon size={20} />
                </div>
                <span className="text-xs font-bold">গ্যালারি / ফাইল</span>
                <span className="text-[10px] text-neutral-400 mt-0.5">একাধিক ছবি ও ভিডিও</span>
              </button>

              <button
                type="button"
                disabled={isPublishing}
                onClick={() => setCameraOpen(true)}
                className="p-5 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white rounded-2xl flex flex-col items-center justify-center text-center bg-neutral-50 dark:bg-neutral-900/50 transition-all active:scale-98"
              >
                <div className="p-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white mb-1.5">
                  <Camera size={20} />
                </div>
                <span className="text-xs font-bold">ক্যামেরা দিয়ে তুলুন</span>
                <span className="text-[10px] text-neutral-400 mt-0.5">ছবি বা ভিডিও রেকর্ড</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-bold text-neutral-700 dark:text-neutral-300 truncate">
                  মিডিয়া ({activeIndex + 1}/{draftItems.length}) • {formatBytes(activeItem?.file.size || 0)}
                </span>
                <div className="flex items-center space-x-1.5 shrink-0">
                  {activeItem?.type === 'image' && (
                    <div className="flex items-center space-x-0.5 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg">
                      {(['1:1', '4:5', '16:9'] as CropAspectRatio[]).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            aspectRatio === ratio
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-black font-bold'
                              : 'text-neutral-500'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    disabled={isPublishing || draftItems.length >= 10}
                    className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 disabled:opacity-40"
                    title="ক্যামেরা থেকে আরও যোগ করুন"
                  >
                    <Camera size={14} />
                  </button>
                </div>
              </div>

              {activeItem?.type === 'video' ? (
                <div className="relative">
                  <VideoEditorPanel
                    file={activeItem.file}
                    previewUrl={activeItem.previewUrl}
                    duration={activeItem.duration || 15}
                    trimStart={activeItem.trimStart}
                    trimEnd={activeItem.trimEnd}
                    coverPreviewUrl={activeItem.coverPreviewUrl}
                    onChangeTrim={(start, end) =>
                      setDraftItems((prev) =>
                        prev.map((d, i) => (i === activeIndex ? { ...d, trimStart: start, trimEnd: end } : d))
                      )
                    }
                    onChangeCover={(coverFile, coverPreviewUrl) =>
                      setDraftItems((prev) =>
                        prev.map((d, i) => {
                          if (i !== activeIndex) return d;
                          if (d.coverPreviewUrl) URL.revokeObjectURL(d.coverPreviewUrl);
                          return { ...d, coverFile, coverPreviewUrl };
                        })
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(activeIndex)}
                    className="mt-2 w-full py-1.5 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold flex items-center justify-center space-x-1"
                  >
                    <Trash2 size={13} />
                    <span>এই ভিডিওটি সরান</span>
                  </button>
                </div>
              ) : activeItem ? (
                <div
                  className={`w-full max-h-[340px] bg-neutral-100 dark:bg-neutral-900 rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 relative flex items-center justify-center ${aspectClass}`}
                >
                  <img
                    src={activeItem.previewUrl}
                    alt="Post preview"
                    className={`w-full h-full object-cover ${currentFilterClass}`}
                  />

                  <div className="absolute top-2.5 right-2.5 flex items-center space-x-1.5 z-10">
                    <button
                      type="button"
                      onClick={() => setEditingImageIdx(activeIndex)}
                      className="px-2.5 py-1.5 rounded-full bg-black/75 text-white text-[11px] font-bold flex items-center space-x-1 backdrop-blur-md"
                    >
                      <Crop size={12} />
                      <span>Crop & Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(activeIndex)}
                      className="p-1.5 rounded-full bg-rose-600/90 text-white backdrop-blur-md"
                      title="Remove slide"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {draftItems.length > 1 && (
                    <>
                      {activeIndex > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                          className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/65 text-white"
                        >
                          <ChevronLeft size={18} />
                        </button>
                      )}
                      {activeIndex < draftItems.length - 1 && (
                        <button
                          type="button"
                          onClick={() => setActiveIndex((i) => Math.min(draftItems.length - 1, i + 1))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/65 text-white"
                        >
                          <ChevronRight size={18} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : null}

              {/* Carousel Thumbnail Strip */}
              <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-1">
                {draftItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                      idx === activeIndex
                        ? 'border-neutral-950 dark:border-white scale-105'
                        : 'border-neutral-200 dark:border-neutral-800 opacity-75'
                    }`}
                  >
                    <img
                      src={item.type === 'video' ? item.coverPreviewUrl || item.previewUrl : item.previewUrl}
                      alt={`Slide ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {item.type === 'video' && (
                      <span className="absolute bottom-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white">
                        <Video size={9} />
                      </span>
                    )}
                  </button>
                ))}
                {draftItems.length < 10 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-12 h-12 rounded-xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white shrink-0"
                    title="আরও ছবি/ভিডিও যোগ করুন"
                  >
                    <Plus size={18} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Filter Presets for Images */}
          {activeItem?.type === 'image' && (
            <div className="space-y-1.5">
              <div className="flex items-center space-x-1 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                <Sliders size={13} />
                <span>কালার ফিল্টার</span>
              </div>
              <div className="flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-1">
                {FILTER_PRESETS.map((filter) => (
                  <button
                    key={filter.name}
                    type="button"
                    onClick={() => setSelectedFilter(filter.name)}
                    className="flex flex-col items-center space-y-1 shrink-0"
                  >
                    <div
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all ${
                        selectedFilter === filter.name
                          ? 'border-neutral-950 dark:border-white scale-105 shadow-md'
                          : 'border-neutral-200 dark:border-neutral-800 opacity-75'
                      }`}
                    >
                      <img
                        src={activeItem.previewUrl}
                        alt={filter.name}
                        className={`w-full h-full object-cover ${filter.filterClass}`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">
                      {filter.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Title (Instagram/Reels style post title) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
              টাইটেল / শিরোনাম (Title)
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="পোস্ট বা ভিডিওর টাইটেল লিখুন..."
              className="w-full px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
            />
          </div>

          {/* Caption */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
              ক্যাপশন ও হ্যাশট্যাগ
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="আপনার পোস্ট সম্পর্কে লিখুন... (#hashtags এবং @mentions ব্যবহার করুন)"
              className="w-full px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden focus:border-neutral-900 dark:focus:border-white resize-none"
            />
          </div>

          {/* Quick Hashtags */}
          <div className="flex flex-wrap gap-1.5">
            {['#SocialCity', '#Reels', '#Photography', '#BanglaVibe', '#Dhaka', '#Explore'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setCaption((prev) => (prev ? `${prev} ${tag}` : tag))}
                className="text-[10px] font-semibold px-2.5 py-1 bg-neutral-100 dark:bg-neutral-900 rounded-lg text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800"
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Audience Selector */}
          <div className="space-y-1.5 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300 block">
              অডিয়েন্স ও প্রাইভেসি (Public / Private)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'public', label: 'Public', sub: 'সবার জন্য উন্মুক্ত', icon: Globe },
                { id: 'followers', label: 'Followers', sub: 'শুধু ফলোয়াররা', icon: Users },
                { id: 'close_friends', label: 'Close Friends', sub: 'ক্লোজ ফ্রেন্ডস', icon: Star },
                { id: 'private', label: 'Only Me', sub: 'শুধুমাত্র আপনি (Private)', icon: Lock },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudience(opt.id as any)}
                    className={`p-2.5 rounded-xl border flex items-center space-x-2 text-left transition-all ${
                      active
                        ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <Icon size={15} className="shrink-0" />
                    <div className="flex flex-col">
                      <span className="text-xs font-bold leading-tight">{opt.label}</span>
                      <span
                        className={`text-[9px] leading-tight ${
                          active ? 'opacity-80' : 'text-neutral-400'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Original Media Quality Toggle */}
          <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sparkles size={16} className="text-amber-500 shrink-0" />
              <div className="flex flex-col">
                <span className="text-xs font-bold">Original Quality সংরক্ষণ</span>
                <span className="text-[10px] text-neutral-400">
                  সর্বোচ্চ অরিজিনাল কোয়ালিটি বজায় রাখুন
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPreserveOriginalQuality((p) => !p)}
              className={`w-11 h-6 rounded-full transition-colors relative ${
                preserveOriginalQuality ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full transition-transform ${
                  preserveOriginalQuality
                    ? 'translate-x-5 bg-white dark:bg-black'
                    : 'translate-x-0.5 bg-white'
                }`}
              />
            </button>
          </div>

          {/* Location & Tagging */}
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center space-x-1">
                <MapPin size={13} className="text-rose-500" />
                <span>লোকেশন যোগ করুন</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="যেমন: Dhaka, Bangladesh"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center space-x-1">
                <Tag size={13} />
                <span>কাউকে ট্যাগ করুন (কমা দিয়ে লিখুন)</span>
              </label>
              <input
                type="text"
                value={taggedPeople}
                onChange={(e) => setTaggedPeople(e.target.value)}
                placeholder="যেমন: @saimun, @rahim"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs focus:outline-hidden"
              />
            </div>
          </div>

          {/* Advanced Controls */}
          <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full flex items-center justify-between text-xs font-bold text-neutral-700 dark:text-neutral-300"
            >
              <span>অ্যাডভান্সড পোস্ট কন্ট্রোল</span>
              {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showAdvanced && (
              <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">কমেন্ট চালু রাখুন</span>
                  <button
                    type="button"
                    onClick={() => setAllowComments(!allowComments)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${
                      allowComments ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        allowComments ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">লাইক সংখ্যা লুকান</span>
                  <button
                    type="button"
                    onClick={() => setHideLikesCount(!hideLikesCount)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${
                      hideLikesCount ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        hideLikesCount ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">শেয়ারিং অনুমোদন করুন</span>
                  <button
                    type="button"
                    onClick={() => setAllowSharing(!allowSharing)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${
                      allowSharing ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        allowSharing ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>

                <input
                  type="text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="Alt Text (ছবির বিবরণ লিখুন)..."
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs focus:outline-hidden"
                />
              </div>
            )}
          </div>
        </div>

        <CameraCaptureModal
          isOpen={cameraOpen}
          onClose={() => setCameraOpen(false)}
          mode="both"
          onCapture={handleCameraCaptured}
          onFallbackGallery={(files) => addFilesToDraft(files)}
        />

        <ImageEditorModal
          isOpen={editingImageIdx !== null}
          file={editingImageIdx !== null ? draftItems[editingImageIdx]?.file || null : null}
          defaultAspectRatio={aspectRatio}
          onClose={() => setEditingImageIdx(null)}
          onApply={handleApplyImageEdit}
        />
      </motion.div>
    </AnimatePresence>
  );
};
