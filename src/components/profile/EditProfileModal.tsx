import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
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
  ChevronRight,
  Link as LinkIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Avatar } from '../common/Avatar';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { HolographicFrame } from '../common/HolographicFrame';
import { HologramRingStyle, TelegramMediaItem } from '../../types';
import { CameraCaptureModal, CapturedMediaResult } from '../media/CameraCaptureModal';
import { ImageEditorModal, EditedImageResult } from '../media/ImageEditorModal';
import { uploadMediaToTelegram, deleteTelegramMedia } from '../../utils/telegramMedia';
import { DEFAULT_AVATAR_URL } from '../../utils/defaultAvatars';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_AVATAR_PLACEHOLDER = DEFAULT_AVATAR_URL;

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

  // Bottom-sheet & media modals
  const [mediaSheetTarget, setMediaSheetTarget] = useState<'avatar' | 'cover' | null>(null);
  const [showVipRingsPanel, setShowVipRingsPanel] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'avatar' | 'cover' | null>(null);
  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [previewOriginalUrl, setPreviewOriginalUrl] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [savePercent, setSavePercent] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const [usernameStatus, setUsernameStatus] = useState<
    'current' | 'checking' | 'available' | 'unavailable' | 'too_short'
  >('current');

  // Re-sync fields when screen opens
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
      setMediaSheetTarget(null);
      setShowVipRingsPanel(false);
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
    setMediaSheetTarget(null);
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
    setMediaSheetTarget(null);
  };

  const handleRemoveCover = () => {
    if (pendingCoverFile && coverPhotoURL.startsWith('blob:')) URL.revokeObjectURL(coverPhotoURL);
    setPendingCoverFile(null);
    setCoverPhotoURL('');
    setRemoveCoverRequested(true);
    setMediaSheetTarget(null);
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
    startUpload('আপলোড হচ্ছে');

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
        updateProgress(25, 'আপলোড হচ্ছে');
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
                updateProgress(p, p >= 80 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে');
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
                updateProgress(p, p >= 80 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে');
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

      updateProgress(94, 'প্রসেসিং...');
      setSavePercent(94);

      await updateUserProfile({
        displayName: displayName.trim(),
        username: cleanUser,
        pronouns: pronouns.trim(),
        bio: bio.trim(),
        website: website.trim(),
        photoURL: finalPhotoURL,
        coverPhotoURL: finalCoverURL,
        profileMediaMeta: finalProfileMeta ?? (null as any),
        coverMediaMeta: finalCoverMeta ?? (null as any),
        gender: gender.trim(),
        isPrivate,
        ...(currentUser?.hasGoldCrown ? { hologramRingStyle } : {}),
      });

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

      finishUpload('সম্পন্ন ✓');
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
      <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Full-Width Instagram Top Header */}
        <header className="w-full h-14 px-4 md:px-6 border-b border-neutral-200/80 dark:border-neutral-800/80 flex items-center justify-between shrink-0 bg-white dark:bg-black pt-safe">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="p-2 -ml-2 rounded-full text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 disabled:opacity-40 cursor-pointer"
              aria-label="Back to profile"
            >
              <ArrowLeft size={22} strokeWidth={2.2} />
            </button>
            <h1 className="font-bold text-base tracking-tight">Edit profile</h1>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={
              isSaving ||
              !username.trim() ||
              usernameStatus === 'unavailable' ||
              usernameStatus === 'checking'
            }
            className="px-4 py-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black font-bold text-xs hover:opacity-85 disabled:opacity-35 active:scale-95 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
          >
            {isSaving && <Loader2 size={13} className="animate-spin" />}
            <span>{isSaving ? `${savePercent}% Saving` : 'Done'}</span>
          </button>
        </header>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 w-full overflow-y-auto no-scrollbar pb-20">
          <div className="w-full max-w-2xl mx-auto">
            {formError && (
              <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-between">
                <span>{formError}</span>
                <button
                  type="button"
                  onClick={() => setFormError(null)}
                  className="ml-2 text-rose-400 hover:text-rose-600"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Top Avatar & Cover Showcase (Instagram Style) */}
            <div className="relative pb-5 border-b border-neutral-200/80 dark:border-neutral-800/80">
              {/* Optional / Editable Cover Strip */}
              <div
                onClick={() => setMediaSheetTarget('cover')}
                className="w-full h-28 md:h-36 bg-neutral-100 dark:bg-neutral-950 relative overflow-hidden cursor-pointer group border-b border-neutral-200/60 dark:border-neutral-800/60"
              >
                {coverPhotoURL ? (
                  <img
                    src={coverPhotoURL}
                    alt="Profile cover"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-400 dark:text-neutral-600 text-xs font-medium gap-1.5">
                    <ImageIcon size={16} />
                    <span>Tap to add cover photo</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMediaSheetTarget('cover');
                  }}
                  className="absolute bottom-2.5 right-3 px-3 py-1 rounded-full bg-black/75 text-white text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-xs cursor-pointer"
                >
                  <Camera size={12} />
                  <span>{coverPhotoURL ? 'Edit cover' : 'Add cover'}</span>
                </button>
              </div>

              {/* Centered Profile Picture Overlaps Cleanly */}
              <div className="-mt-12 flex flex-col items-center justify-center px-4">
                <button
                  type="button"
                  onClick={() => setMediaSheetTarget('avatar')}
                  className="relative rounded-full p-1 bg-white dark:bg-black cursor-pointer active:scale-95 transition-transform"
                  title="Edit profile photo"
                >
                  <Avatar
                    src={photoURL || currentUser.photoURL}
                    alt={currentUser.username}
                    size="2xl"
                    hasGoldCrown={currentUser.hasGoldCrown}
                    hologramRingStyle={currentUser.hasGoldCrown ? hologramRingStyle : undefined}
                  />
                  <span className="absolute bottom-1 right-1 z-40 w-7 h-7 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black border-2 border-white dark:border-black flex items-center justify-center shadow-md">
                    <Camera size={13} />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMediaSheetTarget('avatar')}
                  className="mt-2 text-xs font-bold text-neutral-950 dark:text-white hover:opacity-75 cursor-pointer"
                >
                  Edit picture or avatar
                </button>
              </div>

              <input
                type="file"
                ref={avatarFileInputRef}
                accept="image/*"
                onChange={handleAvatarFileSelect}
                className="hidden"
              />
              <input
                type="file"
                ref={coverFileInputRef}
                accept="image/*"
                onChange={handleCoverFileSelect}
                className="hidden"
              />
            </div>

            {/* Instagram Full-Width Hairline Form Fields */}
            <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800/80">
              {/* Name */}
              <div className="px-4 md:px-6 py-3 flex items-center gap-4">
                <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Name"
                  className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder-neutral-400 focus:outline-hidden py-1"
                />
              </div>

              {/* Username */}
              <div className="px-4 md:px-6 py-3 space-y-1">
                <div className="flex items-center gap-4">
                  <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                    }
                    placeholder="username"
                    className={`flex-1 bg-transparent text-sm focus:outline-hidden py-1 ${
                      usernameStatus === 'unavailable'
                        ? 'text-rose-500 font-semibold'
                        : 'text-neutral-950 dark:text-white'
                    }`}
                  />
                  {usernameStatus === 'checking' && (
                    <Loader2 size={14} className="animate-spin text-neutral-400 shrink-0" />
                  )}
                  {usernameStatus === 'available' && (
                    <Check size={16} className="text-emerald-500 shrink-0" />
                  )}
                  {usernameStatus === 'unavailable' && (
                    <AlertCircle size={16} className="text-rose-500 shrink-0" />
                  )}
                </div>
                {usernameStatus === 'unavailable' && (
                  <p className="pl-28 text-[11px] font-semibold text-rose-500">
                    @{username} is not available
                  </p>
                )}
              </div>

              {/* Pronouns */}
              <div className="px-4 md:px-6 py-3 flex items-center gap-4">
                <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Pronouns
                </label>
                <input
                  type="text"
                  value={pronouns}
                  onChange={(e) => setPronouns(e.target.value)}
                  placeholder="Pronouns"
                  className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder-neutral-400 focus:outline-hidden py-1"
                />
              </div>

              {/* Bio */}
              <div className="px-4 md:px-6 py-3 flex items-start gap-4">
                <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400 pt-1.5">
                  Bio
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Write a bio..."
                  className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder-neutral-400 focus:outline-hidden py-1 resize-none"
                />
              </div>

              {/* Links */}
              <div className="px-4 md:px-6 py-3 flex items-center gap-4">
                <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                  <LinkIcon size={12} />
                  <span>Links</span>
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder-neutral-400 focus:outline-hidden py-1"
                />
              </div>

              {/* Gender */}
              <div className="px-4 md:px-6 py-3 flex items-center gap-4">
                <label className="w-24 shrink-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Gender
                </label>
                <input
                  type="text"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  placeholder="Prefer not to say"
                  className="flex-1 bg-transparent text-sm text-neutral-950 dark:text-white placeholder-neutral-400 focus:outline-hidden py-1"
                />
              </div>

              {/* VIP Ring Selector Row (for VIP / Gold Crown users) */}
              {currentUser?.hasGoldCrown && (
                <div className="px-4 md:px-6 py-3 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowVipRingsPanel((v) => !v)}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base">👑</span>
                      <div>
                        <p className="text-sm font-bold text-neutral-950 dark:text-white">
                          VIP Profile Ring
                        </p>
                        <p className="text-xs text-neutral-500">
                          {getHologramRingInfo(hologramRingStyle).nameBn}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      size={18}
                      className={`text-neutral-400 transition-transform ${
                        showVipRingsPanel ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {showVipRingsPanel && (
                    <div className="grid grid-cols-1 gap-2 pt-1">
                      {HOLOGRAM_RING_STYLES.map((r) => {
                        const isSelected = hologramRingStyle === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setHologramRingStyle(r.id)}
                            className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500/15 border-amber-500 ring-1 ring-amber-500/40'
                                : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800'
                            }`}
                          >
                            <div className="flex items-center space-x-3 min-w-0">
                              <div className="shrink-0 p-1 overflow-visible">
                                <HolographicFrame size="md" style={r.id}>
                                  <img
                                    src={photoURL || DEFAULT_AVATAR_URL}
                                    alt={r.nameEn}
                                    className="w-full h-full rounded-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </HolographicFrame>
                              </div>
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center space-x-1.5">
                                  <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                    {r.nameBn}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded-full text-[8px] font-black border shrink-0 ${r.tagClass}`}
                                  >
                                    Lv.{r.tier}
                                  </span>
                                </div>
                                <span className="text-[10px] text-neutral-400 truncate">
                                  {r.nameEn}
                                </span>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="text-xs font-black text-amber-500 shrink-0 ml-2">
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Account Privacy Row */}
              <div className="px-4 md:px-6 py-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                    <Lock size={14} />
                    <span>Private account</span>
                  </span>
                  <p className="text-xs text-neutral-500">
                    Only people you approve can see your photos and Reels.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="w-5 h-5 accent-neutral-950 dark:accent-white rounded-md cursor-pointer shrink-0"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Instagram-Style Bottom Action Sheet for Avatar / Cover Photo */}
        {mediaSheetTarget && (
          <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-xs">
            <div
              className="absolute inset-0"
              onClick={() => setMediaSheetTarget(null)}
            />
            <div className="relative w-full md:max-w-md bg-white dark:bg-[#141414] text-neutral-950 dark:text-white rounded-t-3xl md:rounded-3xl border-t md:border border-neutral-200 dark:border-neutral-800 pb-safe overflow-hidden shadow-2xl">
              <div className="w-full pt-2.5 pb-1 flex justify-center">
                <span className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700" />
              </div>

              <div className="px-5 py-3 border-b border-neutral-200/70 dark:border-neutral-800/70 flex items-center justify-between">
                <span className="text-sm font-bold">
                  {mediaSheetTarget === 'avatar' ? 'Change profile photo' : 'Change cover photo'}
                </span>
                <button
                  type="button"
                  onClick={() => setMediaSheetTarget(null)}
                  className="p-1 text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                <button
                  type="button"
                  onClick={() => {
                    if (mediaSheetTarget === 'avatar') avatarFileInputRef.current?.click();
                    else coverFileInputRef.current?.click();
                  }}
                  className="w-full px-5 py-3.5 flex items-center gap-3 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                >
                  <Upload size={18} />
                  <span>Choose from gallery</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = mediaSheetTarget;
                    setMediaSheetTarget(null);
                    setCameraTarget(target);
                  }}
                  className="w-full px-5 py-3.5 flex items-center gap-3 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                >
                  <Camera size={18} />
                  <span>Take photo</span>
                </button>

                {mediaSheetTarget === 'avatar' && pendingAvatarFile && (
                  <button
                    type="button"
                    onClick={() => openCropForFile('avatar', pendingAvatarFile)}
                    className="w-full px-5 py-3.5 flex items-center gap-3 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <Crop size={18} />
                    <span>Crop current selection</span>
                  </button>
                )}

                {((mediaSheetTarget === 'avatar' && (photoURL || currentUser.photoURL)) ||
                  (mediaSheetTarget === 'cover' && coverPhotoURL)) && (
                  <button
                    type="button"
                    onClick={() => {
                      const previewUrl =
                        mediaSheetTarget === 'avatar'
                          ? photoURL || currentUser.photoURL
                          : coverPhotoURL;
                      setMediaSheetTarget(null);
                      if (previewUrl) setPreviewOriginalUrl(previewUrl);
                    }}
                    className="w-full px-5 py-3.5 flex items-center gap-3 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <Eye size={18} />
                    <span>View full photo</span>
                  </button>
                )}

                {((mediaSheetTarget === 'avatar' && photoURL !== DEFAULT_AVATAR_PLACEHOLDER) ||
                  (mediaSheetTarget === 'cover' && coverPhotoURL)) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (mediaSheetTarget === 'avatar') handleRemoveAvatar();
                      else handleRemoveCover();
                    }}
                    className="w-full px-5 py-3.5 flex items-center gap-3 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 size={18} />
                    <span>
                      {mediaSheetTarget === 'avatar' ? 'Remove current picture' : 'Remove cover photo'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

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
