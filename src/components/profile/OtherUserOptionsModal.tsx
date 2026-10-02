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
  const { currentUser, blockUser, unblockUser } = useAuth();
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isRestricted, setIsRestricted] = useState(false);

  if (!isOpen || !targetUser) return null;

  const isBlocked = (currentUser?.blockedUsers || []).includes(targetUser.uid);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2000);
  };

  const handleCopyProfileUrl = () => {
    const url = `${window.location.origin}/#@${targetUser.username}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url);
    }
    setCopied(true);
    showToast('Profile link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/#@${targetUser.username}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${targetUser.displayName} (@${targetUser.username}) on AiS SYMON`,
          text: `Check out ${targetUser.displayName}'s profile on AiS SYMON!`,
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

  const handleToggleMute = () => {
    setIsMuted(!isMuted);
    showToast(isMuted ? `Unmuted @${targetUser.username}` : `Muted posts & stories from @${targetUser.username}`);
    setTimeout(onClose, 800);
  };

  const handleToggleRestrict = () => {
    setIsRestricted(!isRestricted);
    showToast(isRestricted ? `Unrestricted @${targetUser.username}` : `Restricted @${targetUser.username}`);
    setTimeout(onClose, 800);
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
          className="w-full max-w-[420px] bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden p-4 space-y-2 relative"
        >
          {/* Header pill indicator */}
          <div className="w-10 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-1" />

          {/* Toast */}
          {toastMsg && (
            <div className="absolute top-3 inset-x-6 z-10 px-3 py-1.5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-lg flex items-center justify-center space-x-1.5 animate-fade-in">
              <Check size={14} className="text-emerald-400 dark:text-emerald-600" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* User Info Line */}
          <div className="text-center py-1">
            <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400">
              Options for @{targetUser.username}
            </span>
          </div>

          <div className="space-y-1 divide-y divide-neutral-100 dark:divide-neutral-800">
            {/* Direct Message */}
            <div className="pt-1">
              <button
                onClick={() => {
                  onClose();
                  onDirectMessage(targetUser);
                }}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span>Send Direct Message</span>
                <MessageCircle size={17} className="text-sky-500" />
              </button>
            </div>

            {/* Share Profile */}
            <div className="pt-1">
              <button
                onClick={handleShare}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span>Share this Profile</span>
                <Share2 size={17} />
              </button>
            </div>

            {/* Copy Profile URL */}
            <div className="pt-1">
              <button
                onClick={handleCopyProfileUrl}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span>{copied ? 'Link Copied!' : 'Copy Profile URL'}</span>
                {copied ? <Check size={17} className="text-emerald-500" /> : <Link2 size={17} />}
              </button>
            </div>

            {/* Mute */}
            <div className="pt-1">
              <button
                onClick={handleToggleMute}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span>{isMuted ? `Unmute @${targetUser.username}` : `Mute @${targetUser.username}`}</span>
                <BellOff size={17} className={isMuted ? 'text-amber-500' : ''} />
              </button>
            </div>

            {/* Restrict */}
            <div className="pt-1">
              <button
                onClick={handleToggleRestrict}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span>{isRestricted ? `Unrestrict @${targetUser.username}` : `Restrict @${targetUser.username}`}</span>
                <ShieldAlert size={17} className={isRestricted ? 'text-amber-500' : ''} />
              </button>
            </div>

            {/* Block User */}
            <div className="pt-1">
              <button
                onClick={handleToggleBlock}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <span>{isBlocked ? `Unblock @${targetUser.username}` : `Block @${targetUser.username}`}</span>
                <Ban size={17} />
              </button>
            </div>

            {/* Report Account */}
            <div className="pt-1">
              <button
                onClick={() => {
                  onClose();
                  onReport(targetUser);
                }}
                className="w-full py-3 px-3 rounded-xl flex items-center justify-between text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <span>Report Account</span>
                <Flag size={17} />
              </button>
            </div>
          </div>

          {/* Cancel */}
          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-98 transition-all cursor-pointer mt-1"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
