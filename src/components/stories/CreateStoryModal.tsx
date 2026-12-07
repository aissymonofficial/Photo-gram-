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
  Loader2,
  RotateCcw,
  Type,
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

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (newStory: Story) => void;
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
  initialFile,
  onConsumeInitialFile,
}) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number>(5);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 1080, height: 1920 });
  const [caption, setCaption] = useState<string>('');

  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialFile) {
      loadSelectedFile(initialFile);
      onConsumeInitialFile?.();
    }
  }, [isOpen, initialFile]);

  if (!isOpen) return null;

  const loadSelectedFile = async (file: File) => {
    setErrorMsg(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    const isVid = file.type.startsWith('video/');
    const url = URL.createObjectURL(file);
    setMediaFile(file);
    setMediaType(isVid ? 'video' : 'image');
    setPreviewUrl(url);

    if (isVid) {
      const meta = await extractVideoMetadata(file);
      const safeDur = Number.isFinite(meta.duration) && meta.duration > 0 ? meta.duration : 10;
      setDuration(Math.max(3, Math.min(60, Math.round(safeDur))));
      setDimensions({ width: meta.width, height: meta.height });
      try {
        const thumb = await captureVideoFrameAt(file, Math.min(0.4, Math.max(0.08, safeDur / 3)));
        setCoverFile(thumb);
      } catch {
        setCoverFile(null);
      }
    } else {
      setDuration(5);
      setCoverFile(null);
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

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPublishing(false);
    setUploadPercent(0);
    setUploadStage('');
    resetUpload();
  };

  const handleCloseClean = () => {
    if (isPublishing) {
      handleCancelUpload();
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setMediaFile(null);
    setCoverFile(null);
    setPreviewUrl('');
    setCaption('');
    setErrorMsg(null);
    onClose();
  };

  const handlePostStory = async () => {
    if (!mediaFile || !currentUser || isPublishing) return;

    setIsPublishing(true);
    setErrorMsg(null);
    setUploadPercent(5);
    setUploadStage('প্রসেসিং...');
    startUpload('প্রসেসিং...');

    const controller = new AbortController();
    abortRef.current = controller;
    const uploadedRefs: { telegramMessageId: number; uniqueMediaId: string; telegramChatId?: string }[] = [];

    try {
      const mainPromise = uploadMediaToTelegram(mediaFile, {
        category: 'stories',
        username: currentUser.username,
        caption: caption.trim() || 'Social City 24h Story',
        mediaType,
        width: dimensions.width,
        height: dimensions.height,
        duration: mediaType === 'video' ? duration : undefined,
        signal: controller.signal,
        onProgress: (pct) => {
          const scaled = Math.min(90, Math.max(5, Math.round(pct * 0.9)));
          setUploadPercent(scaled);
          setUploadStage('প্রসেসিং...');
          updateProgress(scaled, 'প্রসেসিং...');
        },
      });

      const coverPromise =
        mediaType === 'video' && coverFile
          ? uploadMediaToTelegram(coverFile, {
              category: 'stories',
              username: currentUser.username,
              caption: 'Story video cover',
              mediaType: 'image',
              signal: controller.signal,
            }).catch(() => null)
          : Promise.resolve(null);

      const [uploadedMain, uploadedCover] = await Promise.all([mainPromise, coverPromise]);

      uploadedRefs.push({
        telegramMessageId: uploadedMain.telegramMessageId,
        uniqueMediaId: uploadedMain.uniqueMediaId,
        telegramChatId: uploadedMain.telegramChatId,
      });

      let coverUrl = uploadedMain.url;
      if (uploadedCover) {
        uploadedRefs.push({
          telegramMessageId: uploadedCover.telegramMessageId,
          uniqueMediaId: uploadedCover.uniqueMediaId,
          telegramChatId: uploadedCover.telegramChatId,
        });
        coverUrl = uploadedCover.url;
      }

      setUploadPercent(94);
      setUploadStage('প্রকাশ হচ্ছে...');
      updateProgress(94, 'প্রকাশ হচ্ছে...');

      const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const cleanCaption = caption.trim() || undefined;
      const newStory: Story = {
        id: storyId,
        authorId: currentUser.uid,
        authorUsername: currentUser.username,
        authorDisplayName: currentUser.displayName,
        authorPhotoURL: currentUser.photoURL,
        authorIsVerified: currentUser.isVerified,
        authorHasGoldCrown: currentUser.hasGoldCrown,
        imageUrl: mediaType === 'video' ? coverUrl : uploadedMain.url,
        mediaType,
        videoUrl: mediaType === 'video' ? uploadedMain.url : undefined,
        coverImageUrl: mediaType === 'video' ? coverUrl : undefined,
        textOverlay: cleanCaption,
        telegramFileId: uploadedMain.telegramFileId,
        telegramMessageId: uploadedMain.telegramMessageId,
        telegramChatId: uploadedMain.telegramChatId,
        uniqueMediaId: uploadedMain.uniqueMediaId,
        duration,
        caption: cleanCaption,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        viewsCount: 0,
        views: [],
      };

      const cleanStoryData = sanitizeFirestoreData({
        ...newStory,
        authorPhotoURL: currentUser.photoURL || '',
        authorIsVerified: !!currentUser.isVerified,
        authorHasGoldCrown: !!currentUser.hasGoldCrown,
        createdAt: serverTimestamp(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      });

      try {
        await setDoc(doc(db, 'stories', storyId), cleanStoryData);
      } catch (dbErr) {
        for (const r of uploadedRefs) {
          await deleteTelegramMedia(r);
        }
        throw dbErr;
      }

      try {
        const cached = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
        localStorage.setItem(
          'aissymon_custom_stories',
          JSON.stringify([newStory, ...cached.filter((s: any) => s.id !== newStory.id)].slice(0, 20))
        );
      } catch {}

      finishUpload('✓ স্টোরি সফলভাবে প্রকাশিত হয়েছে!');
      onStoryCreated(newStory);
      setIsPublishing(false);
      handleCloseClean();
    } catch (err: any) {
      resetUpload();
      setIsPublishing(false);
      setUploadPercent(0);
      if (err?.name === 'AbortError') {
        setErrorMsg('স্টোরি আপলোড বাতিল করা হয়েছে।');
      } else {
        setErrorMsg(err?.message || 'স্টোরি আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
      }
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm select-none p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-[390px] bg-neutral-900 text-white rounded-3xl border border-neutral-800 p-5 shadow-2xl flex flex-col space-y-3.5 max-h-[92vh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
            <div className="flex items-center space-x-2">
              <Sparkles size={18} className="text-amber-400" />
              <h2 className="font-bold text-sm">২৪ ঘণ্টার স্টোরি শেয়ার করুন</h2>
            </div>
            <button
              onClick={handleCloseClean}
              className="p-1 rounded-full text-neutral-400 hover:text-white"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {isPublishing && (
            <div className="p-3 rounded-2xl bg-sky-500/15 border border-sky-500/30 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-sky-400">
                <span className="flex items-center space-x-1.5">
                  <Loader2 size={14} className="animate-spin" />
                  <span className="truncate max-w-[200px]">{uploadStage}</span>
                </span>
                <button type="button" onClick={handleCancelUpload} className="text-rose-400 text-[11px]">
                  Cancel
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${uploadPercent}%` }} />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
              <span className="leading-snug">{errorMsg}</span>
              {mediaFile && (
                <button
                  type="button"
                  onClick={handlePostStory}
                  className="ml-2 px-2 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold flex items-center space-x-1 shrink-0"
                >
                  <RotateCcw size={11} />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Direct Gallery & Camera Buttons */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isPublishing}
              className="py-2.5 px-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-xl text-xs font-semibold text-white flex items-center justify-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Upload size={14} className="text-amber-400" />
              <span>গ্যালারি (ছবি/ভিডিও)</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              disabled={isPublishing}
              className="py-2.5 px-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-xl text-xs font-semibold text-white flex items-center justify-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Camera size={14} className="text-sky-400" />
              <span>ক্যামেরা (ছবি/ভিডিও)</span>
            </button>
          </div>

          {/* Live Preview Box */}
          <div className="h-56 w-full bg-neutral-950 rounded-2xl overflow-hidden border border-neutral-800 relative flex items-center justify-center">
            {previewUrl ? (
              <>
                {mediaType === 'video' ? (
                  <video
                    src={previewUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Story preview"
                    className="w-full h-full object-cover"
                  />
                )}

                {mediaType === 'video' && (
                  <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold flex items-center space-x-1">
                    <Video size={11} className="text-rose-400" />
                    <span>{duration}s</span>
                  </div>
                )}

                {mediaFile && (
                  <div className="absolute top-2.5 right-2.5 flex items-center space-x-1.5">
                    {mediaType === 'image' && (
                      <button
                        type="button"
                        onClick={() => setEditorOpen(true)}
                        disabled={isPublishing}
                        className="px-2 py-1 rounded-lg bg-black/70 hover:bg-black text-white text-[10px] font-bold flex items-center space-x-1"
                      >
                        <SlidersHorizontal size={11} />
                        <span>ক্রপ/এডিট</span>
                      </button>
                    )}
                    <span className="px-2 py-1 rounded-lg bg-black/60 text-neutral-300 text-[10px]">
                      {formatBytes(mediaFile.size)}
                    </span>
                  </div>
                )}

                {caption.trim() && (
                  <div className="absolute bottom-3 inset-x-3 text-center pointer-events-none">
                    <span className="inline-block bg-black/70 backdrop-blur-md text-white text-xs px-3 py-1 rounded-full font-medium shadow-md">
                      {caption.trim()}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-500 text-xs space-y-1.5 text-center px-4">
                <ImageIcon size={30} />
                <span>গ্যালারি বা ক্যামেরা থেকে ছবি/ভিডিও নির্বাচন করুন</span>
              </div>
            )}
          </div>

          {/* Story Text Overlay Input */}
          <div className="relative flex items-center">
            <Type size={14} className="absolute left-3 text-neutral-400" />
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="স্টোরিতে টেক্সট ওভারলে বা ক্যাপশন লিখুন (ঐচ্ছিক)..."
              className="w-full pl-8 pr-3 py-2 bg-neutral-800 border border-neutral-700 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-amber-400"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-2 pt-1">
            <button
              type="button"
              onClick={handleCloseClean}
              className="flex-1 py-2.5 rounded-xl bg-neutral-800 text-xs font-semibold text-neutral-300 hover:bg-neutral-700 active:scale-98 transition-all"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handlePostStory}
              disabled={!mediaFile || isPublishing}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-xs font-bold text-white shadow-lg disabled:opacity-45 disabled:cursor-not-allowed active:scale-98 transition-all"
            >
              {isPublishing ? `${uploadPercent}% আপলোড হচ্ছে...` : 'স্টোরি শেয়ার করুন'}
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
            if (files[0]) loadSelectedFile(files[0]);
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
