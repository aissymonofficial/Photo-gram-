import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  Video,
  Camera,
  Upload,
  Loader2,
  RotateCcw,
  Sparkles,
  Globe,
  Users,
  Star,
  Lock,
  Music,
  Mic,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Post } from '../../types';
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
import { VideoEditorPanel } from '../media/VideoEditorPanel';
import { startAudioRecording, stopAudioRecording, cancelAudioRecording } from '../../utils/audioUtils';

interface CreateReelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReelCreated: (newReel: Post) => void;
  initialVideoFile?: File | null;
  initialAudioFile?: File | null;
  initialAudioTitle?: string;
  onConsumeInitialMedia?: () => void;
}

export const CreateReelModal: React.FC<CreateReelModalProps> = ({
  isOpen,
  onClose,
  onReelCreated,
  initialVideoFile,
  initialAudioFile,
  initialAudioTitle,
  onConsumeInitialMedia,
}) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voiceTimerRef = useRef<any>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [duration, setDuration] = useState<number>(15);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 720, height: 1280 });
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(15);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>('');

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioTitle, setAudioTitle] = useState<string>('');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string>('');
  const [muteOriginalAudio, setMuteOriginalAudio] = useState<boolean>(true);
  const [isRecordingAudio, setIsRecordingAudio] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);

  const [title, setTitle] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);

  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialVideoFile || initialAudioFile) {
      if (initialVideoFile) {
        loadVideoFile(initialVideoFile);
      }
      if (initialAudioFile) {
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioFile(initialAudioFile);
        setAudioTitle(initialAudioTitle || initialAudioFile.name.replace(/\.[^/.]+$/, '') || 'Custom Sound');
        setAudioPreviewUrl(URL.createObjectURL(initialAudioFile));
      }
      onConsumeInitialMedia?.();
    }
  }, [isOpen, initialVideoFile, initialAudioFile]);

  if (!isOpen) return null;

  const loadVideoFile = async (file: File) => {
    setErrorMsg(null);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);

    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(url);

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

  const handleCameraCapture = async (res: CapturedMediaResult) => {
    await loadVideoFile(res.file);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPublishing(false);
    setUploadPercent(0);
    setUploadStage('');
    resetUpload();
  };

  const clearAudioSelection = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(null);
    setAudioTitle('');
    setAudioPreviewUrl('');
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(f);
    setAudioTitle(f.name.replace(/\.[^/.]+$/, '') || 'Custom Sound');
    setAudioPreviewUrl(URL.createObjectURL(f));
    setErrorMsg(null);
  };

  const handleToggleAudioRecord = async () => {
    if (isRecordingAudio) {
      if (voiceTimerRef.current) {
        clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      setIsRecordingAudio(false);
      const recorded = await stopAudioRecording(recordingSeconds);
      let blob = recorded.blob;
      if ((!blob || blob.size === 0) && recorded.dataUrl) {
        try {
          blob = await (await fetch(recorded.dataUrl)).blob();
        } catch {}
      }
      if (blob && blob.size > 0) {
        const mime = (recorded.mimeType || blob.type || 'audio/webm').split(';')[0].trim();
        const ext = mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : 'webm';
        const f = new File([blob], `reel_sound_${Date.now()}.${ext}`, { type: mime });
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioFile(f);
        setAudioTitle(`${currentUser?.username || 'Creator'} • Voice Audio`);
        setAudioPreviewUrl(URL.createObjectURL(f));
      }
      setRecordingSeconds(0);
    } else {
      setRecordingSeconds(0);
      setIsRecordingAudio(true);
      await startAudioRecording();
      voiceTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    }
  };

  const handleCloseClean = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (isRecordingAudio) {
      cancelAudioRecording();
      setIsRecordingAudio(false);
    }
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setCoverFile(null);
    setCoverPreviewUrl('');
    setAudioFile(null);
    setAudioTitle('');
    setAudioPreviewUrl('');
    setMuteOriginalAudio(true);
    setTitle('');
    setCaption('');
    setErrorMsg(null);
    onClose();
  };

  const extractHashtags = (text?: string) => {
    if (!text) return [];
    const matches = text.match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g);
    return matches ? matches.map((m) => m.slice(1)) : [];
  };

  const handlePublishReel = async () => {
    if (!videoFile || !currentUser || isPublishing) return;

    setIsPublishing(true);
    setErrorMsg(null);
    setUploadPercent(5);
    setUploadStage('প্রসেসিং...');
    startUpload('প্রসেসিং...');

    const controller = new AbortController();
    abortRef.current = controller;

    const uploadedRefs: { telegramMessageId: number; uniqueMediaId: string; telegramChatId?: string }[] = [];

    try {
      const safeDuration =
        Number.isFinite(duration) && duration > 0 ? duration : 15;

      const videoPromise = uploadMediaToTelegram(videoFile, {
        category: 'reels',
        username: currentUser.username,
        caption: title.trim() || caption.trim() || 'Social City Reel',
        mediaType: 'video',
        width: dimensions.width,
        height: dimensions.height,
        duration: safeDuration,
        signal: controller.signal,
        onProgress: (pct) => {
          const scaled = Math.min(90, Math.max(5, Math.round(pct * 0.9)));
          setUploadPercent(scaled);
          setUploadStage('প্রসেসিং...');
          updateProgress(scaled, 'প্রসেসিং...');
        },
      });

      const coverPromise = coverFile
        ? uploadMediaToTelegram(coverFile, {
            category: 'reels',
            username: currentUser.username,
            caption: 'Reel cover thumbnail',
            mediaType: 'image',
            signal: controller.signal,
          }).catch(() => null)
        : Promise.resolve(null);

      const audioPromise = audioFile
        ? uploadMediaToTelegram(audioFile, {
            category: 'audio_tracks',
            username: currentUser.username,
            caption: audioTitle.trim() || caption.trim() || 'Reel Audio Track',
            mediaType: 'audio',
            signal: controller.signal,
          })
        : Promise.resolve(undefined);

      const [uploadedVideo, uploadedCover, uploadedAudioMeta] = await Promise.all([
        videoPromise,
        coverPromise,
        audioPromise,
      ]);

      uploadedRefs.push({
        telegramMessageId: uploadedVideo.telegramMessageId,
        uniqueMediaId: uploadedVideo.uniqueMediaId,
        telegramChatId: uploadedVideo.telegramChatId,
      });

      let coverUrl = uploadedVideo.url;
      let coverTelegramFileId: string | undefined;
      let coverTelegramMessageId: number | undefined;

      if (uploadedCover) {
        uploadedRefs.push({
          telegramMessageId: uploadedCover.telegramMessageId,
          uniqueMediaId: uploadedCover.uniqueMediaId,
          telegramChatId: uploadedCover.telegramChatId,
        });
        coverUrl = uploadedCover.url;
        coverTelegramFileId = uploadedCover.telegramFileId;
        coverTelegramMessageId = uploadedCover.telegramMessageId;
      }

      if (uploadedAudioMeta) {
        uploadedRefs.push({
          telegramMessageId: uploadedAudioMeta.telegramMessageId,
          uniqueMediaId: uploadedAudioMeta.uniqueMediaId,
          telegramChatId: uploadedAudioMeta.telegramChatId,
        });
      }

      setUploadPercent(95);
      setUploadStage('প্রসেসিং...');
      updateProgress(95, 'প্রসেসিং...');

      const reelId = `reel_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const hashtags = extractHashtags(`${title} ${caption}`);

      let closeFriendIds: string[] = [];
      if (audience === 'close_friends') {
        try {
          closeFriendIds = JSON.parse(localStorage.getItem('aissymon_close_friends') || '[]');
        } catch {}
      }

      const cleanTitle = title.trim() || undefined;
      const newReel: Post = {
        id: reelId,
        authorId: currentUser.uid,
        authorUsername: currentUser.username,
        authorDisplayName: currentUser.displayName,
        authorPhotoURL: currentUser.photoURL,
        authorIsVerified: currentUser.isVerified,
        authorHasGoldCrown: currentUser.hasGoldCrown,
        imageUrl: coverUrl,
        coverImageUrl: coverUrl,
        coverTelegramFileId,
        coverTelegramMessageId,
        videoUrl: uploadedVideo.url,
        ...(uploadedAudioMeta
          ? {
              audioUrl: uploadedAudioMeta.url,
              audioTitle: audioTitle.trim() || 'Custom Sound',
              audioMediaMeta: uploadedAudioMeta,
              muteOriginalAudio,
            }
          : {}),
        mediaType: 'video',
        isReel: true,
        duration: safeDuration,
        trimStart: Number.isFinite(trimStart) ? trimStart : 0,
        trimEnd: Number.isFinite(trimEnd) ? trimEnd : Math.round(safeDuration),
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
            trimStart: Number.isFinite(trimStart) ? trimStart : 0,
            trimEnd: Number.isFinite(trimEnd) ? trimEnd : Math.round(safeDuration),
          },
        ],
        title: cleanTitle,
        caption: caption.trim(),
        aspectRatio: '4:5',
        hashtags: hashtags.length > 0 ? hashtags : ['SocialCity', 'Reels'],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        audience,
        allowSharing: true,
        createdAt: new Date(),
      };

      const cleanDoc = sanitizeFirestoreData({
        ...newReel,
        ...(audience === 'close_friends' ? { allowedCloseFriendIds: closeFriendIds } : {}),
        createdAt: serverTimestamp(),
      });

      try {
        await setDoc(doc(db, 'posts', reelId), cleanDoc);
        await setDoc(
          doc(db, 'users', currentUser.uid),
          { postsCount: increment(1), updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      } catch (dbErr) {
        for (const r of uploadedRefs) {
          await deleteTelegramMedia(r);
        }
        throw dbErr;
      }

      try {
        const cached = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        localStorage.setItem(
          'aissymon_custom_posts',
          JSON.stringify([newReel, ...cached.filter((p: any) => p.id !== newReel.id)].slice(0, 40))
        );
      } catch {}

      finishUpload('✓ সম্পন্ন হয়েছে');
      onReelCreated(newReel);
      setIsPublishing(false);
      handleCloseClean();
    } catch (err: any) {
      resetUpload();
      setIsPublishing(false);
      setUploadPercent(0);
      if (err?.name === 'AbortError') {
        setErrorMsg('Reels আপলোড বাতিল করা হয়েছে।');
      } else {
        setErrorMsg(err?.message || 'Reels আপলোড ব্যর্থ হয়েছে।');
      }
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 25 }}
        className="fixed inset-0 z-50 bg-neutral-950 text-white flex flex-col max-w-[430px] mx-auto overflow-hidden select-none"
      >
        {/* Header */}
        <div className="h-14 px-4 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <button
              onClick={isPublishing ? handleCancel : handleCloseClean}
              className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-300"
            >
              <ChevronLeft size={22} />
            </button>
            <div>
              <h2 className="text-sm font-extrabold flex items-center space-x-1.5">
                <Sparkles size={14} className="text-amber-400" />
                <span>নতুন Reel</span>
              </h2>
              <span className="text-[10px] text-neutral-400">
                {videoFile ? 'টাইটেল, থাম্বনেইল ও প্রাইভেসি সেট করুন' : 'সরাসরি ভিডিও আপলোড বা ক্যামেরা রেকর্ড'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!videoFile || isPublishing}
            onClick={handlePublishReel}
            className="px-4 py-1.5 rounded-full bg-white hover:bg-neutral-200 text-black text-xs font-extrabold disabled:opacity-40 transition-colors"
          >
            {isPublishing ? `${uploadPercent}%` : 'Share'}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handleFileChange}
        />

        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
          className="hidden"
          onChange={handleAudioFileChange}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4 pb-10">
          {isPublishing && (
            <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-700 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="flex items-center space-x-1.5">
                  <Loader2 size={14} className="animate-spin" />
                  <span>{uploadStage}</span>
                </span>
                <button type="button" onClick={handleCancel} className="text-rose-400 text-[11px]">
                  Cancel
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                <div className="h-full bg-white transition-all" style={{ width: `${uploadPercent}%` }} />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between text-xs text-rose-300">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={handlePublishReel}
                disabled={!videoFile || isPublishing}
                className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold flex items-center space-x-1"
              >
                <RotateCcw size={11} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Video Source Pickers when empty vs compact switcher when loaded */}
          {!videoFile ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => fileInputRef.current?.click()}
                className="p-5 rounded-2xl border border-dashed border-neutral-700 hover:border-white bg-neutral-900 flex flex-col items-center space-y-1 transition-colors"
              >
                <Upload size={20} className="text-white" />
                <span className="text-xs font-bold">গ্যালারি থেকে ভিডিও</span>
                <span className="text-[10px] text-neutral-400">MP4, MOV, WEBM</span>
              </button>

              <button
                type="button"
                disabled={isPublishing}
                onClick={() => setCameraOpen(true)}
                className="p-5 rounded-2xl border border-dashed border-neutral-700 hover:border-white bg-neutral-900 flex flex-col items-center space-y-1 transition-colors"
              >
                <Camera size={20} className="text-white" />
                <span className="text-xs font-bold">ক্যামেরায় রেকর্ড</span>
                <span className="text-[10px] text-neutral-400">Front / Rear সুইচ</span>
              </button>
            </div>
          ) : null}

          {videoFile && videoPreviewUrl ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span className="flex items-center space-x-1.5 min-w-0">
                  <Video size={13} className="text-white shrink-0" />
                  <span className="truncate max-w-[165px]">{videoFile.name}</span>
                  <span>• {formatBytes(videoFile.size)}</span>
                </span>
                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold"
                  >
                    ভিডিও বদলান
                  </button>
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={() => setCameraOpen(true)}
                    className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white"
                    title="ক্যামেরায় রেকর্ড করুন"
                  >
                    <Camera size={12} />
                  </button>
                </div>
              </div>

              <VideoEditorPanel
                file={videoFile}
                previewUrl={videoPreviewUrl}
                duration={duration}
                trimStart={trimStart}
                trimEnd={trimEnd}
                coverPreviewUrl={coverPreviewUrl}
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
            </div>
          ) : (
            <div className="h-44 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col items-center justify-center text-neutral-500 space-y-1.5">
              <Video size={32} />
              <p className="text-xs">রিলস তৈরি করতে একটি ভিডিও নির্বাচন বা রেকর্ড করুন</p>
            </div>
          )}

          {/* Reel Title */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-400">
              টাইটেল / শিরোনাম (Title)
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="আপনার Reel-এর একটি আকর্ষণীয় টাইটেল লিখুন..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-semibold text-white placeholder-neutral-500 focus:outline-hidden focus:border-white"
            />
          </div>

          {/* Caption & Hashtags */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-400">ক্যাপশন ও হ্যাশট্যাগ</label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="আপনার Reel সম্পর্কে লিখুন... (#Reels #SocialCity #Trending)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-white resize-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {['#Reels', '#SocialCity', '#Trending', '#BanglaReels', '#Viral'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setCaption((prev) => (prev ? `${prev} ${tag}` : tag))}
                  className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-[10px] font-semibold text-white hover:bg-neutral-800"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Sound / Audio Track */}
          <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Music size={14} className="text-white" />
                <span className="text-xs font-bold">সাউন্ড / অডিও ট্র্যাক</span>
              </div>
              {audioFile && (
                <button
                  type="button"
                  onClick={clearAudioSelection}
                  className="text-[11px] text-rose-400 font-semibold flex items-center space-x-1"
                >
                  <Trash2 size={12} />
                  <span>মুছুন</span>
                </button>
              )}
            </div>

            {!audioFile ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isPublishing || isRecordingAudio}
                  onClick={() => audioInputRef.current?.click()}
                  className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold flex items-center justify-center space-x-1.5"
                >
                  <Upload size={13} />
                  <span>অডিও ফাইল দিন</span>
                </button>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handleToggleAudioRecord}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 ${
                    isRecordingAudio
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                  }`}
                >
                  {isRecordingAudio ? <Square size={12} className="fill-white" /> : <Mic size={13} />}
                  <span>{isRecordingAudio ? `থামান (0:${String(recordingSeconds).padStart(2, '0')})` : 'ভয়েস রেকর্ড'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={audioTitle}
                  onChange={(e) => setAudioTitle(e.target.value)}
                  placeholder="সাউন্ডের নাম লিখুন..."
                  className="w-full px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                />
                {audioPreviewUrl && (
                  <audio src={audioPreviewUrl} controls className="w-full h-8" />
                )}
                <button
                  type="button"
                  onClick={() => setMuteOriginalAudio((m) => !m)}
                  className="w-full py-1.5 px-3 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-semibold flex items-center justify-between text-neutral-300"
                >
                  <span className="flex items-center space-x-1.5">
                    {muteOriginalAudio ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    <span>ভিডিওর আসল সাউন্ড মিউট রাখুন</span>
                  </span>
                  <span className={muteOriginalAudio ? 'text-white font-bold' : 'text-neutral-500'}>
                    {muteOriginalAudio ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Audience & Privacy (4 Options) */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-neutral-400 block">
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
                    className={`p-2.5 rounded-xl border text-left flex items-center space-x-2 transition-colors ${
                      active
                        ? 'border-white bg-white text-black'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-300'
                    }`}
                  >
                    <Icon size={14} className="shrink-0" />
                    <div className="flex flex-col">
                      <span className="text-xs font-bold leading-tight">{opt.label}</span>
                      <span className={`text-[9px] leading-tight ${active ? 'text-neutral-700' : 'text-neutral-500'}`}>
                        {opt.sub}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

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
    </AnimatePresence>
  );
};
