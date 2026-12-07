import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  Camera,
  Image as ImageIcon,
  Lock,
  Upload,
  AlertCircle,
  Trash2,
  Eye,
  Crop,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Avatar } from '../common/Avatar';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { HologramRingStyle, TelegramMediaItem } from '../../types';
import { CameraCaptureModal, CapturedMediaResult } from '../media/CameraCaptureModal';
import { ImageEditorModal, EditedImageResult } from '../media/ImageEditorModal';
import { uploadMediaToTelegram, deleteTelegramMedia } from '../../utils/telegramMedia';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_AVATAR_PLACEHOLDER =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80';

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateUserProfile, checkUsernameAvailability, allAccounts } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [username, setUsername] = useState(currentUser?.username || '');
  const [pronouns, setPronouns] = useState(currentUser?.pronouns || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [website, setWebsite] = useState(currentUser?.website || '');
  const [gender, setGender] = useState(currentUser?.gender || '');
  const [isPrivate, setIsPrivate] = useState(currentUser?.isPrivate || false);
  const [hologramRingStyle, setHologramRingStyle] = useState<HologramRingStyle>(
    currentUser?.hologramRingStyle || 'silver_celestial'
  );

  // Profile Picture states
  const [photoURL, setPhotoURL] = useState(currentUser?.photoURL || '');
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [removeAvatarRequested, setRemoveAvatarRequested] = useState(false);

  // Cover Photo states
  const [coverPhotoURL, setCoverPhotoURL] = useState(currentUser?.coverPhotoURL || '');
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [removeCoverRequested, setRemoveCoverRequested] = useState(false);

  // Media modals & previews
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [showCoverOptions, setShowCoverOptions] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'avatar' | 'cover' | null>(null);
  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [previewOriginalUrl, setPreviewOriginalUrl] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [savePercent, setSavePercent] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const [usernameStatus, setUsernameStatus] = useState<'current' | 'checking' | 'available' | 'unavailable' | 'too_short'>('current');

  // Re-sync fields when modal opens
  useEffect(() => {
    if (isOpen && currentUser) {
      setDisplayName(currentUser.displayName || '');
      setUsername(currentUser.username || '');
      setPronouns(currentUser.pronouns || '');
      setBio(currentUser.bio || '');
      setWebsite(currentUser.website || '');
      setGender(currentUser.gender || '');
      setIsPrivate(Boolean(currentUser.isPrivate));
      setHologramRingStyle(currentUser.hologramRingStyle || 'silver_celestial');
      setPhotoURL(currentUser.photoURL || '');
      setCoverPhotoURL(currentUser.coverPhotoURL || '');
      setPendingAvatarFile(null);
      setPendingCoverFile(null);
      setRemoveAvatarRequested(false);
      setRemoveCoverRequested(false);
      setShowPhotoOptions(false);
      setShowCoverOptions(false);
      setFormError(null);
      setSavePercent(0);
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    const clean = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (!clean) {
      setUsernameStatus('too_short');
      return;
    }
    if (clean === currentUser.username.toLowerCase().trim()) {
      setUsernameStatus('current');
      return;
    }
    if (clean.length < 3) {
      setUsernameStatus('too_short');
      return;
    }

    const isTakenLocally = allAccounts.some(
      (acc) => acc.uid !== currentUser.uid && acc.username?.toLowerCase().trim() === clean
    );
    if (isTakenLocally) {
      setUsernameStatus('unavailable');
      return;
    }

    setUsernameStatus('checking');

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean, currentUser.uid);
        setUsernameStatus(res.available ? 'available' : 'unavailable');
      } catch {
        setUsernameStatus('current');
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [username, currentUser, checkUsernameAvailability, allAccounts]);

  if (!isOpen || !currentUser) return null;

  const openCropForFile = (target: 'avatar' | 'cover', file: File) => {
    setFormError(null);
    setCropTarget(target);
    setCropFile(file);
    setShowPhotoOptions(false);
    setShowCoverOptions(false);
  };

  const handleAvatarFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      openCropForFile('avatar', file);
      e.target.value = '';
    }
  };

  const handleCoverFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      openCropForFile('cover', file);
      e.target.value = '';
    }
  };

  const handleCameraCaptured = (res: CapturedMediaResult) => {
    const target = cameraTarget;
    setCameraTarget(null);
    if (!target) return;
    openCropForFile(target, res.file);
  };

  const handleApplyCrop = (res: EditedImageResult) => {
    if (cropTarget === 'avatar') {
      if (pendingAvatarFile && photoURL.startsWith('blob:')) URL.revokeObjectURL(photoURL);
      setPendingAvatarFile(res.file);
      setPhotoURL(res.previewUrl);
      setRemoveAvatarRequested(false);
    } else if (cropTarget === 'cover') {
      if (pendingCoverFile && coverPhotoURL.startsWith('blob:')) URL.revokeObjectURL(coverPhotoURL);
      setPendingCoverFile(res.file);
      setCoverPhotoURL(res.previewUrl);
      setRemoveCoverRequested(false);
    }
    setCropTarget(null);
    setCropFile(null);
  };

  const handleRemoveAvatar = () => {
    if (pendingAvatarFile && photoURL.startsWith('blob:')) URL.revokeObjectURL(photoURL);
    setPendingAvatarFile(null);
    setPhotoURL(DEFAULT_AVATAR_PLACEHOLDER);
    setRemoveAvatarRequested(true);
    setShowPhotoOptions(false);
  };

  const handleRemoveCover = () => {
    if (pendingCoverFile && coverPhotoURL.startsWith('blob:')) URL.revokeObjectURL(coverPhotoURL);
    setPendingCoverFile(null);
    setCoverPhotoURL('');
    setRemoveCoverRequested(true);
    setShowCoverOptions(false);
  };

  const handleSave = async () => {
    setFormError(null);
    const cleanUser = username.toLowerCase().trim().replace(/[^a-z0-9_.]/g, '');
    if (!cleanUser || cleanUser.length < 3) {
      setFormError('Username must be at least 3 characters.');
      return;
    }
    if (usernameStatus === 'unavailable') {
      setFormError(`ইউজারনেম @${cleanUser} ইতোমধ্যে নেওয়া হয়ে গেছে! অনুগ্রহ করে অন্য একটি ইউনিক ইউজারনেম দিন।`);
      return;
    }

    if (cleanUser !== currentUser.username.toLowerCase().trim()) {
      const isAvailable = await checkUsernameAvailability(cleanUser, currentUser.uid);
      if (!isAvailable.available) {
        setFormError(`ইউজারনেম @${cleanUser} ইতোমধ্যে অন্য কেউ ব্যবহার করছে!`);
        return;
      }
    }

    setIsSaving(true);
    setSavePercent(10);
    startUpload('প্রোফাইল মিডিয়া সংরক্ষণ হচ্ছে...');

    let finalPhotoURL = removeAvatarRequested ? DEFAULT_AVATAR_PLACEHOLDER : currentUser.photoURL;
    let finalProfileMeta: TelegramMediaItem | undefined = removeAvatarRequested
      ? undefined
      : currentUser.profileMediaMeta;

    let finalCoverURL = removeCoverRequested ? '' : currentUser.coverPhotoURL || '';
    let finalCoverMeta: TelegramMediaItem | undefined = removeCoverRequested
      ? undefined
      : currentUser.coverMediaMeta;

    try {
      if (pendingAvatarFile || pendingCoverFile) {
        updateProgress(25, 'প্রসেসিং...');
        setSavePercent(25);
      }

      const [uploadedAvatar, uploadedCover] = await Promise.all([
        pendingAvatarFile
          ? uploadMediaToTelegram(pendingAvatarFile, {
              category: 'profile_picture',
              username: cleanUser,
              caption: `@${cleanUser} profile picture`,
              mediaType: 'image',
              onProgress: (pct) => {
                const p = Math.min(85, 15 + Math.round(pct * 0.7));
                setSavePercent(p);
                updateProgress(p, 'প্রসেসিং...');
              },
            })
          : Promise.resolve(null),
        pendingCoverFile
          ? uploadMediaToTelegram(pendingCoverFile, {
              category: 'cover_photo',
              username: cleanUser,
              caption: `@${cleanUser} cover photo`,
              mediaType: 'image',
              onProgress: (pct) => {
                const p = Math.min(88, 15 + Math.round(pct * 0.7));
                setSavePercent(p);
                updateProgress(p, 'প্রসেসিং...');
              },
            })
          : Promise.resolve(null),
      ]);

      if (uploadedAvatar) {
        finalPhotoURL = uploadedAvatar.url;
        finalProfileMeta = uploadedAvatar;
      }
      if (uploadedCover) {
        finalCoverURL = uploadedCover.url;
        finalCoverMeta = uploadedCover;
      }

      updateProgress(94, 'সেভ হচ্ছে...');
      setSavePercent(94);

      await updateUserProfile({
        displayName: displayName.trim(),
        username: cleanUser,
        pronouns: pronouns.trim(),
        bio: bio.trim(),
        website: website.trim(),
        photoURL: finalPhotoURL,
        coverPhotoURL: finalCoverURL,
        profileMediaMeta: finalProfileMeta ?? null as any,
        coverMediaMeta: finalCoverMeta ?? null as any,
        gender: gender.trim(),
        isPrivate,
        ...(currentUser?.hasGoldCrown ? { hologramRingStyle } : {}),
      });

      // Clean up replaced/removed Telegram profile/cover media in background
      if ((removeAvatarRequested || pendingAvatarFile) && currentUser.profileMediaMeta?.telegramMessageId) {
        deleteTelegramMedia({
          telegramMessageId: currentUser.profileMediaMeta.telegramMessageId,
          uniqueMediaId: currentUser.profileMediaMeta.uniqueMediaId,
          telegramChatId: currentUser.profileMediaMeta.telegramChatId,
        }).catch(() => {});
      }
      if ((removeCoverRequested || pendingCoverFile) && currentUser.coverMediaMeta?.telegramMessageId) {
        deleteTelegramMedia({
          telegramMessageId: currentUser.coverMediaMeta.telegramMessageId,
          uniqueMediaId: currentUser.coverMediaMeta.uniqueMediaId,
          telegramChatId: currentUser.coverMediaMeta.telegramChatId,
        }).catch(() => {});
      }

      finishUpload('✓ প্রোফাইল সফলভাবে আপডেট সম্পন্ন!');
      onClose();
    } catch (err: any) {
      resetUpload();
      setFormError(err?.message || 'প্রোফাইল আপডেট ব্যর্থ হয়েছে।');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-white dark:bg-black flex flex-col select-none max-w-[430px] mx-auto overflow-hidden">
        {/* Top Header */}
        <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              disabled={isSaving}
              className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90 disabled:opacity-40"
            >
              <X size={22} />
            </button>
            <h1 className="font-bold text-sm">Edit Profile</h1>
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving || !username.trim() || usernameStatus === 'unavailable' || usernameStatus === 'checking'}
            className="text-xs font-bold text-sky-500 hover:text-sky-600 disabled:opacity-40 px-3 py-1.5 rounded-lg active:scale-95 disabled:cursor-not-allowed flex items-center space-x-1"
          >
            {isSaving && <Loader2 size={13} className="animate-spin" />}
            <span>{isSaving ? `${savePercent}% Saving...` : 'Done'}</span>
          </button>
        </div>

        {/* Scrollable Form */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-14">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-between">
              <span>{formError}</span>
              <button type="button" onClick={() => setFormError(null)} className="ml-2 text-rose-400 hover:text-rose-600">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Cover Photo Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">
                কভার ফটো (Cover Photo)
              </span>
              <div className="flex items-center space-x-2">
                {coverPhotoURL && (
                  <button
                    type="button"
                    onClick={() => setPreviewOriginalUrl(coverPhotoURL)}
                    className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 dark:hover:text-white flex items-center space-x-1"
                  >
                    <Eye size={12} />
                    <span>Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCoverOptions((v) => !v)}
                  className="text-[11px] font-bold text-sky-500 hover:text-sky-600"
                >
                  {coverPhotoURL ? 'Change Cover' : '+ Add Cover'}
                </button>
              </div>
            </div>

            <div
              onClick={() => (coverPhotoURL ? setPreviewOriginalUrl(coverPhotoURL) : setShowCoverOptions(true))}
              className="relative w-full h-28 rounded-2xl overflow-hidden bg-gradient-to-br from-neutral-100 via-neutral-200 to-neutral-100 dark:from-neutral-900 dark:via-neutral-800 dark:to-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center cursor-pointer group"
            >
              {coverPhotoURL ? (
                <img
                  src={coverPhotoURL}
                  alt="Cover preview"
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex flex-col items-center space-y-1 text-neutral-400">
                  <ImageIcon size={22} />
                  <span className="text-[11px] font-medium">কভার ফটো যুক্ত করুন (16:9)</span>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCoverOptions((v) => !v);
                }}
                className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center space-x-1 backdrop-blur-sm"
              >
                <Camera size={11} />
                <span>{coverPhotoURL ? 'এডিট' : 'আপলোড'}</span>
              </button>
            </div>

            <input
              type="file"
              ref={coverFileInputRef}
              accept="image/*"
              onChange={handleCoverFileSelect}
              className="hidden"
            />

            {showCoverOptions && (
              <div className="p-2.5 bg-neutral-100 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => coverFileInputRef.current?.click()}
                  className="p-2 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 flex flex-col items-center space-y-1 text-[11px] font-bold"
                >
                  <Upload size={14} className="text-sky-500" />
                  <span>গ্যালারি</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCameraTarget('cover')}
                  className="p-2 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 flex flex-col items-center space-y-1 text-[11px] font-bold"
                >
                  <Camera size={14} className="text-amber-500" />
                  <span>ক্যামেরা</span>
                </button>
                {coverPhotoURL ? (
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex flex-col items-center space-y-1 text-[11px] font-bold"
                  >
                    <Trash2 size={14} />
                    <span>মুছুন</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowCoverOptions(false)}
                    className="p-2 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-neutral-400 flex flex-col items-center space-y-1 text-[11px] font-bold"
                  >
                    <X size={14} />
                    <span>বন্ধ</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Avatar Edit Section */}
          <div className="flex flex-col items-center justify-center space-y-2 pb-1">
            <div className="relative group">
              <div
                onClick={() => (photoURL || currentUser.photoURL) && setPreviewOriginalUrl(photoURL || currentUser.photoURL)}
                className="cursor-pointer"
                title="Preview Original Profile Photo"
              >
                <Avatar
                  src={photoURL || currentUser.photoURL}
                  alt={currentUser.username}
                  size="2xl"
                  hasGoldCrown={currentUser.hasGoldCrown}
                  hologramRingStyle={currentUser.hasGoldCrown ? hologramRingStyle : undefined}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoOptions((v) => !v)}
                className="absolute bottom-0 right-0 p-2 rounded-full bg-sky-500 text-white shadow-lg active:scale-90 transition-transform"
                title="Change Photo"
              >
                <Camera size={15} />
              </button>
            </div>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => setShowPhotoOptions((v) => !v)}
                className="text-xs font-bold text-sky-500 hover:text-sky-600 active:opacity-75"
              >
                প্রোফাইল ছবি পরিবর্তন করুন
              </button>
              {(photoURL || currentUser.photoURL) && (
                <button
                  type="button"
                  onClick={() => setPreviewOriginalUrl(photoURL || currentUser.photoURL)}
                  className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 dark:hover:text-white flex items-center space-x-1"
                >
                  <Eye size={12} />
                  <span>Preview</span>
                </button>
              )}
            </div>

            <input
              type="file"
              ref={avatarFileInputRef}
              accept="image/*"
              onChange={handleAvatarFileSelect}
              className="hidden"
            />
          </div>

          {/* Photo Selection Sheet (Direct Device / Camera / Crop / Remove) */}
          {showPhotoOptions && (
            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 rounded-2xl space-y-2 border border-neutral-200 dark:border-neutral-800 shadow-sm">
              <div className="flex items-center justify-between pb-1 border-b border-neutral-200/60 dark:border-neutral-800">
                <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                  প্রোফাইল ছবি সেটিংস
                </span>
                <button
                  type="button"
                  onClick={() => setShowPhotoOptions(false)}
                  className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="p-2.5 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 hover:border-sky-500 flex flex-col items-center justify-center space-y-1 text-center active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-sky-500/10 text-sky-500 flex items-center justify-center">
                    <Upload size={16} />
                  </div>
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">গ্যালারি থেকে</span>
                  <span className="text-[9px] text-neutral-400">ফোন থেকে আপলোড ও ক্রপ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraTarget('avatar')}
                  className="p-2.5 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 hover:border-amber-500 flex flex-col items-center justify-center space-y-1 text-center active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center">
                    <Camera size={16} />
                  </div>
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">ক্যামেরা দিয়ে তুলুন</span>
                  <span className="text-[9px] text-neutral-400">সরাসরি সেলফি / ছবি</span>
                </button>

                {pendingAvatarFile && (
                  <button
                    type="button"
                    onClick={() => openCropForFile('avatar', pendingAvatarFile)}
                    className="p-2 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 flex items-center justify-center space-x-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200"
                  >
                    <Crop size={14} className="text-sky-500" />
                    <span>পুনরায় ক্রপ করুন</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className={`p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center space-x-1.5 text-xs font-bold text-rose-500 ${
                    pendingAvatarFile ? '' : 'col-span-2'
                  }`}
                >
                  <Trash2 size={14} />
                  <span>বর্তমান প্রোফাইল ছবি রিমুভ করুন</span>
                </button>
              </div>
            </div>
          )}

          {/* Fields */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-hidden focus:border-sky-500"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Username (@handle)
                </label>
                {usernameStatus === 'checking' && (
                  <span className="text-[10px] text-sky-500 font-medium flex items-center space-x-1">
                    <span className="w-2.5 h-2.5 border border-sky-500 border-t-transparent rounded-full animate-spin inline-block" />
                    <span>Checking...</span>
                  </span>
                )}
                {usernameStatus === 'available' && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center space-x-1">
                    <Check size={11} className="stroke-[3]" />
                    <span>Available</span>
                  </span>
                )}
                {usernameStatus === 'unavailable' && (
                  <span className="text-[10px] text-rose-500 font-bold flex items-center space-x-1">
                    <AlertCircle size={11} />
                    <span>is not available</span>
                  </span>
                )}
                {usernameStatus === 'current' && (
                  <span className="text-[10px] text-neutral-400">Your current username</span>
                )}
              </div>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                className={`w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-hidden transition-all ${
                  usernameStatus === 'unavailable'
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500 ring-1 ring-rose-500/30'
                    : usernameStatus === 'available'
                    ? 'border-emerald-500/80 focus:border-emerald-500 ring-1 ring-emerald-500/30'
                    : 'border-neutral-200 dark:border-neutral-800 focus:border-sky-500'
                }`}
              />
              {usernameStatus === 'unavailable' && (
                <p className="text-[11px] text-rose-500 font-semibold pt-0.5">
                  ❌ @{username} is not available (এই ইউজারনেম নেওয়া যাবে না)
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Pronouns</label>
              <input
                type="text"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                placeholder="e.g. she/her, he/him, they/them"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell your story..."
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Website / Bio Link
              </label>
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Gender</label>
              <input
                type="text"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                placeholder="Prefer not to say"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            {currentUser?.hasGoldCrown && (
              <div className="p-3.5 bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-purple-500/10 rounded-2xl border border-amber-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-amber-500 text-sm">👑</span>
                    <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                      ভিআইপি গোল্ডেন রিং স্যুট (VIP Ring Tier)
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-neutral-400">
                    {getHologramRingInfo(hologramRingStyle).nameBn}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 pt-1">
                  {HOLOGRAM_RING_STYLES.map((r) => {
                    const isSelected = hologramRingStyle === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setHologramRingStyle(r.id)}
                        className={`w-full p-2 rounded-xl border text-left flex items-center justify-between transition-all ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-500 ring-2 ring-amber-500/30 shadow-xs'
                            : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-amber-400'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <span className="text-base">{r.badgeEmoji}</span>
                          <div className="flex flex-col">
                            <div className="flex items-center space-x-1.5">
                              <span className="text-xs font-bold text-neutral-900 dark:text-white">{r.nameBn}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[8px] font-black border ${r.tagClass}`}>
                                Tier {r.tier}
                              </span>
                            </div>
                            <span className="text-[9px] text-neutral-400">{r.nameEn}</span>
                          </div>
                        </div>
                        {isSelected && <span className="text-xs font-black text-amber-500">✓ সিলেক্টেড</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 rounded-2xl flex items-center justify-between border border-neutral-200 dark:border-neutral-800">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center space-x-1">
                  <Lock size={12} className="mr-1" />
                  Private Account
                </span>
                <span className="text-[10px] text-neutral-500">Only people you approve can see your photos.</span>
              </div>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="w-5 h-5 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Camera Modal */}
        <CameraCaptureModal
          isOpen={cameraTarget !== null}
          onClose={() => setCameraTarget(null)}
          mode="photo"
          initialCaptureType="photo"
          onCapture={handleCameraCaptured}
          onFallbackGallery={(files) => {
            if (files[0] && cameraTarget) {
              openCropForFile(cameraTarget, files[0]);
              setCameraTarget(null);
            }
          }}
        />

        {/* Image Crop Modal */}
        <ImageEditorModal
          isOpen={cropTarget !== null && cropFile !== null}
          file={cropFile}
          circularMask={cropTarget === 'avatar'}
          lockAspectRatio={true}
          defaultAspectRatio={cropTarget === 'cover' ? '16:9' : '1:1'}
          onClose={() => {
            setCropTarget(null);
            setCropFile(null);
          }}
          onApply={handleApplyCrop}
        />

        {/* Original Image Fullscreen Preview */}
        {previewOriginalUrl && (
          <div
            onClick={() => setPreviewOriginalUrl(null)}
            className="fixed inset-0 z-[140] bg-black/95 flex flex-col items-center justify-center p-4"
          >
            <button
              onClick={() => setPreviewOriginalUrl(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-neutral-800 text-white"
            >
              <X size={20} />
            </button>
            <img
              src={previewOriginalUrl}
              alt="Original preview"
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
