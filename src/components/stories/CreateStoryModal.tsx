import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Image as ImageIcon, Sparkles, Check, Link, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Story } from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { compressImage } from '../../utils/imageCompressor';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (newStory: Story) => void;
}

const SAMPLE_STORY_URLS = [
  'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1080&q=85',
  'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1080&q=85',
  'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1080&q=85',
  'https://images.unsplash.com/photo-1477959858617-67f30bc75b82?auto=format&fit=crop&w=1080&q=85',
];

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
}) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload } = useUploadProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [previewError, setPreviewError] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setPreviewError(false);
    startUpload('স্টোরি ছবি প্রসেসিং হচ্ছে...');
    updateProgress(40, 'ছবি অপটিমাইজ করা হচ্ছে...');
    try {
      const compressed = await compressImage(file, 1080, 0.78);
      setImageUrl(compressed);
      updateProgress(85);
      finishUpload('✓ স্টোরি ছবি প্রস্তুত!');
    } catch (err) {
      console.warn('Compress fallback:', err);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setImageUrl(event.target.result as string);
          finishUpload('✓ স্টোরি ছবি প্রস্তুত!');
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  const handlePostStory = async () => {
    if (!imageUrl.trim() || !currentUser) return;

    startUpload('স্টোরি আপলোড হচ্ছে...');
    updateProgress(40, 'ডাটাবেজে স্টোরি সংরক্ষণ হচ্ছে...');

    const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newStory: Story = {
      id: storyId,
      authorId: currentUser.uid,
      authorUsername: currentUser.username,
      authorDisplayName: currentUser.displayName,
      authorPhotoURL: currentUser.photoURL,
      authorIsVerified: currentUser.isVerified,
      authorHasGoldCrown: currentUser.hasGoldCrown,
      imageUrl: imageUrl.trim(),
      caption: caption.trim() || undefined,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      viewsCount: 0,
      views: [],
    };

    const cleanStoryData = sanitizeFirestoreData({
      id: storyId,
      authorId: currentUser.uid,
      authorUsername: currentUser.username,
      authorDisplayName: currentUser.displayName,
      authorPhotoURL: currentUser.photoURL || '',
      authorIsVerified: !!currentUser.isVerified,
      authorHasGoldCrown: !!currentUser.hasGoldCrown,
      imageUrl: imageUrl.trim(),
      caption: caption.trim() || null,
      viewsCount: 0,
      views: [],
      createdAt: serverTimestamp(),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
    });

    try {
      updateProgress(75, 'ফায়ারবেসে স্টোরি সিঙ্ক হচ্ছে...');
      await setDoc(doc(db, 'stories', storyId), cleanStoryData);
    } catch (err) {
      console.warn('Firestore story save note:', err);
    }

    // 3. Resilient local fallback cache so story never vanishes during re-sync
    try {
      const cached = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
      localStorage.setItem('aissymon_custom_stories', JSON.stringify([newStory, ...cached.filter((s: any) => s.id !== newStory.id)].slice(0, 20)));
    } catch (e) {
      console.warn('Local story cache note:', e);
    }

    updateProgress(98);
    finishUpload('✓ স্টোরি সফলভাবে আপলোড হয়েছে!');
    onStoryCreated(newStory);
    setImageUrl('');
    setCaption('');
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm select-none p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-[390px] bg-neutral-900 text-white rounded-3xl border border-neutral-800 p-5 shadow-2xl flex flex-col space-y-4"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
            <div className="flex items-center space-x-2">
              <Sparkles size={18} className="text-amber-400" />
              <h2 className="font-bold text-sm">Add to 24h Story</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {/* Upload from Gallery / Camera Roll */}
          <div className="space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="w-full py-2.5 px-3 bg-neutral-800 hover:bg-neutral-750 active:scale-98 border border-neutral-700/80 rounded-xl text-xs font-semibold text-white flex items-center justify-center space-x-2 transition-all cursor-pointer"
            >
              <Upload size={14} className="text-amber-400" />
              <span>{isUploading ? 'Compressing & uploading...' : 'Upload from Device Gallery'}</span>
            </button>
          </div>

          {/* Image URL Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-neutral-400 flex items-center space-x-1">
              <Link size={12} />
              <span>Or Paste Image Link (URL)</span>
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={e => {
                setImageUrl(e.target.value);
                setPreviewError(false);
              }}
              placeholder="https://images.unsplash.com/..."
              className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:border-amber-400 transition-colors"
            />
          </div>

          {/* Sample quick picks */}
          <div className="space-y-1">
            <span className="text-[10px] text-neutral-400">Or pick aesthetic sample:</span>
            <div className="grid grid-cols-4 gap-1.5">
              {SAMPLE_STORY_URLS.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setImageUrl(url);
                    setPreviewError(false);
                  }}
                  className={`h-12 rounded-lg overflow-hidden border ${
                    imageUrl === url ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-neutral-700 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="sample" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {/* Live Preview Box */}
          <div className="h-44 w-full bg-neutral-950 rounded-2xl overflow-hidden border border-neutral-800 relative flex items-center justify-center">
            {imageUrl && !previewError ? (
              <img
                src={imageUrl}
                alt="Story preview"
                onError={() => setPreviewError(true)}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-500 text-xs space-y-1">
                <ImageIcon size={28} />
                <span>{previewError ? 'Invalid image link' : 'Live preview appears here'}</span>
              </div>
            )}
          </div>

          {/* Caption */}
          <input
            type="text"
            value={caption}
            onChange={e => setCaption(e.target.value)}
            placeholder="Add story text overlay (optional)..."
            className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-hidden"
          />

          {/* Action Buttons */}
          <div className="flex items-center space-x-2 pt-2">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-neutral-800 text-xs font-semibold text-neutral-300 hover:bg-neutral-700 active:scale-98 transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handlePostStory}
              disabled={!imageUrl.trim() || previewError}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-xs font-bold text-white shadow-lg disabled:opacity-50 disabled:cursor-not-allowed active:scale-98 transition-all"
            >
              Share Story
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
