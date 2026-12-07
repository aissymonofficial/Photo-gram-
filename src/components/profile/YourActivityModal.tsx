import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Clock, 
  Heart, 
  MessageCircle, 
  Tag, 
  Trash2, 
  History, 
  Search, 
  Sparkles, 
  ChevronRight,
  BarChart3,
  Calendar
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface YourActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const YourActivityModal: React.FC<YourActivityModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const [selectedSubTab, setSelectedSubTab] = useState<string | null>(null);

  if (!isOpen || !currentUser) return null;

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
            <h2 className="font-bold text-base">Your activity</h2>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            One place to manage all of your activity, from time spent on Social City to likes, comments, and deleted media.
          </p>

          {/* Daily Time Spent Card */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl p-3.5 border border-neutral-200/70 dark:border-neutral-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Clock size={16} className="text-sky-500" />
                <span className="text-xs font-bold">Time Spent</span>
              </div>
              <span className="text-xs font-bold text-sky-500">42m daily avg</span>
            </div>

            <div className="flex items-end justify-between h-14 pt-2 px-1">
              {[
                { day: 'Mon', height: '40%' },
                { day: 'Tue', height: '65%' },
                { day: 'Wed', height: '50%' },
                { day: 'Thu', height: '80%' },
                { day: 'Fri', height: '95%' },
                { day: 'Sat', height: '70%' },
                { day: 'Sun', height: '35%' },
              ].map(item => (
                <div key={item.day} className="flex flex-col items-center space-y-1">
                  <div className="w-5 bg-neutral-200 dark:bg-neutral-700 rounded-t-md relative overflow-hidden h-9 flex items-end">
                    <div
                      className="w-full bg-sky-500 rounded-t-md transition-all"
                      style={{ height: item.height }}
                    />
                  </div>
                  <span className="text-[9px] text-neutral-400 font-semibold">{item.day}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Activity Sections */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <Heart size={18} className="text-rose-500" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Likes</span>
                  <span className="text-[10px] text-neutral-400">View posts & stories you&apos;ve liked</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <MessageCircle size={18} className="text-sky-500" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Comments</span>
                  <span className="text-[10px] text-neutral-400">Comments left on creators&apos; posts</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <Tag size={18} className="text-amber-500" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Tags & Mentions</span>
                  <span className="text-[10px] text-neutral-400">Photos & stories you are tagged in</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <History size={18} className="text-indigo-500" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Account history</span>
                  <span className="text-[10px] text-neutral-400">Changes made to your account since creation</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <Trash2 size={18} className="text-neutral-500" />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">Recently deleted</span>
                  <span className="text-[10px] text-neutral-400">Manage posts in 30-day recovery bin</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs font-bold transition-colors"
          >
            Close
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
