import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Flag, 
  Ban, 
  ShieldAlert, 
  Link2, 
  Share2, 
  MessageCircle, 
  BellOff, 
  Check, 
  X 
} from 'lucide-react';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';

interface OtherUserOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: UserProfile;
  onReport: (user: UserProfile) => void;
  onDirectMessage: (user: UserProfile) => void;
}

export const OtherUserOptionsModal: React.FC<OtherUserOptionsModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  onReport,
  onDirectMessage,
}) => {
  const {
    currentUser,
    blockUser,
    unblockUser,
    restrictUser,
    unrestrictUser,
    muteUser,
    unmuteUser,
  } = useAuth();
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  if (!isOpen || !targetUser || targetUser.uid === currentUser?.uid) return null;

  const isBlocked = (currentUser?.blockedUsers || []).includes(targetUser.uid);
  const isMuted = (currentUser?.mutedUsers || []).includes(targetUser.uid);
  const isRestricted = (currentUser?.restrictedUsers || []).includes(targetUser.uid);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2000);
  };

  const handleCopyProfileUrl = async () => {
    const url = `${window.location.origin}/#@${targetUser.username}`;
    await copyToClipboardSafe(url);
    setCopied(true);
    showToast('Profile link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/#@${targetUser.username}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${targetUser.displayName} (@${targetUser.username}) on Social City`,
          text: `Check out ${targetUser.displayName}'s profile on Social City!`,
          url,
        });
        return;
      } catch {}
    }
    handleCopyProfileUrl();
  };

  const handleToggleBlock = async () => {
    try {
      if (isBlocked) {
        await unblockUser(targetUser.uid);
        showToast(`Unblocked @${targetUser.username}`);
      } else {
        await blockUser(targetUser.uid);
        showToast(`Blocked @${targetUser.username}`);
      }
      setTimeout(onClose, 800);
    } catch {
      showToast('Action could not be completed');
    }
  };

  const handleToggleMute = async () => {
    try {
      if (isMuted) {
        await unmuteUser(targetUser.uid);
        showToast(`Unmuted @${targetUser.username}`);
      } else {
        await muteUser(targetUser.uid);
        showToast(`Muted posts & stories from @${targetUser.username}`);
      }
      setTimeout(onClose, 800);
    } catch {
      showToast('Action could not be completed');
    }
  };

  const handleToggleRestrict = async () => {
    try {
      if (isRestricted) {
        await unrestrictUser(targetUser.uid);
        showToast(`Unrestricted @${targetUser.username}`);
      } else {
        await restrictUser(targetUser.uid);
        showToast(`Restricted @${targetUser.username}`);
      }
      setTimeout(onClose, 800);
    } catch {
      showToast('Action could not be completed');
    }
  };

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs select-none"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          onClick={e => e.stopPropagation()}
          className="w-full max-w-[420px] bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden p-4 space-y-3 relative"
        >
          {/* Header grab pill */}
          <div className="w-10 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-1 shrink-0" />

          {/* Toast */}
          {toastMsg && (
            <div className="absolute top-3 inset-x-6 z-20 px-3 py-1.5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-lg flex items-center justify-center space-x-1.5 animate-fade-in">
              <Check size={14} className="text-emerald-400 dark:text-emerald-600" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Target User Mini Card */}
          <div className="flex items-center space-x-3 p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/60">
            <Avatar
              src={targetUser.photoURL}
              alt={targetUser.username}
              size="sm"
              hasGoldCrown={targetUser.hasGoldCrown}
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center space-x-1">
                <span className="font-bold text-xs truncate">
                  {targetUser.displayName || targetUser.username}
                </span>
                {targetUser.isVerified && <VerifiedBadge size={12} />}
                {targetUser.hasGoldCrown && <GoldCrownBadge size={12} />}
              </div>
              <span className="text-[10px] text-neutral-400 truncate">
                @{targetUser.username}
              </span>
            </div>
          </div>

          {/* 1. Quick Action Grid (DM, Share, Copy Link) */}
          <div className="grid grid-cols-3 gap-2 bg-neutral-50 dark:bg-neutral-800/60 p-2 rounded-2xl border border-neutral-200/70 dark:border-neutral-700/60">
            {/* Send DM */}
            <button
              onClick={() => {
                onClose();
                onDirectMessage(targetUser);
              }}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                <MessageCircle size={16} />
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-700 dark:text-neutral-300">
                Message
              </span>
            </button>

            {/* Share Profile */}
            <button
              onClick={handleShare}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-700/70 text-neutral-700 dark:text-neutral-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Share2 size={16} />
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-700 dark:text-neutral-300">
                Share
              </span>
            </button>

            {/* Copy Profile Link */}
            <button
              onClick={handleCopyProfileUrl}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-700/70 text-neutral-700 dark:text-neutral-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                {copied ? <Check size={16} className="text-emerald-500" /> : <Link2 size={16} />}
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-700 dark:text-neutral-300">
                {copied ? 'Copied' : 'Copy link'}
              </span>
            </button>
          </div>

          {/* 2. Interaction & Moderation Card */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl overflow-hidden divide-y divide-neutral-200/70 dark:divide-neutral-700/60 border border-neutral-200/70 dark:border-neutral-700/60">
            {/* Mute */}
            <button
              onClick={handleToggleMute}
              className="w-full py-2.5 px-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <BellOff size={16} className={isMuted ? 'text-amber-500' : 'text-neutral-400'} />
                <span>{isMuted ? `Unmute @${targetUser.username}` : `Mute @${targetUser.username}`}</span>
              </div>
            </button>

            {/* Restrict */}
            <button
              onClick={handleToggleRestrict}
              className="w-full py-2.5 px-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <ShieldAlert size={16} className={isRestricted ? 'text-amber-500' : 'text-neutral-400'} />
                <span>{isRestricted ? `Unrestrict @${targetUser.username}` : `Restrict @${targetUser.username}`}</span>
              </div>
            </button>
          </div>

          {/* 3. Safety & Report Card */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl overflow-hidden divide-y divide-neutral-200/70 dark:divide-neutral-700/60 border border-neutral-200/70 dark:border-neutral-700/60">
            {/* Block User */}
            <button
              onClick={handleToggleBlock}
              className="w-full py-2.5 px-3.5 flex items-center justify-between text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <Ban size={16} />
                <span>{isBlocked ? `Unblock @${targetUser.username}` : `Block @${targetUser.username}`}</span>
              </div>
            </button>

            {/* Report Account */}
            <button
              onClick={() => {
                onClose();
                onReport(targetUser);
              }}
              className="w-full py-2.5 px-3.5 flex items-center justify-between text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <Flag size={16} />
                <span>Report account</span>
              </div>
            </button>
          </div>

          {/* Cancel button */}
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-98 transition-all cursor-pointer"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
