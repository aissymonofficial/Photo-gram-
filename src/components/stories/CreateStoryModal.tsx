import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Image as ImageIcon, Sparkles, Check, Link } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Story } from '../../types';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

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
  const [imageUrl, setImageUrl] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [previewError, setPreviewError] = useState<boolean>(false);

  if (!isOpen) return null;

  const handlePostStory = async () => {
    if (!imageUrl.trim() || !currentUser) return;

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

    try {
      await setDoc(doc(db, 'stories', storyId), {
        ...newStory,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore story save error:', err);
    }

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

          {/* Image URL Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-neutral-400 flex items-center space-x-1">
              <Link size={12} />
              <span>Image URL / Link (Direct image link)</span>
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
