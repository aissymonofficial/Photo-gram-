import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Archive, Calendar, Eye, Image as ImageIcon } from 'lucide-react';

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({ isOpen, onClose }) => {
  const [archiveType, setArchiveType] = useState<'stories' | 'posts'>('stories');

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Archive size={18} className="text-neutral-700 dark:text-neutral-200" />
              <h2 className="font-bold text-base">Archive</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          {/* Toggle Type */}
          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
            <button
              onClick={() => setArchiveType('stories')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                archiveType === 'stories'
                  ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Stories Archive
            </button>
            <button
              onClick={() => setArchiveType('posts')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                archiveType === 'posts'
                  ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Posts Archive
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Only you can see the items in your archive.
          </p>

          <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-400 space-y-2">
            <div className="w-12 h-12 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center">
              <Calendar size={20} className="text-neutral-400" />
            </div>
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              No archived {archiveType}
            </span>
            <span className="text-[11px] text-neutral-400 max-w-xs">
              When you archive {archiveType}, they will be saved privately here.
            </span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
