import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Image as ImageIcon,
  Camera,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import {
  MediaDrawStroke,
  MediaStickerOverlay,
  MediaTextOverlay,
  Post,
  Story,
  TelegramMediaItem,
} from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import {
  uploadMediaToTelegram,
  deleteTelegramMedia,
  extractVideoMetadata,
  captureVideoFrameAt,
} from '../../utils/telegramMedia';
import { CameraCaptureModal, CapturedMediaResult } from '../media/CameraCaptureModal';
import { ImageEditorModal, EditedImageResult, CropAspectRatio } from '../media/ImageEditorModal';
import { FILTER_CLASSES } from '../../utils/filterPresets';
import { safeLocalStorageSet, compactPostsForCache, compactStoriesForCache } from '../../utils/safeStorage';
import { useBackHandler } from '../../utils/backStack';
import { TikTokPublishDetailsView } from './TikTokPublishDetailsView';
import { MediaEditPreviewStudio } from './MediaEditPreviewStudio';
import { bakePhotoEditsToFile } from './MediaOverlaysLayer';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: Post) => void;
  onStoryCreated?: (newStory: Story) => void;
  initialFiles?: File[] | null;
  initialFilter?: string;
  initialAudioFile?: File | null;
  initialAudioUrl?: string;
  initialAudioTitle?: string;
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
  trimModified?: boolean;
  coverFile?: File;
  coverPreviewUrl?: string;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  onStoryCreated,
  initialFiles,
  initialFilter,
  initialAudioFile,
  initialAudioUrl,
  initialAudioTitle,
  onConsumeInitialFiles,
}) => {
  const { currentUser } = useAuth();
  const { runManagedUploadTask, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoOnlyInputRef = useRef<HTMLInputElement>(null);
  const videoOnlyInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<'studio' | 'details'>('studio');

  const [draftItems, setDraftItems] = useState<DraftMediaItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const [title, setTitle] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [externalLink, setExternalLink] = useState<string>('');
  const [externalLinkTitle, setExternalLinkTitle] = useState<string>('');
  const [isPromotional, setIsPromotional] = useState<boolean>(false);
  const [isAiGenerated, setIsAiGenerated] = useState<boolean>(false);
  const [taggedPeople, setTaggedPeople] = useState<string>('');
  const [altText, setAltText] = useState<string>('');
  const [overlayText, setOverlayText] = useState<string>('');
  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>('4:5');
  const [videoFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [preserveOriginalQuality, setPreserveOriginalQuality] = useState<boolean>(false);

  const [enhance, setEnhance] = useState<boolean>(false);
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [videoRotation, setVideoRotation] = useState<number>(0);
  const [videoFlipX, setVideoFlipX] = useState<boolean>(false);
  const [textOverlays, setTextOverlays] = useState<MediaTextOverlay[]>([]);
  const [stickerOverlays, setStickerOverlays] = useState<MediaStickerOverlay[]>([]);
  const [drawStrokes, setDrawStrokes] = useState<MediaDrawStroke[]>([]);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [reusedAudioUrl, setReusedAudioUrl] = useState<string>('');
  const [audioTitle, setAudioTitle] = useState<string>('');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string>('');
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(true);
  const [originalAudioVolume, setOriginalAudioVolume] = useState<number>(1);
  const [addedAudioVolume, setAddedAudioVolume] = useState<number>(1);

  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [hideLikesCount, setHideLikesCount] = useState<boolean>(false);
  const [allowSharing, setAllowSharing] = useState<boolean>(true);
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('social_city_post_draft_meta'));
    } catch {
      return false;
    }
  });

  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [editingImageIdx, setEditingImageIdx] = useState<number | null>(null);

  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialFilter) {
      setSelectedFilter(initialFilter);
    }
    if (initialAudioFile) {
      if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);
      setAudioFile(initialAudioFile);
      setReusedAudioUrl('');
      setAudioTitle(
        initialAudioTitle || initialAudioFile.name.replace(/\.[^/.]+$/, '') || 'Custom Sound'
      );
      setAudioPreviewUrl(URL.createObjectURL(initialAudioFile));
    } else if (initialAudioUrl) {
      if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);
      setAudioFile(null);
      setReusedAudioUrl(initialAudioUrl);
      setAudioTitle(initialAudioTitle || 'Original Audio');
      setAudioPreviewUrl(initialAudioUrl);
    }
    if (initialFiles && initialFiles.length > 0) {
      addFilesToDraft(initialFiles);
    }
    if (initialFiles || initialAudioFile || initialAudioUrl || initialFilter) {
      onConsumeInitialFiles?.();
    }
  }, [isOpen, initialFiles, initialFilter, initialAudioFile, initialAudioUrl]);

  useBackHandler(isOpen && !cameraOpen && editingImageIdx === null, () => {
    if (step === 'details') {
      setStep('studio');
      return;
    }
    draftItems.forEach((d) => {
      if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      if (d.coverPreviewUrl) URL.revokeObjectURL(d.coverPreviewUrl);
    });
    setDraftItems([]);
    setActiveIndex(0);
    setStep('studio');
    setErrorMsg(null);
    onClose();
  });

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
            filter: selectedFilter,
            aspectRatio,
            width: meta.width,
            height: meta.height,
            duration: safeDur,
            trimStart: 0,
            trimEnd: Math.max(1, Math.round(safeDur)),
            trimModified: false,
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
          trimModified: false,
        };
      })
    );

    if (added.length > 0) {
      setDraftItems((prev) => {
        const next = [...prev, ...added].slice(0, 10);
        setActiveIndex(prev.length);
        return next;
      });
      setStep('studio');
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
      if (next.length === 0) setStep('studio');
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
    resetUpload();
  };

  const cleanupFormAndClose = () => {
    draftItems.forEach((d) => {
      if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      if (d.coverPreviewUrl) URL.revokeObjectURL(d.coverPreviewUrl);
    });
    if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);
    setDraftItems([]);
    setActiveIndex(0);
    setStep('studio');
    setTitle('');
    setCaption('');
    setLocation('');
    setExternalLink('');
    setExternalLinkTitle('');
    setIsPromotional(false);
    setIsAiGenerated(false);
    setTaggedPeople('');
    setAltText('');
    setOverlayText('');
    setEnhance(false);
    setVideoSpeed(1);
    setVideoRotation(0);
    setVideoFlipX(false);
    setTextOverlays([]);
    setStickerOverlays([]);
    setDrawStrokes([]);
    setAudioFile(null);
    setReusedAudioUrl('');
    setAudioTitle('');
    setAudioPreviewUrl('');
    setMuteOriginalAudio(true);
    setOriginalAudioVolume(1);
    setAddedAudioVolume(1);
    setVideoFit('contain');
    setSelectedFilter('Normal');
    setPreserveOriginalQuality(false);
    setErrorMsg(null);
    onClose();
  };

  const handleSavePostDraft = () => {
    try {
      safeLocalStorageSet(
        'social_city_post_draft_meta',
        JSON.stringify({
          title,
          caption,
          location,
          externalLink,
          externalLinkTitle,
          isPromotional,
          isAiGenerated,
          audience,
          taggedPeople,
          allowComments,
          hideLikesCount,
          allowSharing,
          altText,
          savedAt: Date.now(),
        })
      );
      setHasSavedDraft(true);
    } catch {}
  };

  const handleLoadPostDraft = () => {
    try {
      const raw = localStorage.getItem('social_city_post_draft_meta');
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.title === 'string') setTitle(d.title);
      if (typeof d.caption === 'string') setCaption(d.caption);
      if (typeof d.location === 'string') setLocation(d.location);
      if (typeof d.externalLink === 'string') setExternalLink(d.externalLink);
      if (typeof d.externalLinkTitle === 'string') setExternalLinkTitle(d.externalLinkTitle);
      if (typeof d.isPromotional === 'boolean') setIsPromotional(d.isPromotional);
      if (typeof d.isAiGenerated === 'boolean') setIsAiGenerated(d.isAiGenerated);
      if (d.audience) setAudience(d.audience);
      if (typeof d.taggedPeople === 'string') setTaggedPeople(d.taggedPeople);
      if (typeof d.allowComments === 'boolean') setAllowComments(d.allowComments);
      if (typeof d.hideLikesCount === 'boolean') setHideLikesCount(d.hideLikesCount);
      if (typeof d.allowSharing === 'boolean') setAllowSharing(d.allowSharing);
      if (typeof d.altText === 'string') setAltText(d.altText);
    } catch {}
  };

  const handlePublishToStory = () => {
    const item = draftItems[activeIndex] || draftItems[0];
    if (!item || !currentUser || isPublishing) return;

    const storyAuthor = { ...currentUser };
    const snapItem = { ...item };
    const snapFilter = selectedFilter;
    const snapEnhance = enhance;
    const snapSpeed = videoSpeed;
    const snapRotation = videoRotation;
    const snapFlipX = videoFlipX;
    const snapTexts = [...textOverlays];
    const snapStickers = [...stickerOverlays];
    const snapStrokes = [...drawStrokes];
    const snapAudioFile = audioFile;
    const snapReusedAudio = !audioFile && reusedAudioUrl ? reusedAudioUrl : undefined;
    const snapAudioTitle = audioTitle.trim() || 'Original Sound';
    const snapMuteOrig = muteOriginalAudio;
    const snapVideoFit = videoFit;
    const snapAudience: 'public' | 'close_friends' =
      audience === 'close_friends' ? 'close_friends' : 'public';
    const firstText = snapTexts[0]?.text || overlayText.trim() || undefined;

    cleanupFormAndClose();

    runManagedUploadTask({
      fileName: snapItem.file.name || 'story_media',
      mediaType: snapItem.type,
      category: 'stories',
      task: async ({ signal, onProgress }) => {
        const uploadedRefs: {
          telegramMessageId: number;
          uniqueMediaId: string;
          telegramChatId?: string;
        }[] = [];

        try {
          let fileToUpload = snapItem.file;
          let bakedPhoto = false;
          if (snapItem.type === 'image') {
            fileToUpload = await bakePhotoEditsToFile(snapItem.file, {
              filterName: snapFilter,
              enhance: snapEnhance,
              aspectRatio: snapItem.aspectRatio,
              textOverlays: snapTexts,
              stickerOverlays: snapStickers,
              drawStrokes: snapStrokes,
            });
            bakedPhoto = fileToUpload !== snapItem.file;
          }

          const safeDur =
            snapItem.type === 'video'
              ? Math.max(
                  3,
                  Math.min(
                    60,
                    Math.round(
                      (snapItem.trimModified && snapItem.trimEnd > snapItem.trimStart
                        ? snapItem.trimEnd - snapItem.trimStart
                        : snapItem.duration || 15)
                    )
                  )
                )
              : 5;

          const coverPromise =
            snapItem.type === 'video' && snapItem.coverFile
              ? uploadMediaToTelegram(snapItem.coverFile, {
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

          const audioPromise = snapAudioFile
            ? uploadMediaToTelegram(snapAudioFile, {
                category: 'audio_tracks',
                username: storyAuthor.username,
                caption: snapAudioTitle,
                mediaType: 'audio',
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

          const [uploadedMain, uploadedCover, uploadedAudio] = await Promise.all([
            uploadMediaToTelegram(fileToUpload, {
              category: 'stories',
              username: storyAuthor.username,
              caption: firstText || 'Social City 24h Story',
              mediaType: snapItem.type,
              width: snapItem.width,
              height: snapItem.height,
              duration: snapItem.type === 'video' ? safeDur : undefined,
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
            audioPromise,
          ]);

          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

          let coverUrl = uploadedCover ? uploadedCover.url : uploadedMain.url;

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
            imageUrl: snapItem.type === 'video' ? coverUrl : uploadedMain.url,
            mediaType: snapItem.type,
            videoUrl: snapItem.type === 'video' ? uploadedMain.url : undefined,
            coverImageUrl: snapItem.type === 'video' ? coverUrl : undefined,
            ...(uploadedAudio
              ? {
                  audioUrl: uploadedAudio.url,
                  audioTitle: snapAudioTitle,
                  audioMediaMeta: uploadedAudio,
                }
              : snapReusedAudio
              ? {
                  audioUrl: snapReusedAudio,
                  audioTitle: snapAudioTitle,
                }
              : {}),
            textOverlay: bakedPhoto ? undefined : firstText,
            textOverlays: !bakedPhoto && snapTexts.length > 0 ? snapTexts : undefined,
            stickerOverlays: !bakedPhoto && snapStickers.length > 0 ? snapStickers : undefined,
            drawStrokes: !bakedPhoto && snapStrokes.length > 0 ? snapStrokes : undefined,
            videoFit: snapItem.type === 'video' ? snapVideoFit : undefined,
            filter: !bakedPhoto && snapFilter !== 'Normal' ? snapFilter : undefined,
            enhance: !bakedPhoto && snapEnhance ? true : undefined,
            videoSpeed: snapItem.type === 'video' && snapSpeed !== 1 ? snapSpeed : undefined,
            videoRotation: snapRotation ? snapRotation : undefined,
            videoFlipX: snapFlipX ? true : undefined,
            audience: snapAudience,
            trimStart:
              snapItem.type === 'video' && snapItem.trimModified && snapItem.trimStart > 0.25
                ? snapItem.trimStart
                : undefined,
            trimEnd:
              snapItem.type === 'video' && snapItem.trimModified && snapItem.trimEnd > snapItem.trimStart
                ? snapItem.trimEnd
                : undefined,
            muteOriginalAudio:
              snapItem.type === 'video' && snapMuteOrig ? true : undefined,
            telegramFileId: uploadedMain.telegramFileId,
            telegramMessageId: uploadedMain.telegramMessageId,
            telegramChatId: uploadedMain.telegramChatId,
            uniqueMediaId: uploadedMain.uniqueMediaId,
            duration: safeDur,
            caption: firstText,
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

          onStoryCreated?.(newStory);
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

  const handlePublish = () => {
    if (draftItems.length === 0 || !currentUser || isPublishing) return;

    const draftSnapshot = draftItems.map((d) => ({
      file: d.file,
      type: d.type,
      duration: d.duration,
      width: d.width,
      height: d.height,
      coverFile: d.coverFile,
      filter: d.filter,
      aspectRatio: d.aspectRatio,
      trimStart: d.trimStart,
      trimEnd: d.trimEnd,
      trimModified: d.trimModified,
    }));

    const postAuthor = { ...currentUser };
    const cleanTitleVal = title.trim() || undefined;
    const cleanCaptionVal = caption.trim();
    const cleanLocationVal = location.trim() || undefined;
    const cleanExternalLinkVal = externalLink.trim() || undefined;
    const cleanExternalLinkTitleVal = externalLinkTitle.trim() || undefined;
    const cleanDisclosure =
      isPromotional || isAiGenerated
        ? { isPromotional, isAiGenerated }
        : undefined;
    const cleanAltTextVal = altText.trim() || undefined;
    const snapTexts = [...textOverlays];
    const snapStickers = [...stickerOverlays];
    const snapStrokes = [...drawStrokes];
    const cleanOverlayTextVal = snapTexts[0]?.text || overlayText.trim() || undefined;
    const parsedTags = taggedPeople
      ? taggedPeople.split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean)
      : [];
    const postSelectedFilter = selectedFilter;
    const postEnhance = enhance;
    const postSpeed = videoSpeed;
    const postRotation = videoRotation;
    const postFlipX = videoFlipX;
    const postAspectRatio = aspectRatio;
    const postVideoFit = videoFit;
    const postPreserveOriginal = preserveOriginalQuality;
    const postAudience = audience;
    const postAllowComments = allowComments;
    const postHideLikes = hideLikesCount;
    const postAllowSharing = allowSharing;
    const postAudioFile = audioFile;
    const postReusedAudio = !audioFile && reusedAudioUrl ? reusedAudioUrl : undefined;
    const postAudioTitle = audioTitle.trim() || 'Custom Sound';
    const postMuteOrig = muteOriginalAudio;
    const postOrigVol = originalAudioVolume;
    const postAddedVol = addedAudioVolume;
    const editTargetIdx = activeIndex;

    const firstDraft = draftSnapshot[0];
    const hasVideo = draftSnapshot.some((d) => d.type === 'video');

    cleanupFormAndClose();

    runManagedUploadTask({
      fileName: firstDraft.file.name || 'post_media',
      mediaType: hasVideo ? 'video' : 'image',
      category: 'posts',
      task: async ({ signal, onProgress }) => {
        const uploadedTelegramRefs: {
          telegramMessageId: number;
          uniqueMediaId: string;
          telegramChatId?: string;
        }[] = [];

        try {
          const total = draftSnapshot.length;
          const itemPercents = new Array<number>(total).fill(0);
          let latestStage = '';
          const updateOverallProgress = (stage?: string) => {
            if (stage) latestStage = stage;
            const avg = itemPercents.reduce((sum, v) => sum + v, 0) / Math.max(1, total);
            const overall = Math.min(98, Math.max(4, Math.round(avg)));
            onProgress(overall, latestStage || (overall >= 87 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে'));
          };

          const uploadedMediaItems: TelegramMediaItem[] = new Array(total);
          let nextIdx = 0;

          const uploadDraftAt = async (i: number) => {
            const item = draftSnapshot[i];
            const safeDuration =
              typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
                ? item.duration
                : undefined;

            let fileToUpload = item.file;
            let bakedThisPhoto = false;
            if (item.type === 'image' && (i === editTargetIdx || total === 1)) {
              fileToUpload = await bakePhotoEditsToFile(item.file, {
                filterName: postSelectedFilter,
                enhance: postEnhance,
                aspectRatio: item.aspectRatio || postAspectRatio,
                textOverlays: snapTexts,
                stickerOverlays: snapStickers,
                drawStrokes: snapStrokes,
              });
              bakedThisPhoto = fileToUpload !== item.file;
            }

            const coverPromise =
              item.type === 'video' && item.coverFile
                ? uploadMediaToTelegram(item.coverFile, {
                    category: 'posts',
                    username: postAuthor.username,
                    caption: 'Video cover thumbnail',
                    mediaType: 'image',
                    signal,
                  })
                    .then((res) => {
                      if (res) {
                        uploadedTelegramRefs.push({
                          telegramMessageId: res.telegramMessageId,
                          uniqueMediaId: res.uniqueMediaId,
                          telegramChatId: res.telegramChatId,
                        });
                      }
                      return res;
                    })
                    .catch(() => null)
                : Promise.resolve(null);

            const [uploaded, coverUp] = await Promise.all([
              uploadMediaToTelegram(fileToUpload, {
                category: 'posts',
                username: postAuthor.username,
                caption: cleanTitleVal || cleanCaptionVal,
                mediaType: item.type,
                width: item.width,
                height: item.height,
                duration: safeDuration,
                preserveOriginalQuality: postPreserveOriginal,
                signal,
                onProgress: (pct, stage) => {
                  itemPercents[i] = pct;
                  updateOverallProgress(stage);
                },
              }).then((res) => {
                uploadedTelegramRefs.push({
                  telegramMessageId: res.telegramMessageId,
                  uniqueMediaId: res.uniqueMediaId,
                  telegramChatId: res.telegramChatId,
                });
                return res;
              }),
              coverPromise,
            ]);

            let coverImageUrl: string | undefined;
            let coverTelegramFileId: string | undefined;
            let coverTelegramMessageId: number | undefined;

            if (coverUp) {
              coverImageUrl = coverUp.url;
              coverTelegramFileId = coverUp.telegramFileId;
              coverTelegramMessageId = coverUp.telegramMessageId;
            }

            const rawStart = Number.isFinite(item.trimStart) ? Number(item.trimStart) : 0;
            const rawEnd = Number.isFinite(item.trimEnd) ? Number(item.trimEnd) : 0;
            const approxDur = safeDuration || 0;
            const hasCustomTrim =
              item.type === 'video' &&
              (rawStart > 0.25 ||
                (Boolean(item.trimModified) &&
                  rawEnd > rawStart &&
                  approxDur > 0 &&
                  rawEnd < approxDur - 0.6));

            uploadedMediaItems[i] = {
              ...uploaded,
              coverImageUrl,
              coverTelegramFileId,
              coverTelegramMessageId,
              filter: bakedThisPhoto ? 'Normal' : item.filter || postSelectedFilter,
              enhance: !bakedThisPhoto && postEnhance ? true : undefined,
              aspectRatio: item.aspectRatio || postAspectRatio,
              videoFit: item.type === 'video' ? postVideoFit : undefined,
              videoSpeed: item.type === 'video' && postSpeed !== 1 ? postSpeed : undefined,
              videoRotation: !bakedThisPhoto && postRotation ? postRotation : undefined,
              videoFlipX: !bakedThisPhoto && postFlipX ? true : undefined,
              textOverlays:
                item.type === 'video' && !bakedThisPhoto && snapTexts.length > 0
                  ? snapTexts
                  : undefined,
              stickerOverlays:
                item.type === 'video' && !bakedThisPhoto && snapStickers.length > 0
                  ? snapStickers
                  : undefined,
              drawStrokes:
                item.type === 'video' && !bakedThisPhoto && snapStrokes.length > 0
                  ? snapStrokes
                  : undefined,
              trimStart: hasCustomTrim ? rawStart : undefined,
              trimEnd: hasCustomTrim && rawEnd > rawStart ? rawEnd : undefined,
            };
          };

          const postAudioPromise = postAudioFile
            ? uploadMediaToTelegram(postAudioFile, {
                category: 'audio_tracks',
                username: postAuthor.username,
                caption: postAudioTitle || cleanCaptionVal || 'Post Audio Track',
                mediaType: 'audio',
                signal,
              })
                .then((res) => {
                  if (res) {
                    uploadedTelegramRefs.push({
                      telegramMessageId: res.telegramMessageId,
                      uniqueMediaId: res.uniqueMediaId,
                      telegramChatId: res.telegramChatId,
                    });
                  }
                  return res;
                })
                .catch(() => null)
            : Promise.resolve(null);

          const concurrency = hasVideo ? 1 : Math.min(2, total);
          await Promise.all([
            ...Array.from({ length: concurrency }, async () => {
              while (nextIdx < total) {
                if (signal.aborted) break;
                const current = nextIdx++;
                await uploadDraftAt(current);
              }
            }),
            postAudioPromise,
          ]);

          const uploadedAudioMeta = await postAudioPromise;

          if (signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          onProgress(99, 'প্রসেসিং...');

          const first = uploadedMediaItems[0];
          const firstIsBakedPhoto =
            first.type === 'image' &&
            first.filter === 'Normal' &&
            (snapTexts.length > 0 ||
              snapStickers.length > 0 ||
              snapStrokes.length > 0 ||
              postSelectedFilter !== 'Normal' ||
              postEnhance);
          const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const hashtags = extractHashtags(`${cleanTitleVal || ''} ${cleanCaptionVal}`);
          const isCarousel = uploadedMediaItems.length > 1;
          const postMediaType: 'image' | 'video' | 'carousel' = isCarousel
            ? 'carousel'
            : first.type === 'video'
            ? 'video'
            : 'image';

          let closeFriendIds: string[] = [];
          if (postAudience === 'close_friends') {
            try {
              closeFriendIds = JSON.parse(localStorage.getItem('aissymon_close_friends') || '[]');
            } catch {}
          }

          const newPost: Post = {
            id: postId,
            authorId: postAuthor.uid,
            authorUsername: postAuthor.username,
            authorDisplayName: postAuthor.displayName,
            authorPhotoURL: postAuthor.photoURL,
            authorIsVerified: postAuthor.isVerified,
            authorHasGoldCrown: postAuthor.hasGoldCrown,
            imageUrl: first.type === 'video' ? first.coverImageUrl || first.url : first.url,
            mediaType: postMediaType,
            videoUrl: first.type === 'video' ? first.url : undefined,
            coverImageUrl: first.coverImageUrl,
            ...(uploadedAudioMeta
              ? {
                  audioUrl: uploadedAudioMeta.url,
                  audioTitle: postAudioTitle,
                  audioMediaMeta: uploadedAudioMeta,
                  muteOriginalAudio: postMuteOrig,
                }
              : postReusedAudio
              ? {
                  audioUrl: postReusedAudio,
                  audioTitle: postAudioTitle,
                  muteOriginalAudio: postMuteOrig,
                }
              : {}),
            originalAudioVolume: postOrigVol !== 1 ? postOrigVol : undefined,
            addedAudioVolume: postAddedVol !== 1 ? postAddedVol : undefined,
            mediaItems: uploadedMediaItems,
            telegramFileId: first.telegramFileId,
            telegramMessageId: first.telegramMessageId,
            telegramChatId: first.telegramChatId,
            uniqueMediaId: first.uniqueMediaId,
            isReel: !isCarousel && first.type === 'video',
            duration: first.duration,
            trimStart: first.trimStart,
            trimEnd: first.trimEnd,
            videoFit: first.type === 'video' ? postVideoFit : undefined,
            videoSpeed: first.type === 'video' && postSpeed !== 1 ? postSpeed : undefined,
            videoRotation: !firstIsBakedPhoto && postRotation ? postRotation : undefined,
            videoFlipX: !firstIsBakedPhoto && postFlipX ? true : undefined,
            preserveOriginalQuality: postPreserveOriginal,
            title: cleanTitleVal,
            caption: cleanCaptionVal,
            filter: firstIsBakedPhoto ? 'Normal' : postSelectedFilter,
            enhance: !firstIsBakedPhoto && postEnhance ? true : undefined,
            overlayText: firstIsBakedPhoto ? undefined : cleanOverlayTextVal,
            textOverlays: !firstIsBakedPhoto && snapTexts.length > 0 ? snapTexts : undefined,
            stickerOverlays: !firstIsBakedPhoto && snapStickers.length > 0 ? snapStickers : undefined,
            drawStrokes: !firstIsBakedPhoto && snapStrokes.length > 0 ? snapStrokes : undefined,
            aspectRatio: postAspectRatio,
            location: cleanLocationVal,
            externalLink: cleanExternalLinkVal,
            externalLinkTitle: cleanExternalLinkTitleVal,
            contentDisclosure: cleanDisclosure,
            taggedUsers: parsedTags.length > 0 ? parsedTags : undefined,
            hashtags: hashtags.length > 0 ? hashtags : ['SocialCity'],
            likesCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            audience: postAudience,
            hideComments: !postAllowComments,
            hideLikesCount: postHideLikes,
            allowSharing: postAllowSharing,
            altText: cleanAltTextVal,
            createdAt: new Date(),
          };

          const cleanPostData = sanitizeFirestoreData({
            ...newPost,
            ...(postAudience === 'close_friends' ? { allowedCloseFriendIds: closeFriendIds } : {}),
            location: cleanLocationVal || null,
            altText: cleanAltTextVal || null,
            taggedUsers: parsedTags,
            createdAt: serverTimestamp(),
          });

          try {
            const writePromise = setDoc(doc(db, 'posts', postId), cleanPostData);
            void writePromise.catch(async () => {
              for (const ref of uploadedTelegramRefs) {
                await deleteTelegramMedia(ref).catch(() => {});
              }
            });
            await Promise.race([
              writePromise,
              new Promise((resolve) => window.setTimeout(resolve, 2500)),
            ]);
            void setDoc(
              doc(db, 'users', postAuthor.uid),
              {
                postsCount: increment(1),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
          } catch (dbErr) {
            for (const ref of uploadedTelegramRefs) {
              await deleteTelegramMedia(ref).catch(() => {});
            }
            throw dbErr;
          }

          try {
            const cached = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
            safeLocalStorageSet(
              'aissymon_custom_posts',
              JSON.stringify(
                compactPostsForCache([newPost, ...cached.filter((p: any) => p.id !== newPost.id)], 20)
              )
            );
          } catch {}

          onPostCreated(newPost);
        } catch (err) {
          if (signal.aborted) {
            for (const ref of uploadedTelegramRefs) {
              deleteTelegramMedia(ref).catch(() => {});
            }
          }
          throw err;
        }
      },
    });
  };

  const currentFilterClass = FILTER_CLASSES[selectedFilter] || 'filter-none';
  const primaryThumb =
    draftItems[0]?.type === 'video'
      ? draftItems[0]?.coverPreviewUrl || draftItems[0]?.previewUrl
      : draftItems[0]?.previewUrl;

  const isDarkStudio = draftItems.length > 0 && step === 'studio';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center md:p-4 select-none">
        <motion.div
          id="create-post-modal"
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 26 }}
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className={`w-full h-[100dvh] md:h-[92dvh] md:max-w-[500px] md:rounded-3xl md:border flex flex-col overflow-hidden shadow-2xl ${
            isDarkStudio
              ? 'bg-black text-white md:border-neutral-800'
              : 'bg-white dark:bg-black text-neutral-950 dark:text-white md:border-neutral-200 dark:md:border-neutral-800'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            onChange={handleFileInput}
          />
          <input
            ref={photoOnlyInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={handleFileInput}
          />
          <input
            ref={videoOnlyInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleFileInput}
          />

          {/* STEP 0: Empty Media Picker */}
          {draftItems.length === 0 ? (
            <>
              <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={isPublishing ? handleCancelUpload : cleanupFormAndClose}
                    className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={22} />
                  </button>
                  <div>
                    <h1 className="text-sm font-extrabold">নতুন পোস্ট</h1>
                    <p className="text-[10px] text-neutral-500">গ্যালারি বা ক্যামেরা থেকে বেছে নিন</p>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-5 flex flex-col justify-center space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-6 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white rounded-2xl flex flex-col items-center justify-center text-center bg-neutral-50 dark:bg-neutral-900/50 transition-all cursor-pointer"
                  >
                    <div className="p-3 rounded-full bg-neutral-200 dark:bg-neutral-800 mb-2">
                      <ImageIcon size={22} />
                    </div>
                    <span className="text-xs font-extrabold">গ্যালারি / ফাইল</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">একাধিক ছবি ও ভিডিও</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="p-6 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white rounded-2xl flex flex-col items-center justify-center text-center bg-neutral-50 dark:bg-neutral-900/50 transition-all cursor-pointer"
                  >
                    <div className="p-3 rounded-full bg-neutral-200 dark:bg-neutral-800 mb-2">
                      <Camera size={22} />
                    </div>
                    <span className="text-xs font-extrabold">ক্যামেরা দিয়ে তুলুন</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">ছবি বা ভিডিও রেকর্ড</span>
                  </button>
                </div>
              </div>
            </>
          ) : step === 'studio' ? (
            <MediaEditPreviewStudio
              currentUser={currentUser}
              slides={draftItems}
              activeIndex={activeIndex}
              onSelectSlide={setActiveIndex}
              onAddMoreMedia={() => fileInputRef.current?.click()}
              onRemoveSlide={handleRemoveItem}
              canAddMoreSlides={draftItems.length < 10}
              selectedFilter={selectedFilter}
              onChangeFilter={setSelectedFilter}
              enhance={enhance}
              onToggleEnhance={() => setEnhance((v) => !v)}
              aspectRatio={aspectRatio}
              onChangeAspectRatio={setAspectRatio}
              videoFit={videoFit}
              onChangeVideoFit={setVideoFit}
              videoSpeed={videoSpeed}
              onChangeVideoSpeed={setVideoSpeed}
              videoRotation={videoRotation}
              onRotateVideo={() => setVideoRotation((r) => (r + 90) % 360)}
              videoFlipX={videoFlipX}
              onToggleVideoFlipX={() => setVideoFlipX((v) => !v)}
              onOpenImageCrop={() => setEditingImageIdx(activeIndex)}
              onChangeVideoTrim={(start, end) =>
                setDraftItems((prev) =>
                  prev.map((d, i) =>
                    i === activeIndex
                      ? { ...d, trimStart: start, trimEnd: end, trimModified: true }
                      : d
                  )
                )
              }
              onVideoTrimModified={() =>
                setDraftItems((prev) =>
                  prev.map((d, i) => (i === activeIndex ? { ...d, trimModified: true } : d))
                )
              }
              onChangeVideoCover={(coverFile, coverPreviewUrl) =>
                setDraftItems((prev) =>
                  prev.map((d, i) => {
                    if (i !== activeIndex) return d;
                    if (d.coverPreviewUrl) URL.revokeObjectURL(d.coverPreviewUrl);
                    return { ...d, coverFile, coverPreviewUrl };
                  })
                )
              }
              textOverlays={textOverlays}
              onChangeTextOverlays={setTextOverlays}
              stickerOverlays={stickerOverlays}
              onChangeStickerOverlays={setStickerOverlays}
              drawStrokes={drawStrokes}
              onChangeDrawStrokes={setDrawStrokes}
              audioFile={audioFile}
              audioTitle={audioTitle}
              audioPreviewUrl={audioPreviewUrl}
              muteOriginalAudio={muteOriginalAudio}
              originalAudioVolume={originalAudioVolume}
              onChangeOriginalAudioVolume={setOriginalAudioVolume}
              addedAudioVolume={addedAudioVolume}
              onChangeAddedAudioVolume={setAddedAudioVolume}
              onSetAudio={(f, titleVal, preview) => {
                if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:') && audioPreviewUrl !== preview) {
                  URL.revokeObjectURL(audioPreviewUrl);
                }
                setAudioFile(f);
                setReusedAudioUrl(!f && preview ? preview : '');
                setAudioTitle(titleVal);
                setAudioPreviewUrl(preview);
              }}
              onChangeAudioTitle={setAudioTitle}
              onToggleMuteOriginalAudio={() => setMuteOriginalAudio((m) => !m)}
              audience={audience}
              onChangeAudience={setAudience}
              allowComments={allowComments}
              onChangeAllowComments={setAllowComments}
              hideLikesCount={hideLikesCount}
              onChangeHideLikesCount={setHideLikesCount}
              allowSharing={allowSharing}
              onChangeAllowSharing={setAllowSharing}
              preserveOriginalQuality={preserveOriginalQuality}
              onChangePreserveOriginalQuality={setPreserveOriginalQuality}
              onSwitchMediaMode={(target) => {
                if (target === 'photo') {
                  const photoIdx = draftItems.findIndex((d) => d.type === 'image');
                  if (photoIdx >= 0) {
                    setActiveIndex(photoIdx);
                  } else {
                    photoOnlyInputRef.current?.click();
                  }
                } else {
                  const vidIdx = draftItems.findIndex((d) => d.type === 'video');
                  if (vidIdx >= 0) {
                    setActiveIndex(vidIdx);
                  } else {
                    videoOnlyInputRef.current?.click();
                  }
                }
              }}
              onBack={cleanupFormAndClose}
              onPostToStory={handlePublishToStory}
              onNext={() => setStep('details')}
              isPublishing={isPublishing}
            />
          ) : (
            /* STEP 2: TikTok-Style Post / Video Upload Details Screen matching reference */
            <TikTokPublishDetailsView
              mode={draftItems.some((d) => d.type === 'video') ? 'video' : 'post'}
              coverSrc={primaryThumb}
              videoPreviewSrc={
                draftItems[0]?.type === 'video' ? draftItems[0]?.previewUrl : undefined
              }
              filterClass={currentFilterClass}
              videoFit={videoFit}
              textOverlays={textOverlays}
              stickerOverlays={stickerOverlays}
              drawStrokes={drawStrokes}
              extraMediaThumbs={draftItems.slice(1).map((d) => ({
                id: d.id,
                src: d.coverPreviewUrl || d.previewUrl,
                isVideo: d.type === 'video',
              }))}
              onSelectExtraThumb={(idx) => {
                setActiveIndex(idx);
                setStep('studio');
              }}
              onBack={() => setStep('studio')}
              onEditCover={() => setStep('studio')}
              onAddMedia={() => fileInputRef.current?.click()}
              canAddMoreMedia={draftItems.length < 10}
              title={title}
              onChangeTitle={setTitle}
              caption={caption}
              onChangeCaption={setCaption}
              location={location}
              onChangeLocation={setLocation}
              externalLink={externalLink}
              onChangeExternalLink={setExternalLink}
              externalLinkTitle={externalLinkTitle}
              onChangeExternalLinkTitle={setExternalLinkTitle}
              isPromotional={isPromotional}
              onChangeIsPromotional={setIsPromotional}
              isAiGenerated={isAiGenerated}
              onChangeIsAiGenerated={setIsAiGenerated}
              audience={audience}
              onChangeAudience={setAudience}
              taggedPeople={taggedPeople}
              onChangeTaggedPeople={setTaggedPeople}
              allowComments={allowComments}
              onChangeAllowComments={setAllowComments}
              hideLikesCount={hideLikesCount}
              onChangeHideLikesCount={setHideLikesCount}
              allowSharing={allowSharing}
              onChangeAllowSharing={setAllowSharing}
              preserveOriginalQuality={preserveOriginalQuality}
              onChangePreserveOriginalQuality={setPreserveOriginalQuality}
              audioLabel={audioFile || reusedAudioUrl ? audioTitle || 'Custom Sound' : undefined}
              onOpenSoundStudio={() => setStep('studio')}
              altText={altText}
              onChangeAltText={setAltText}
              onSaveDraft={handleSavePostDraft}
              hasSavedDraft={hasSavedDraft}
              onLoadDraft={handleLoadPostDraft}
              onPost={handlePublish}
              isPublishing={isPublishing}
              uploadPercent={uploadPercent}
              errorMsg={errorMsg}
            />
          )}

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
      </div>
    </AnimatePresence>
  );
};
