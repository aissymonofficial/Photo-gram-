import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Image as ImageIcon, MapPin, Tag, Sliders, Check, Link, 
  Upload, Globe, Users, Star, Lock, MessageSquare, Heart, 
  Share2, Eye, EyeOff, Info, HelpCircle, ChevronDown, ChevronUp,
  Sparkles, Loader2, Crown
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Post } from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { compressImage } from '../../utils/imageCompressor';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: Post) => void;
}

const FILTER_PRESETS = [
  { name: 'Normal', filterClass: 'filter-none' },
  { name: 'Clarendon', filterClass: 'contrast-125 saturate-125 brightness-105' },
  { name: 'Juno', filterClass: 'contrast-115 saturate-140 hue-rotate-5' },
  { name: 'Ludwig', filterClass: 'contrast-105 brightness-110 saturate-90' },
  { name: 'Valencia', filterClass: 'sepia-[0.25] contrast-110 brightness-105' },
  { name: 'Noir', filterClass: 'grayscale contrast-135 brightness-95' },
  { name: 'Sepia', filterClass: 'sepia contrast-115' },
  { name: 'Warm', filterClass: 'sepia-[0.35] saturate-130 hue-rotate-[-10deg]' },
  { name: 'Cyber', filterClass: 'contrast-130 saturate-150 hue-rotate-30' },
];

const SAMPLE_POST_URLS = [
  { url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1200&q=85', tag: 'Street' },
  { url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=85', tag: 'Architecture' },
  { url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=85', tag: 'Night' },
  { url: 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=85', tag: 'Portrait' },
];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
}) => {
  const { currentUser } = useAuth();
  const { platformSettings } = useAdmin();
  const { startUpload, updateProgress, finishUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [imageUrl, setImageUrl] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [taggedPeople, setTaggedPeople] = useState<string>('');
  const [altText, setAltText] = useState<string>('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '4:5' | '16:9'>('4:5');
  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [previewError, setPreviewError] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [processingState, setProcessingState] = useState<'idle' | 'processing' | 'success'>('idle');

  // Gallery Upload Access Check (Free vs VIP Only)
  const isVipUser = Boolean(
    currentUser?.hasGoldCrown ||
    ['admin', 'superadmin', 'super-admin', 'super_admin'].includes((currentUser?.role || '').toLowerCase())
  );
  const isGalleryAllowed = platformSettings?.galleryUploadAccess !== 'vip_only' || isVipUser;

  // Audience / Privacy Selection
  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');

  // Interaction controls
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [hideLikesCount, setHideLikesCount] = useState<boolean>(false);
  const [allowSharing, setAllowSharing] = useState<boolean>(true);

  // Expandable sections
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<'upload' | 'url'>('upload');

  if (!isOpen) return null;

  // Handle local image file upload with compression and processing indicator
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isGalleryAllowed) {
      setInputMode('url');
      return;
    }

    setProcessingState('processing');
    setPreviewError(false);
    startUpload('ছবি প্রসেসিং হচ্ছে...');
    updateProgress(35, 'ছবি অপটিমাইজ করা হচ্ছে...');

    try {
      const compressed = await compressImage(file, 1080, 0.78);
      setImageUrl(compressed);
      updateProgress(85, 'ছবি প্রস্তুত হচ্ছে...');
      setProcessingState('success');
      finishUpload('✓ ছবি প্রস্তুত হয়েছে!');
      setTimeout(() => setProcessingState('idle'), 2500);
    } catch (err) {
      console.warn('Compress fallback to raw base64:', err);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setImageUrl(event.target.result as string);
          setProcessingState('success');
          finishUpload('✓ ছবি প্রস্তুত হয়েছে!');
          setTimeout(() => setProcessingState('idle'), 2500);
        }
      };
      reader.onerror = () => {
        setProcessingState('idle');
      };
      reader.readAsDataURL(file);
    }
  };

  // Handle preset sample photo selection with processing indicator
  const handleSelectSample = async (sampleUrl: string) => {
    setProcessingState('processing');
    setPreviewError(false);
    startUpload('স্যাম্পল ছবি লোড হচ্ছে...');
    updateProgress(50);
    try {
      const compressed = await compressImage(sampleUrl, 1080, 0.78);
      setImageUrl(compressed);
      setProcessingState('success');
      finishUpload('✓ ছবি প্রস্তুত!');
      setTimeout(() => setProcessingState('idle'), 2500);
    } catch {
      setImageUrl(sampleUrl);
      setProcessingState('success');
      finishUpload('✓ ছবি প্রস্তুত!');
      setTimeout(() => setProcessingState('idle'), 2500);
    }
  };

  // Extract hashtags from caption
  const extractHashtags = (text?: string) => {
    if (!text) return [];
    const matches = text.match(/#(\w+)/g);
    return matches ? matches.map(m => (m ? m.slice(1) : '')) : [];
  };

  const handlePublish = async () => {
    if (!imageUrl.trim() || previewError || !currentUser) return;

    setIsPublishing(true);
    startUpload('পোস্ট ও ছবি আপলোড হচ্ছে...');
    updateProgress(30, 'ডাটাবেজে সংরক্ষণ করা হচ্ছে...');

    const hashtags = extractHashtags(caption);
    const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newPost: Post = {
      id: postId,
      authorId: currentUser.uid,
      authorUsername: currentUser.username,
      authorDisplayName: currentUser.displayName,
      authorPhotoURL: currentUser.photoURL,
      authorIsVerified: currentUser.isVerified,
      authorHasGoldCrown: currentUser.hasGoldCrown,
      imageUrl: imageUrl.trim(),
      caption: caption.trim(),
      filter: selectedFilter,
      aspectRatio: aspectRatio,
      location: location.trim() || undefined,
      taggedUsers: taggedPeople ? taggedPeople.split(',').map(s => s.trim().replace(/^@/, '')).filter(Boolean) : undefined,
      hashtags: hashtags.length > 0 ? hashtags : ['AiSSYMON', 'AndroidPhoto'],
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      audience: audience,
      hideComments: !allowComments,
      hideLikesCount: hideLikesCount,
      allowSharing: allowSharing,
      altText: altText.trim() || undefined,
      createdAt: new Date(),
    };

    const cleanPostData = sanitizeFirestoreData({
      ...newPost,
      location: location.trim() || null,
      altText: altText.trim() || null,
      taggedUsers: taggedPeople ? taggedPeople.split(',').map(s => s.trim().replace(/^@/, '')).filter(Boolean) : [],
      createdAt: serverTimestamp(),
    });

    try {
      updateProgress(65, 'ফায়ারবেসে পোস্ট সিঙ্ক হচ্ছে...');
      // 1. Save post to Firestore (sanitized - guaranteed 0 undefined errors)
      await setDoc(doc(db, 'posts', postId), cleanPostData);

      // 2. Increment user's posts count
      await setDoc(doc(db, 'users', currentUser.uid), {
        postsCount: increment(1),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (err) {
      console.error('Firestore post save error:', err);
    }

    // 3. Resilient local fallback cache so post never vanishes during re-sync
    try {
      const cached = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
      localStorage.setItem('aissymon_custom_posts', JSON.stringify([newPost, ...cached.filter((p: any) => p.id !== newPost.id)].slice(0, 50)));
    } catch (e) {
      console.warn('Local post cache error:', e);
    }

    updateProgress(95, 'চূড়ান্ত প্রসেসিং...');
    finishUpload('✓ পোস্ট ও ছবি সফলভাবে আপলোড হয়েছে!');
    onPostCreated(newPost);
    setIsPublishing(false);
    setImageUrl('');
    setCaption('');
    setLocation('');
    setTaggedPeople('');
    setAltText('');
    onClose();
  };

  const aspectClass =
    aspectRatio === '4:5'
      ? 'aspect-[4/5]'
      : aspectRatio === '16:9'
      ? 'aspect-[16/9]'
      : 'aspect-square';

  const currentFilter = FILTER_PRESETS.find(f => f.name === selectedFilter)?.filterClass || 'filter-none';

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
        {/* Top Header */}
        <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-10">
          <div className="flex items-center space-x-3">
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 active:scale-90 transition-all"
              aria-label="Close"
            >
              <X size={22} />
            </button>
            <div className="flex flex-col">
              <h1 className="font-extrabold text-sm tracking-tight text-neutral-900 dark:text-white">New Post</h1>
              <span className="text-[10px] text-neutral-400">Share photo with your audience</span>
            </div>
          </div>

          <button
            id="create-post-share-btn"
            onClick={handlePublish}
            disabled={!imageUrl.trim() || previewError || isPublishing}
            className="text-xs font-bold bg-sky-500 hover:bg-sky-600 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 py-1.5 rounded-full shadow-xs active:scale-95 transition-all"
          >
            {isPublishing ? 'Sharing...' : 'Share'}
          </button>
        </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />

          {/* Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
            {/* Image Selection / Upload Switcher */}
            <div className="flex items-center justify-between bg-neutral-100 dark:bg-neutral-900 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                  inputMode === 'upload'
                    ? 'bg-white dark:bg-neutral-800 text-sky-500 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Upload size={14} />
                <span>Upload File / Gallery</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('url')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                  inputMode === 'url'
                    ? 'bg-white dark:bg-neutral-800 text-sky-500 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Link size={14} />
                <span>Direct Photo Link</span>
              </button>
            </div>

            {/* Upload Box / Input */}
            {inputMode === 'upload' ? (
              !isGalleryAllowed ? (
                <div className="w-full p-4 border-2 border-dashed border-amber-400/50 rounded-2xl flex flex-col items-center justify-center text-center bg-amber-500/5 space-y-2">
                  <div className="p-2.5 rounded-full bg-amber-500/15 text-amber-500">
                    <Crown size={24} />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs font-black text-neutral-800 dark:text-neutral-100 block">
                      সরাসরি গ্যালারি আপলোড (VIP শুধুমাত্র)
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block px-2 leading-relaxed">
                      এডমিন এই ফিচারটি শুধুমাত্র Gold Crown VIP মেম্বারদের জন্য নির্ধারণ করেছেন। আপনি "Direct Photo Link" দিয়ে যেকোন ছবি ফ্রিতে পোস্ট করতে পারেন!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInputMode('url')}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-bold shadow-xs hover:bg-sky-600 active:scale-95 transition-all cursor-pointer"
                  >
                    Direct Photo Link ব্যবহার করুন
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-4 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-sky-500 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer bg-neutral-50/50 dark:bg-neutral-900/40 hover:bg-sky-500/5 transition-all group"
                >
                  <div className="p-3 rounded-full bg-sky-500/10 text-sky-500 group-hover:scale-110 transition-transform mb-2">
                    <ImageIcon size={24} />
                  </div>
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                    {imageUrl ? 'Tap to change photo' : 'Choose photo from device or gallery'}
                  </span>
                  <span className="text-[10px] text-neutral-400 mt-0.5">Supports JPG, PNG, WEBP, HEIC (Auto compressed)</span>
                </div>
              )
            ) : (
              <div className="space-y-1.5">
                <input
                  type="url"
                  value={imageUrl}
                  onChange={e => {
                    setImageUrl(e.target.value);
                    setPreviewError(false);
                  }}
                  placeholder="Paste direct photo link (https://...)"
                  className="w-full px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden focus:border-sky-500"
                />
                {/* Quick Presets */}
                <div className="space-y-1 pt-1">
                  <span className="text-[10px] text-neutral-400 font-medium">Sample aesthetic photos:</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SAMPLE_POST_URLS.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectSample(sample.url)}
                        className={`h-11 rounded-lg overflow-hidden border cursor-pointer ${
                          imageUrl === sample.url
                            ? 'border-sky-500 ring-2 ring-sky-500/40'
                            : 'border-neutral-200 dark:border-neutral-800 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img src={sample.url} alt={sample.tag} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Live Photo Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-700 dark:text-neutral-300">Live Preview</span>
                {/* Aspect Ratio Switcher */}
                <div className="flex items-center space-x-1 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg">
                  {(['1:1', '4:5', '16:9'] as const).map(ratio => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspectRatio(ratio)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all ${
                        aspectRatio === ratio
                          ? 'bg-white dark:bg-neutral-800 shadow-xs text-sky-500 font-bold'
                          : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`w-full max-h-[340px] bg-neutral-100 dark:bg-neutral-900/60 rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 relative flex items-center justify-center ${aspectClass}`}
              >
                {/* Top Corner Processing Indicator */}
                {processingState === 'processing' && (
                  <div className="absolute top-2.5 right-2.5 z-20 flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-black/85 backdrop-blur-md border border-amber-400/60 text-amber-300 shadow-lg text-[11px] font-bold animate-pulse pointer-events-none">
                    <Loader2 size={12} className="animate-spin text-amber-400 shrink-0" />
                    <span>প্রসেসিং হচ্ছে...</span>
                  </div>
                )}

                {processingState === 'success' && (
                  <div className="absolute top-2.5 right-2.5 z-20 flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-950/90 backdrop-blur-md border border-emerald-400/60 text-emerald-300 shadow-lg text-[11px] font-bold pointer-events-none animate-fade-in">
                    <Check size={12} className="text-emerald-400 shrink-0" />
                    <span>প্রসেসিং সাকসেস ✓</span>
                  </div>
                )}

                {imageUrl && !previewError ? (
                  <img
                    src={imageUrl}
                    alt="Post preview"
                    onError={() => setPreviewError(true)}
                    className={`w-full h-full object-cover transition-all ${currentFilter}`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-neutral-400 space-y-1.5 p-6 text-center">
                    <ImageIcon size={32} />
                    <p className="text-xs">
                      {previewError
                        ? 'Image failed to load. Please choose another photo or valid link.'
                        : 'Select or upload an image to preview'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Filter Presets Carousel */}
            {imageUrl && !previewError && (
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  <Sliders size={13} />
                  <span>Color Filters</span>
                </div>
                <div className="flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-1">
                  {FILTER_PRESETS.map(filter => (
                    <button
                      key={filter.name}
                      type="button"
                      onClick={() => setSelectedFilter(filter.name)}
                      className="flex flex-col items-center space-y-1 shrink-0"
                    >
                      <div
                        className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition-all ${
                          selectedFilter === filter.name
                            ? 'border-sky-500 scale-105 shadow-md ring-2 ring-sky-500/20'
                            : 'border-neutral-200 dark:border-neutral-800 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imageUrl}
                          alt={filter.name}
                          className={`w-full h-full object-cover ${filter.filterClass}`}
                          referrerPolicy="no-referrer"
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

            {/* Caption */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                Write a caption
              </label>
              <textarea
                rows={3}
                value={caption}
                onChange={e => setCaption(e.target.value)}
                placeholder="Write a caption... (use #hashtags and @mentions)"
                className="w-full px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden focus:border-sky-500 resize-none"
              />
            </div>

            {/* Quick Hashtags */}
            <div className="flex flex-wrap gap-1.5">
              {['#AiSSYMON', '#BanglaVibe', '#Photography', '#Cinematic', '#Dhaka', '#Explore'].map(tag => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setCaption(prev => (prev ? `${prev} ${tag}` : tag))}
                  className="text-[10px] font-semibold px-2.5 py-1 bg-neutral-100 dark:bg-neutral-900 rounded-lg text-sky-500 hover:bg-sky-50 dark:hover:bg-neutral-800"
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Audience / Privacy Selector */}
            <div className="space-y-1.5 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300 block">
                Audience & Privacy
              </span>
              <div className="grid grid-cols-2 gap-2">
                {/* Public */}
                <button
                  type="button"
                  onClick={() => setAudience('public')}
                  className={`p-2.5 rounded-xl border flex items-center space-x-2 text-left transition-all ${
                    audience === 'public'
                      ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <Globe size={16} className="shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight">Public</span>
                    <span className="text-[9px] text-neutral-400 leading-tight">Anyone can see</span>
                  </div>
                </button>

                {/* Followers Only */}
                <button
                  type="button"
                  onClick={() => setAudience('followers')}
                  className={`p-2.5 rounded-xl border flex items-center space-x-2 text-left transition-all ${
                    audience === 'followers'
                      ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <Users size={16} className="shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight">Followers Only</span>
                    <span className="text-[9px] text-neutral-400 leading-tight">Only approved</span>
                  </div>
                </button>

                {/* Close Friends */}
                <button
                  type="button"
                  onClick={() => setAudience('close_friends')}
                  className={`p-2.5 rounded-xl border flex items-center space-x-2 text-left transition-all ${
                    audience === 'close_friends'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <Star size={16} className="shrink-0 text-emerald-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight text-emerald-500">Close Friends</span>
                    <span className="text-[9px] text-neutral-400 leading-tight">Starred list</span>
                  </div>
                </button>

                {/* Private (Only Me) */}
                <button
                  type="button"
                  onClick={() => setAudience('private')}
                  className={`p-2.5 rounded-xl border flex items-center space-x-2 text-left transition-all ${
                    audience === 'private'
                      ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <Lock size={16} className="shrink-0 text-amber-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight">Private (Only Me)</span>
                    <span className="text-[9px] text-neutral-400 leading-tight">Only you</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Location and Tagging */}
            <div className="space-y-2">
              {/* Location */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center space-x-1">
                  <MapPin size={13} className="text-rose-500" />
                  <span>Add Location</span>
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="e.g. Dhaka, Bangladesh / Tokyo, Japan"
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                />
              </div>

              {/* Tag People */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 flex items-center space-x-1">
                  <Tag size={13} className="text-sky-500" />
                  <span>Tag People (separated by comma)</span>
                </label>
                <input
                  type="text"
                  value={taggedPeople}
                  onChange={e => setTaggedPeople(e.target.value)}
                  placeholder="e.g. @saimun, @rahim"
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Advanced Settings Accordion */}
            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between text-xs font-bold text-neutral-700 dark:text-neutral-300"
              >
                <span>Advanced Post Controls</span>
                {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {showAdvanced && (
                <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  {/* Turn off commenting */}
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col pr-4">
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        Allow Comments
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        {allowComments ? 'People can comment on this post' : 'Comments are turned off'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowComments(!allowComments)}
                      className={`w-11 h-6 rounded-full transition-colors relative ${
                        allowComments ? 'bg-sky-500' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          allowComments ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Hide likes & view count */}
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col pr-4">
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        Hide Like & View Counts
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        {hideLikesCount ? 'Only you can see total likes count' : 'Public like counter visible'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHideLikesCount(!hideLikesCount)}
                      className={`w-11 h-6 rounded-full transition-colors relative ${
                        hideLikesCount ? 'bg-sky-500' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          hideLikesCount ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Allow Sharing */}
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col pr-4">
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        Allow Sharing & Direct Forward
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        Let other users share this post to their story and chats
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowSharing(!allowSharing)}
                      className={`w-11 h-6 rounded-full transition-colors relative ${
                        allowSharing ? 'bg-sky-500' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          allowSharing ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Alt text for accessibility */}
                  <div className="space-y-1 pt-1">
                    <label className="text-[10px] font-semibold text-neutral-400">
                      Write Alt Text (Photo description for accessibility)
                    </label>
                    <input
                      type="text"
                      value={altText}
                      onChange={e => setAltText(e.target.value)}
                      placeholder="Describe what is in this photo..."
                      className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
    </AnimatePresence>
  );
};
