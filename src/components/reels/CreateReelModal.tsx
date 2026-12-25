import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import {
  MediaDrawStroke,
  MediaStickerOverlay,
  MediaTextOverlay,
  Post,
  Story,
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
import { CropAspectRatio } from '../media/ImageEditorModal';
import { safeLocalStorageSet, compactPostsForCache, compactStoriesForCache } from '../../utils/safeStorage';
import { FILTER_CLASSES } from '../../utils/filterPresets';
import { useBackHandler } from '../../utils/backStack';
import { TikTokPublishDetailsView } from '../create/TikTokPublishDetailsView';
import { MediaEditPreviewStudio } from '../create/MediaEditPreviewStudio';

interface CreateReelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReelCreated: (newReel: Post) => void;
  onStoryCreated?: (newStory: Story) => void;
  onSwitchToPostPhoto?: (files: File[]) => void;
  initialVideoFile?: File | null;
  initialAudioFile?: File | null;
  initialAudioUrl?: string;
  initialAudioTitle?: string;
  initialFilter?: string;
  initialRemixFrom?: { postId: string; authorUsername: string } | null;
  onConsumeInitialMedia?: () => void;
}

export const CreateReelModal: React.FC<CreateReelModalProps> = ({
  isOpen,
  onClose,
  onReelCreated,
  onStoryCreated,
  onSwitchToPostPhoto,
  initialVideoFile,
  initialAudioFile,
  initialAudioUrl,
  initialAudioTitle,
  initialFilter,
  initialRemixFrom,
  onConsumeInitialMedia,
}) => {
  const { currentUser } = useAuth();
  const { runManagedUploadTask, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoPickInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<'studio' | 'details'>('studio');

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [duration, setDuration] = useState<number>(15);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 720,
    height: 1280,
  });
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(15);
  const [trimModified, setTrimModified] = useState<boolean>(false);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>('');

  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [enhance, setEnhance] = useState<boolean>(false);
  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>('9:16');
  const [videoFit, setVideoFit] = useState<'contain' | 'cover'>('contain');
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [videoRotation, setVideoRotation] = useState<number>(0);
  const [videoFlipX, setVideoFlipX] = useState<boolean>(false);
  const [overlayText, setOverlayText] = useState<string>('');
  const [textOverlays, setTextOverlays] = useState<MediaTextOverlay[]>([]);
  const [stickerOverlays, setStickerOverlays] = useState<MediaStickerOverlay[]>([]);
  const [drawStrokes, setDrawStrokes] = useState<MediaDrawStroke[]>([]);
  const [preserveOriginalQuality, setPreserveOriginalQuality] = useState<boolean>(false);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioTitle, setAudioTitle] = useState<string>('');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string>('');
  const [reusedAudioUrl, setReusedAudioUrl] = useState<string>('');
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(true);
  const [originalAudioVolume, setOriginalAudioVolume] = useState<number>(1);
  const [addedAudioVolume, setAddedAudioVolume] = useState<number>(1);
  const [remixedFrom, setRemixedFrom] = useState<{ postId: string; authorUsername: string } | null>(null);

  const [title, setTitle] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [externalLink, setExternalLink] = useState<string>('');
  const [externalLinkTitle, setExternalLinkTitle] = useState<string>('');
  const [isPromotional, setIsPromotional] = useState<boolean>(false);
  const [isAiGenerated, setIsAiGenerated] = useState<boolean>(false);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [hideLikesCount, setHideLikesCount] = useState<boolean>(false);
  const [allowSharing, setAllowSharing] = useState<boolean>(true);
  const [taggedPeople, setTaggedPeople] = useState<string>('');
  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('social_city_reel_draft_meta'));
    } catch {
      return false;
    }
  });
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);

  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialFilter) {
      setSelectedFilter(initialFilter);
    }
    if (initialRemixFrom) {
      setRemixedFrom(initialRemixFrom);
    }
    if (initialVideoFile || initialAudioFile || initialAudioUrl || initialRemixFrom) {
      if (initialVideoFile) {
        loadVideoFile(initialVideoFile);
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
      onConsumeInitialMedia?.();
    }
  }, [isOpen, initialVideoFile, initialAudioFile, initialAudioUrl, initialFilter, initialRemixFrom]);

  useBackHandler(isOpen && !cameraOpen, () => {
    if (step === 'details') {
      setStep('studio');
      return;
    }
    handleCloseClean();
  });

  if (!isOpen) return null;

  const loadVideoFile = async (file: File) => {
    setErrorMsg(null);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);

    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(url);
    setStep('studio');
    setTrimModified(false);

    const meta = await extractVideoMetadata(file);
    const dur =
      Number.isFinite(meta.duration) && meta.duration > 0 && meta.duration < 86400
        ? meta.duration
        : 15;
    setDuration(dur);
    setDimensions({ width: meta.width, height: meta.height });
    setTrimStart(0);
    setTrimEnd(Math.max(1, Math.round(dur)));

    try {
      const thumb = await captureVideoFrameAt(file, Math.min(0.4, Math.max(0.08, dur / 3)));
      setCoverFile(thumb);
      setCoverPreviewUrl(URL.createObjectURL(thumb));
    } catch {
      setCoverFile(null);
      setCoverPreviewUrl('');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await loadVideoFile(file);
      e.target.value = '';
    }
  };

  const handlePhotoSwitchPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length > 0 && onSwitchToPostPhoto) {
      handleCloseClean();
      onSwitchToPostPhoto(picked);
    }
  };

  const handleCameraCapture = async (res: CapturedMediaResult) => {
    if (res.mediaType === 'image' && onSwitchToPostPhoto) {
      handleCloseClean();
      onSwitchToPostPhoto([res.file]);
      return;
    }
    await loadVideoFile(res.file);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPublishing(false);
    setUploadPercent(0);
    resetUpload();
  };

  const handleCloseClean = () => {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    if (audioPreviewUrl && audioPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(audioPreviewUrl);
    setStep('studio');
    setVideoFile(null);
    setVideoPreviewUrl('');
    setCoverFile(null);
    setCoverPreviewUrl('');
    setAudioFile(null);
    setReusedAudioUrl('');
    setAudioTitle('');
    setAudioPreviewUrl('');
    setMuteOriginalAudio(true);
    setOriginalAudioVolume(1);
    setAddedAudioVolume(1);
    setRemixedFrom(null);
    setSelectedFilter('Normal');
    setEnhance(false);
    setAspectRatio('9:16');
    setVideoFit('contain');
    setVideoSpeed(1);
    setVideoRotation(0);
    setVideoFlipX(false);
    setOverlayText('');
    setTextOverlays([]);
    setStickerOverlays([]);
    setDrawStrokes([]);
    setTrimModified(false);
    setPreserveOriginalQuality(false);
    setTitle('');
    setCaption('');
    setLocation('');
    setExternalLink('');
    setExternalLinkTitle('');
    setIsPromotional(false);
    setIsAiGenerated(false);
    setAllowComments(true);
    setHideLikesCount(false);
    setAllowSharing(true);
    setTaggedPeople('');
    setErrorMsg(null);
    onClose();
  };

  const handleSaveReelDraft = () => {
    try {
      safeLocalStorageSet(
        'social_city_reel_draft_meta',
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
          savedAt: Date.now(),
        })
      );
      setHasSavedDraft(true);
    } catch {}
  };

  const handleLoadReelDraft = () => {
    try {
      const raw = localStorage.getItem('social_city_reel_draft_meta');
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
    } catch {}
  };

  const extractHashtags = (text?: string) => {
    if (!text) return [];
    const matches = text.match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g);
    return matches ? matches.map((m) => m.slice(1)) : [];
  };

  const handlePublishToStory = () => {
    if (!videoFile || !currentUser || isPublishing) return;

    const vFile = videoFile;
    const cFile = coverFile;
    const aFile = audioFile;
    const reusedAudio = !aFile && reusedAudioUrl ? reusedAudioUrl : undefined;
    const aTitle = audioTitle.trim() || 'Custom Sound';
    const muteOrig = muteOriginalAudio;
    const vidDur = duration;
    const tStart = trimStart;
    const tEnd = trimEnd;
    const hasEditedTrim = trimModified;
    const storyAuthor = { ...currentUser };
    const snapFilter = selectedFilter !== 'Normal' ? selectedFilter : undefined;
    const snapEnhance = enhance;
    const snapSpeed = videoSpeed;
    const snapRotation = videoRotation;
    const snapFlipX = videoFlipX;
    const snapTexts = [...textOverlays];
    const snapStickers = [...stickerOverlays];
    const snapStrokes = [...drawStrokes];
    const snapVideoFit = videoFit;
    const storyAudience: 'public' | 'close_friends' =
      audience === 'close_friends' ? 'close_friends' : 'public';

    handleCloseClean();

    runManagedUploadTask({
      fileName: vFile.name || 'story_video',
      mediaType: 'video',
      category: 'stories',
      task: async ({ signal, onProgress }) => {
        const uploadedRefs: {
          telegramMessageId: number;
          uniqueMediaId: string;
          telegramChatId?: string;
        }[] = [];

        try {
          const safeDuration = Number.isFinite(vidDur) && vidDur > 0 ? vidDur : 15;
          const coverPromise = cFile
            ? uploadMediaToTelegram(cFile, {
                category: 'stories',
                username: storyAuthor.username,
                caption: 'Story cover thumbnail',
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

          const audioPromise = aFile
            ? uploadMediaToTelegram(aFile, {
                category: 'audio_tracks',
                username: storyAuthor.username,
                caption: aTitle || 'Story Audio Track',
                mediaType: 'audio',
                signal,
              }).then((res) => {
                uploadedRefs.push({
                  telegramMessageId: res.telegramMessageId,
                  uniqueMediaId: res.uniqueMediaId,
                  telegramChatId: res.telegramChatId,
                });
                return res;
              })
            : Promise.resolve(undefined);

          const [uploadedVideo, uploadedCover, uploadedAudioMeta] = await Promise.all([
            uploadMediaToTelegram(vFile, {
              category: 'stories',
              username: storyAuthor.username,
              caption: 'Social City Story',
              mediaType: 'video',
              duration: safeDuration,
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

          onProgress(99, 'প্রসেসিং...');

          const rawStart = Number.isFinite(tStart) ? tStart : 0;
          const rawEnd = Number.isFinite(tEnd) ? tEnd : 0;
          const hasCustomTrim =
            rawStart > 0.25 ||
            (hasEditedTrim && rawEnd > rawStart && safeDuration > 0 && rawEnd < safeDuration - 0.6);

          let closeFriendIds: string[] = [];
          if (storyAudience === 'close_friends') {
            try {
              closeFriendIds = JSON.parse(localStorage.getItem('aissymon_close_friends') || '[]');
            } catch {}
          }

          const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const now = new Date();
          const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
          const coverUrl = uploadedCover?.url || undefined;

          const newStory: Story = {
            id: storyId,
            authorId: storyAuthor.uid,
            authorUsername: storyAuthor.username,
            authorDisplayName: storyAuthor.displayName,
            authorPhotoURL: storyAuthor.photoURL,
            authorIsVerified: storyAuthor.isVerified,
            authorHasGoldCrown: storyAuthor.hasGoldCrown,
            imageUrl: coverUrl || '',
            coverImageUrl: coverUrl,
            videoUrl: uploadedVideo.url,
            ...(uploadedAudioMeta
              ? {
                  audioUrl: uploadedAudioMeta.url,
                  audioTitle: aTitle,
                  audioMediaMeta: uploadedAudioMeta,
                  muteOriginalAudio: muteOrig,
                }
              : reusedAudio
              ? {
                  audioUrl: reusedAudio,
                  audioTitle: aTitle,
                  muteOriginalAudio: muteOrig,
                }
              : {}),
            mediaType: 'video',
            duration: hasCustomTrim && rawEnd > rawStart ? Math.round(rawEnd - rawStart) : Math.round(safeDuration),
            trimStart: hasCustomTrim ? rawStart : undefined,
            trimEnd: hasCustomTrim && rawEnd > rawStart ? rawEnd : undefined,
            videoFit: snapVideoFit,
            filter: snapFilter,
            enhance: snapEnhance ? true : undefined,
            videoSpeed: snapSpeed !== 1 ? snapSpeed : undefined,
            videoRotation: snapRotation ? snapRotation : undefined,
            videoFlipX: snapFlipX ? true : undefined,
            textOverlays: snapTexts.length > 0 ? snapTexts : undefined,
            stickerOverlays: snapStickers.length > 0 ? snapStickers : undefined,
            drawStrokes: snapStrokes.length > 0 ? snapStrokes : undefined,
            telegramFileId: uploadedVideo.telegramFileId,
            telegramMessageId: uploadedVideo.telegramMessageId,
            telegramChatId: uploadedVideo.telegramChatId,
            uniqueMediaId: uploadedVideo.uniqueMediaId,
            viewsCount: 0,
            audience: storyAudience,
            createdAt: now,
            expiresAt: expires,
          };

          const cleanStoryDoc = sanitizeFirestoreData({
            ...newStory,
            ...(storyAudience === 'close_friends' ? { allowedCloseFriendIds: closeFriendIds } : {}),
            createdAt: serverTimestamp(),
            expiresAt: expires.toISOString(),
          });

          try {
            const writePromise = setDoc(doc(db, 'stories', storyId), cleanStoryDoc);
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
                compactStoriesForCache([newStory, ...cached.filter((s: any) => s.id !== newStory.id)], 15)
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

  const handlePublishReel = () => {
    if (!videoFile || !currentUser || isPublishing) return;

    const vFile = videoFile;
    const cFile = coverFile;
    const aFile = audioFile;
    const reusedAudio = !aFile && reusedAudioUrl ? reusedAudioUrl : undefined;
    const aTitle = audioTitle.trim() || 'Custom Sound';
    const muteOrig = muteOriginalAudio;
    const vidDur = duration;
    const vidDims = { ...dimensions };
    const tStart = trimStart;
    const tEnd = trimEnd;
    const hasEditedTrim = trimModified;
    const reelAuthor = { ...currentUser };
    const cleanTitleVal = title.trim() || undefined;
    const cleanCaptionVal = caption.trim();
    const cleanLocationVal = location.trim() || undefined;
    const cleanExternalLinkVal = externalLink.trim() || undefined;
    const cleanExternalLinkTitleVal = externalLinkTitle.trim() || undefined;
    const cleanDisclosure =
      isPromotional || isAiGenerated
        ? { isPromotional, isAiGenerated }
        : undefined;
    const reelAllowComments = allowComments;
    const reelHideLikes = hideLikesCount;
    const reelAllowSharing = allowSharing;
    const cleanOverlayText = overlayText.trim() || undefined;
    const snapTexts = [...textOverlays];
    const snapStickers = [...stickerOverlays];
    const snapStrokes = [...drawStrokes];
    const snapVideoFit = videoFit;
    const reelFilter = selectedFilter !== 'Normal' ? selectedFilter : undefined;
    const reelEnhance = enhance;
    const reelSpeed = videoSpeed;
    const reelRotation = videoRotation;
    const reelFlipX = videoFlipX;
    const reelOrigVol = originalAudioVolume;
    const reelAddedVol = addedAudioVolume;
    const reelRemixedFrom = remixedFrom ? { ...remixedFrom } : undefined;
    const reelPreserveQuality = preserveOriginalQuality;
    const parsedTags = taggedPeople
      ? taggedPeople.split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean)
      : [];
    const reelAudience = audience;

    handleCloseClean();

    runManagedUploadTask({
      fileName: vFile.name || 'reel_video',
      mediaType: 'video',
      category: 'reels',
      task: async ({ signal, onProgress }) => {
        const uploadedRefs: {
          telegramMessageId: number;
          uniqueMediaId: string;
          telegramChatId?: string;
        }[] = [];

        try {
          const safeDuration = Number.isFinite(vidDur) && vidDur > 0 ? vidDur : 15;

          const coverPromise = cFile
            ? uploadMediaToTelegram(cFile, {
                category: 'reels',
                username: reelAuthor.username,
                caption: 'Reel cover thumbnail',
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

          const audioPromise = aFile
            ? uploadMediaToTelegram(aFile, {
                category: 'audio_tracks',
                username: reelAuthor.username,
                caption: aTitle || cleanCaptionVal || 'Reel Audio Track',
                mediaType: 'audio',
                signal,
              }).then((res) => {
                uploadedRefs.push({
                  telegramMessageId: res.telegramMessageId,
                  uniqueMediaId: res.uniqueMediaId,
                  telegramChatId: res.telegramChatId,
                });
                return res;
              })
            : Promise.resolve(undefined);

          const [uploadedVideo, uploadedCover, uploadedAudioMeta] = await Promise.all([
            uploadMediaToTelegram(vFile, {
              category: 'reels',
              username: reelAuthor.username,
              caption: cleanTitleVal || cleanCaptionVal || 'Social City Reel',
              mediaType: 'video',
              width: vidDims.width,
              height: vidDims.height,
              duration: safeDuration,
              preserveOriginalQuality: reelPreserveQuality,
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

          if (signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          let coverUrl: string | undefined;
          let coverTelegramFileId: string | undefined;
          let coverTelegramMessageId: number | undefined;

          if (uploadedCover) {
            coverUrl = uploadedCover.url;
            coverTelegramFileId = uploadedCover.telegramFileId;
            coverTelegramMessageId = uploadedCover.telegramMessageId;
          }

          onProgress(99, 'প্রসেসিং...');

          const reelId = `reel_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const hashtags = extractHashtags(`${cleanTitleVal || ''} ${cleanCaptionVal}`);

          let closeFriendIds: string[] = [];
          if (reelAudience === 'close_friends') {
            try {
              closeFriendIds = JSON.parse(localStorage.getItem('aissymon_close_friends') || '[]');
            } catch {}
          }

          const ratioVal =
            vidDims.width > 0 && vidDims.height > 0 ? vidDims.width / vidDims.height : 9 / 16;
          const computedAspectRatio: '9:16' | '4:5' | '1:1' | '16:9' =
            ratioVal >= 1.25
              ? '16:9'
              : ratioVal >= 0.9
              ? '1:1'
              : ratioVal >= 0.72
              ? '4:5'
              : '9:16';

          const rawStart = Number.isFinite(tStart) ? tStart : 0;
          const rawEnd = Number.isFinite(tEnd) ? tEnd : 0;
          const hasCustomTrim =
            rawStart > 0.25 ||
            (hasEditedTrim && rawEnd > rawStart && safeDuration > 0 && rawEnd < safeDuration - 0.6);

          const newReel: Post = {
            id: reelId,
            authorId: reelAuthor.uid,
            authorUsername: reelAuthor.username,
            authorDisplayName: reelAuthor.displayName,
            authorPhotoURL: reelAuthor.photoURL,
            authorIsVerified: reelAuthor.isVerified,
            authorHasGoldCrown: reelAuthor.hasGoldCrown,
            imageUrl: coverUrl || '',
            coverImageUrl: coverUrl,
            coverTelegramFileId,
            coverTelegramMessageId,
            videoUrl: uploadedVideo.url,
            ...(uploadedAudioMeta
              ? {
                  audioUrl: uploadedAudioMeta.url,
                  audioTitle: aTitle,
                  audioMediaMeta: uploadedAudioMeta,
                  muteOriginalAudio: muteOrig,
                }
              : reusedAudio
              ? {
                  audioUrl: reusedAudio,
                  audioTitle: aTitle,
                  muteOriginalAudio: muteOrig,
                }
              : {}),
            originalAudioVolume: reelOrigVol !== 1 ? reelOrigVol : undefined,
            addedAudioVolume: reelAddedVol !== 1 ? reelAddedVol : undefined,
            remixedFrom: reelRemixedFrom,
            mediaType: 'video',
            isReel: true,
            duration: safeDuration,
            trimStart: hasCustomTrim ? rawStart : undefined,
            trimEnd: hasCustomTrim && rawEnd > rawStart ? rawEnd : undefined,
            videoFit: snapVideoFit,
            filter: reelFilter,
            enhance: reelEnhance ? true : undefined,
            videoSpeed: reelSpeed !== 1 ? reelSpeed : undefined,
            videoRotation: reelRotation ? reelRotation : undefined,
            videoFlipX: reelFlipX ? true : undefined,
            overlayText: cleanOverlayText,
            textOverlays: snapTexts.length > 0 ? snapTexts : undefined,
            stickerOverlays: snapStickers.length > 0 ? snapStickers : undefined,
            drawStrokes: snapStrokes.length > 0 ? snapStrokes : undefined,
            preserveOriginalQuality: reelPreserveQuality,
            telegramFileId: uploadedVideo.telegramFileId,
            telegramMessageId: uploadedVideo.telegramMessageId,
            telegramChatId: uploadedVideo.telegramChatId,
            uniqueMediaId: uploadedVideo.uniqueMediaId,
            mediaItems: [
              {
                ...uploadedVideo,
                coverImageUrl: coverUrl,
                coverTelegramFileId,
                coverTelegramMessageId,
                filter: reelFilter,
                enhance: reelEnhance ? true : undefined,
                videoFit: snapVideoFit,
                videoSpeed: reelSpeed !== 1 ? reelSpeed : undefined,
                videoRotation: reelRotation ? reelRotation : undefined,
                videoFlipX: reelFlipX ? true : undefined,
                textOverlays: snapTexts.length > 0 ? snapTexts : undefined,
                stickerOverlays: snapStickers.length > 0 ? snapStickers : undefined,
                drawStrokes: snapStrokes.length > 0 ? snapStrokes : undefined,
                trimStart: hasCustomTrim ? rawStart : undefined,
                trimEnd: hasCustomTrim && rawEnd > rawStart ? rawEnd : undefined,
              },
            ],
            title: cleanTitleVal,
            caption: cleanCaptionVal,
            location: cleanLocationVal,
            externalLink: cleanExternalLinkVal,
            externalLinkTitle: cleanExternalLinkTitleVal,
            contentDisclosure: cleanDisclosure,
            taggedUsers: parsedTags.length > 0 ? parsedTags : undefined,
            aspectRatio: computedAspectRatio,
            hashtags: hashtags.length > 0 ? hashtags : ['SocialCity', 'Reels'],
            likesCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            audience: reelAudience,
            hideComments: !reelAllowComments,
            hideLikesCount: reelHideLikes,
            allowSharing: reelAllowSharing,
            createdAt: new Date(),
          };

          const cleanDoc = sanitizeFirestoreData({
            ...newReel,
            ...(reelAudience === 'close_friends' ? { allowedCloseFriendIds: closeFriendIds } : {}),
            location: cleanLocationVal || null,
            taggedUsers: parsedTags,
            createdAt: serverTimestamp(),
          });

          try {
            const writePromise = setDoc(doc(db, 'posts', reelId), cleanDoc);
            void writePromise.catch(async () => {
              for (const r of uploadedRefs) {
                await deleteTelegramMedia(r).catch(() => {});
              }
            });
            await Promise.race([
              writePromise,
              new Promise((resolve) => window.setTimeout(resolve, 2500)),
            ]);
            void setDoc(
              doc(db, 'users', reelAuthor.uid),
              { postsCount: increment(1), updatedAt: serverTimestamp() },
              { merge: true }
            ).catch(() => {});
          } catch (dbErr) {
            for (const r of uploadedRefs) {
              await deleteTelegramMedia(r).catch(() => {});
            }
            throw dbErr;
          }

          try {
            const cached = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
            safeLocalStorageSet(
              'aissymon_custom_posts',
              JSON.stringify(
                compactPostsForCache([newReel, ...cached.filter((p: any) => p.id !== newReel.id)], 20)
              )
            );
          } catch {}

          onReelCreated(newReel);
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

  const activeFilterClass = FILTER_CLASSES[selectedFilter] || '';
  const reelStudioSlide = videoFile
    ? [
        {
          id: 'reel_video_slide',
          file: videoFile,
          type: 'video' as const,
          previewUrl: videoPreviewUrl,
          duration,
          width: dimensions.width,
          height: dimensions.height,
          trimStart,
          trimEnd,
          trimModified,
          coverFile: coverFile || undefined,
          coverPreviewUrl: coverPreviewUrl || undefined,
        },
      ]
    : [];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center md:p-4 select-none">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          className={`w-full h-[100dvh] md:h-[90dvh] md:max-w-[500px] md:rounded-3xl md:border overflow-hidden shadow-2xl flex flex-col ${
            videoFile && step === 'studio'
              ? 'bg-black text-white md:border-neutral-800'
              : 'bg-white dark:bg-black text-neutral-950 dark:text-white md:border-neutral-200 dark:md:border-neutral-800'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={photoPickInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={handlePhotoSwitchPick}
          />

          {/* STEP 0: Empty Picker (when opened without pre-picked video) */}
          {!videoFile ? (
            <>
              <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={isPublishing ? handleCancel : handleCloseClean}
                    className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={22} />
                  </button>
                  <div>
                    <h2 className="text-sm font-extrabold">নতুন Reel</h2>
                    <p className="text-[10px] text-neutral-500">
                      {remixedFrom
                        ? `Remix with @${remixedFrom.authorUsername}`
                        : 'গ্যালারি বা ক্যামেরা থেকে ভিডিও নিন'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-5 flex flex-col justify-center space-y-5">
                {remixedFrom && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold flex items-center justify-between">
                    <span>Remix with @{remixedFrom.authorUsername}</span>
                    {audioTitle && <span className="text-[11px] text-neutral-500 truncate max-w-[160px]">{audioTitle}</span>}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-6 rounded-2xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-950 dark:hover:border-white bg-neutral-50 dark:bg-neutral-900 flex flex-col items-center space-y-2 transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center">
                      <Upload size={22} />
                    </div>
                    <span className="text-xs font-extrabold">গ্যালারি ভিডিও</span>
                    <span className="text-[10px] text-neutral-500">MP4, MOV, WEBM</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="p-6 rounded-2xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-950 dark:hover:border-white bg-neutral-50 dark:bg-neutral-900 flex flex-col items-center space-y-2 transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center">
                      <Camera size={22} />
                    </div>
                    <span className="text-xs font-extrabold">ক্যামেরায় রেকর্ড</span>
                    <span className="text-[10px] text-neutral-500">Front / Rear সুইচ</span>
                  </button>
                </div>
              </div>
            </>
          ) : step === 'studio' ? (
            <MediaEditPreviewStudio
              currentUser={currentUser}
              slides={reelStudioSlide}
              activeIndex={0}
              onSelectSlide={() => {}}
              canAddMoreSlides={false}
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
              onOpenImageCrop={() => {}}
              onChangeVideoTrim={(s, e) => {
                setTrimStart(s);
                setTrimEnd(e);
              }}
              onVideoTrimModified={() => setTrimModified(true)}
              onChangeVideoCover={(cFile, cUrl) => {
                if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
                setCoverFile(cFile);
                setCoverPreviewUrl(cUrl);
              }}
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
                  photoPickInputRef.current?.click();
                } else {
                  fileInputRef.current?.click();
                }
              }}
              onBack={handleCloseClean}
              onPostToStory={handlePublishToStory}
              onNext={() => setStep('details')}
              isPublishing={isPublishing}
            />
          ) : (
            /* STEP 2: Video Upload Details Screen */
            <TikTokPublishDetailsView
              mode="video"
              coverSrc={coverPreviewUrl}
              videoPreviewSrc={videoPreviewUrl}
              filterClass={activeFilterClass}
              videoFit={videoFit}
              textOverlays={textOverlays}
              stickerOverlays={stickerOverlays}
              drawStrokes={drawStrokes}
              onBack={() => setStep('studio')}
              onEditCover={() => setStep('studio')}
              onAddMedia={() => fileInputRef.current?.click()}
              canAddMoreMedia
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
              audioLabel={audioFile || reusedAudioUrl ? audioTitle || 'Custom Sound' : 'Original Audio'}
              onOpenSoundStudio={() => setStep('studio')}
              onSaveDraft={handleSaveReelDraft}
              hasSavedDraft={hasSavedDraft}
              onLoadDraft={handleLoadReelDraft}
              onPost={handlePublishReel}
              isPublishing={isPublishing}
              uploadPercent={uploadPercent}
              errorMsg={errorMsg}
            />
          )}

          <CameraCaptureModal
            isOpen={cameraOpen}
            onClose={() => setCameraOpen(false)}
            mode="video"
            initialCaptureType="video"
            onCapture={handleCameraCapture}
            onFallbackGallery={(files) => {
              if (files[0]) loadVideoFile(files[0]);
            }}
          />
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
