import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Megaphone, Send, Sparkles, AlertTriangle, Info, PartyPopper } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

interface AdminAnnouncementsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdminAnnouncementsModal: React.FC<AdminAnnouncementsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { createAnnouncement } = useAdmin();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'info' | 'warning' | 'celebration' | 'update'>('celebration');
  const [targetAudience, setTargetAudience] = useState<'all' | 'verified' | 'gold_crown' | 'creators'>('all');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;

    setIsSubmitting(true);
    await createAnnouncement({
      title: title.trim(),
      message: message.trim(),
      type,
      targetAudience,
      active: true,
    });
    setIsSubmitting(false);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center space-x-2">
              <Megaphone size={18} className="text-amber-500" />
              <span className="font-bold text-sm">New Platform Announcement</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Announcement Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 👑 Welcome to Gold Crown Creator Season"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Announcement Message
              </label>
              <textarea
                required
                rows={3}
                placeholder="Write the detailed broadcast message for the platform..."
                value={message}
                onChange={e => setMessage(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs leading-relaxed focus:outline-hidden focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Type / Styling
                </label>
                <select
                  value={type}
                  onChange={e => setType(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="celebration">🎉 Celebration</option>
                  <option value="info">ℹ️ Information</option>
                  <option value="update">🚀 App Update</option>
                  <option value="warning">⚠️ Notice</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Audience
                </label>
                <select
                  value={targetAudience}
                  onChange={e => setTargetAudience(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="all">Everyone (Platform-Wide)</option>
                  <option value="gold_crown">👑 Gold Crown Users</option>
                  <option value="verified">Verified Badge Users</option>
                  <option value="creators">Active Creators</option>
                </select>
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !title.trim() || !message.trim()}
                className="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-md disabled:opacity-40 flex items-center justify-center space-x-1.5"
              >
                <Send size={13} />
                <span>{isSubmitting ? 'Broadcasting...' : 'Broadcast'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
