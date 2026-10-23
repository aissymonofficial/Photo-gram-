import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Check, Camera, Image, Link as LinkIcon, Shield, Lock, Upload, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Avatar } from '../common/Avatar';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { HologramRingStyle } from '../../types';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateUserProfile, checkUsernameAvailability, allAccounts } = useAuth();
  const { startUpload, updateProgress, finishUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [username, setUsername] = useState(currentUser?.username || '');
  const [pronouns, setPronouns] = useState(currentUser?.pronouns || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [website, setWebsite] = useState(currentUser?.website || '');
  const [photoURL, setPhotoURL] = useState(currentUser?.photoURL || '');
  const [gender, setGender] = useState(currentUser?.gender || '');
  const [isPrivate, setIsPrivate] = useState(currentUser?.isPrivate || false);
  const [hologramRingStyle, setHologramRingStyle] = useState<HologramRingStyle>(
    currentUser?.hologramRingStyle || 'silver_celestial'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [showPhotoUrlPrompt, setShowPhotoUrlPrompt] = useState(false);

  const [usernameStatus, setUsernameStatus] = useState<'current' | 'checking' | 'available' | 'unavailable' | 'too_short'>('current');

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

    // Instant local cache duplicate check
    const isTakenLocally = allAccounts.some(
      acc => acc.uid !== currentUser.uid && acc.username?.toLowerCase().trim() === clean
    );
    if (isTakenLocally) {
      setUsernameStatus('unavailable');
      return;
    }

    setUsernameStatus('checking');

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean, currentUser.uid);
        if (res.available) {
          setUsernameStatus('available');
        } else {
          setUsernameStatus('unavailable');
        }
      } catch (err) {
        setUsernameStatus('current');
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [username, currentUser, checkUsernameAvailability, allAccounts]);

  if (!isOpen || !currentUser) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 8 * 1024 * 1024) {
        setFormError('Image size is too large (max 8MB). Please choose a smaller photo.');
        return;
      }
      startUpload('প্রোফাইল ছবি প্রসেস হচ্ছে...');
      updateProgress(40, 'ছবি অপটিমাইজ করা হচ্ছে...');
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        if (uploadEvent.target?.result) {
          setPhotoURL(uploadEvent.target.result as string);
          setShowPhotoOptions(false);
          setShowPhotoUrlPrompt(false);
          finishUpload('✓ প্রোফাইল ছবি তৈরি!');
        }
      };
      reader.readAsDataURL(file);
    }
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
        setFormError(`ইউজারনেম @${cleanUser} ইতোমধ্যে অন্য কেউ ব্যবহার করছে! একই ইউজারনেম একাধিক ব্যক্তি দিতে পারবে না।`);
        return;
      }
    }

    setIsSaving(true);
    startUpload('প্রোফাইল আপডেট হচ্ছে...');
    updateProgress(50);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        username: cleanUser,
        pronouns: pronouns.trim(),
        bio: bio.trim(),
        website: website.trim(),
        photoURL: photoURL.trim() || currentUser.photoURL,
        gender: gender.trim(),
        isPrivate: isPrivate,
        ...(currentUser?.hasGoldCrown ? { hologramRingStyle } : {}),
      });
      finishUpload('✓ প্রোফাইল সফলভাবে আপডেট সম্পন্ন!');
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update profile');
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
              className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
            >
              <X size={22} />
            </button>
            <h1 className="font-bold text-sm">Edit Profile</h1>
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving || !username.trim() || usernameStatus === 'unavailable' || usernameStatus === 'checking'}
            className="text-xs font-bold text-sky-500 hover:text-sky-600 disabled:opacity-40 px-3 py-1.5 rounded-lg active:scale-95 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Saving...' : 'Done'}
          </button>
        </div>

        {/* Scrollable Form */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-12">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-between">
              <span>{formError}</span>
              <button type="button" onClick={() => setFormError(null)} className="ml-2 text-rose-400 hover:text-rose-600">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Avatar Edit Section */}
          <div className="flex flex-col items-center justify-center space-y-2 pb-2">
            <div className="relative group">
              <Avatar
                src={photoURL || currentUser.photoURL}
                alt={currentUser.username}
                size="2xl"
                hasGoldCrown={currentUser.hasGoldCrown}
                hologramRingStyle={currentUser.hasGoldCrown ? hologramRingStyle : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPhotoOptions(true)}
                className="absolute bottom-0 right-0 p-2 rounded-full bg-sky-500 text-white shadow-lg active:scale-90 transition-transform"
                title="Change Photo"
              >
                <Camera size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoOptions(true)}
              className="text-xs font-bold text-sky-500 hover:text-sky-600 active:opacity-75"
            >
              Edit picture or avatar
            </button>

            {/* Hidden File Input for Direct Gallery Selection */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Photo Selection Sheet / Options */}
          {showPhotoOptions && (
            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 rounded-2xl space-y-2 border border-neutral-200 dark:border-neutral-800 shadow-sm animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-1 border-b border-neutral-200/60 dark:border-neutral-800">
                <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                  Change Profile Photo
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
                {/* 1. Direct Gallery Upload */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 hover:border-sky-500 dark:hover:border-sky-500 flex flex-col items-center justify-center space-y-1 text-center group active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-sky-500/10 text-sky-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Upload size={16} />
                  </div>
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                    From Gallery
                  </span>
                  <span className="text-[9px] text-neutral-400">Choose from device</span>
                </button>

                {/* 2. Direct Image URL Link */}
                <button
                  type="button"
                  onClick={() => {
                    setShowPhotoOptions(false);
                    setShowPhotoUrlPrompt(true);
                  }}
                  className="p-2.5 rounded-xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 hover:border-sky-500 dark:hover:border-sky-500 flex flex-col items-center justify-center space-y-1 text-center group active:scale-95 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <LinkIcon size={16} />
                  </div>
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                    Image Link
                  </span>
                  <span className="text-[9px] text-neutral-400">Paste web URL</span>
                </button>
              </div>
            </div>
          )}

          {/* Photo URL Modal / inline edit */}
          {showPhotoUrlPrompt && (
            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 rounded-2xl space-y-2 border border-neutral-200 dark:border-neutral-800 shadow-sm animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Direct Image URL Link (Unsplash, Imgur, etc.)
                </label>
                <button
                  type="button"
                  onClick={() => setShowPhotoUrlPrompt(false)}
                  className="text-neutral-400"
                >
                  <X size={14} />
                </button>
              </div>
              <input
                type="url"
                value={photoURL}
                onChange={e => setPhotoURL(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="w-full px-3 py-2 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPhotoUrlPrompt(false)}
                  className="px-3 py-1 bg-sky-500 text-white text-xs font-semibold rounded-lg hover:bg-sky-600"
                >
                  Apply Photo
                </button>
              </div>
            </div>
          )}

          {/* Fields */}
          <div className="space-y-3">
            {/* Name */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-hidden focus:border-sky-500"
              />
            </div>

            {/* Username */}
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
                  <span className="text-[10px] text-neutral-400">
                    Your current username
                  </span>
                )}
              </div>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                className={`w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-hidden transition-all ${
                  usernameStatus === 'unavailable'
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:border-rose-500 ring-1 ring-rose-500/30'
                    : usernameStatus === 'available'
                    ? 'border-emerald-500/80 focus:border-emerald-500 ring-1 ring-emerald-500/30'
                    : 'border-neutral-200 dark:border-neutral-800 focus:border-sky-500'
                }`}
              />
              {/* Dynamic status feedback */}
              {usernameStatus === 'unavailable' && (
                <p className="text-[11px] text-rose-500 font-semibold flex items-center space-x-1 pt-0.5">
                  <span>❌ @{username} is not available (এই ইউজারনেম নেওয়া যাবে না)</span>
                </p>
              )}
              {usernameStatus === 'available' && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1 pt-0.5">
                  <span>✓ @{username} is available</span>
                </p>
              )}
              {usernameStatus === 'too_short' && (
                <p className="text-[10px] text-neutral-400 pt-0.5">
                  Min 3 characters (letters, numbers, underscore, dot)
                </p>
              )}
            </div>

            {/* Pronouns */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Pronouns
              </label>
              <input
                type="text"
                value={pronouns}
                onChange={e => setPronouns(e.target.value)}
                placeholder="e.g. she/her, he/him, they/them"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            {/* Bio */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Tell your story..."
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden resize-none"
              />
            </div>

            {/* Website */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Links / Website
              </label>
              <input
                type="url"
                value={website}
                onChange={e => setWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            {/* Gender */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Gender
              </label>
              <input
                type="text"
                value={gender}
                onChange={e => setGender(e.target.value)}
                placeholder="Prefer not to say"
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>

            {/* VIP Hologram Ring Selector (Only for Gold Crown Creators) */}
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
                <p className="text-[10px] text-neutral-500 leading-snug">
                  আপনার পছন্দের প্রিমিয়াম গোল্ডেন রিংটি বেছে নিন, এটি আপনার অবতারের চারপাশে উজ্জ্বলভাবে অ্যানিমেট হবে।
                </p>

                <div className="grid grid-cols-1 gap-1.5 pt-1">
                  {HOLOGRAM_RING_STYLES.map(r => {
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
                              <span className="text-xs font-bold text-neutral-900 dark:text-white">
                                {r.nameBn}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[8px] font-black border ${r.tagClass}`}>
                                Tier {r.tier}
                              </span>
                            </div>
                            <span className="text-[9px] text-neutral-400">{r.nameEn}</span>
                          </div>
                        </div>
                        {isSelected && (
                          <span className="text-xs font-black text-amber-500 flex items-center space-x-1">
                            <span>✓ সিলেক্টেড</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Private Account Switch */}
            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 rounded-2xl flex items-center justify-between border border-neutral-200 dark:border-neutral-800">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center space-x-1">
                  <Lock size={12} className="mr-1" />
                  Private Account
                </span>
                <span className="text-[10px] text-neutral-500">
                  Only people you approve can see your photos.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={e => setIsPrivate(e.target.checked)}
                className="w-5 h-5 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};

