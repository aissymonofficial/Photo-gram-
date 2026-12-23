import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Footprints, EyeOff, Check, UserPlus, Trash2, Lock } from 'lucide-react';
import { ProfileVisitor } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import { useBackHandler } from '../../utils/backStack';
import { db } from '../../firebase/config';
import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface ProfileVisitorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  visitors: ProfileVisitor[];
  onViewProfile: (userId: string) => void;
}

const formatRelativeVisit = (val: any): string => {
  const date = parseFirestoreDate(val, Date.now());
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString();
};

export const ProfileVisitorsModal: React.FC<ProfileVisitorsModalProps> = ({
  isOpen,
  onClose,
  visitors,
  onViewProfile,
}) => {
  const {
    currentUser,
    allAccounts,
    usersSynced,
    followingIds,
    toggleFollow,
    isMandatoryAdminFollow,
    updateUserProfile,
  } = useAuth();
  const [clearing, setClearing] = React.useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);
  const [clearError, setClearError] = React.useState<string | null>(null);
  const [, setTimeTick] = React.useState(0);

  useBackHandler(isOpen, onClose);

  React.useEffect(() => {
    if (!isOpen) return;
    const t = window.setInterval(() => setTimeTick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, [isOpen]);

  if (!isOpen || !currentUser) return null;

  const isHistoryEnabled =
    currentUser.preferences?.privacy?.profileViewHistory !== false;

  const validVisitorList = visitors.filter((v) => {
    if (!v?.visitorId || v.visitorId === currentUser.uid) return false;
    if (usersSynced && allAccounts.length > 0) {
      return allAccounts.some((u) => u.uid === v.visitorId);
    }
    return true;
  });

  const handleToggleHistory = async () => {
    const nextVal = !isHistoryEnabled;
    try {
      await updateUserProfile({
        preferences: {
          ...(currentUser.preferences || {}),
          privacy: {
            ...(currentUser.preferences?.privacy || {}),
            profileViewHistory: nextVal,
          },
        },
      });
    } catch (err) {
      console.warn('Profile view history preference update failed:', err);
    }
  };

  const handleClearVisitors = async () => {
    if (clearing || validVisitorList.length === 0) return;
    setClearing(true);
    setClearError(null);
    try {
      const snap = await getDocs(
        collection(db, 'users', currentUser.uid, 'profileVisitors')
      );
      await Promise.all(
        snap.docs.map((d) =>
          deleteDoc(doc(db, 'users', currentUser.uid, 'profileVisitors', d.id))
        )
      );
    } catch (err) {
      console.warn('Clear profile visitors failed:', err);
      setClearError('ভিজিটর তালিকা মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
      setTimeout(() => setClearError(null), 3500);
    } finally {
      setClearing(false);
      setConfirmClearOpen(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs select-none"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.9 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full md:max-w-md bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white rounded-t-3xl md:rounded-3xl border-t md:border border-neutral-200 dark:border-neutral-800 max-h-[82dvh] flex flex-col shadow-2xl overflow-hidden"
        >
          {/* Drag Handle & Header */}
          <div className="pt-2.5 px-4 pb-3 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
            <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-2.5" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center">
                  <Footprints size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold tracking-tight">
                    Profile views
                  </h2>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {isHistoryEnabled
                      ? `${validVisitorList.length} ${validVisitorList.length === 1 ? 'visitor' : 'visitors'} in recent activity`
                      : 'Profile view history is off'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {isHistoryEnabled && validVisitorList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    disabled={clearing}
                    className="min-w-[36px] min-h-[36px] px-2.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-500 hover:text-rose-500 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                    title="Clear visitor list"
                    aria-label="Clear visitor list"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center text-neutral-500 dark:text-neutral-400 cursor-pointer"
                  aria-label="Close"
                >
                  <X size={19} />
                </button>
              </div>
            </div>
          </div>

          {/* TikTok-Style Profile View History Toggle Banner */}
          <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-bold text-neutral-900 dark:text-white">
                Profile view history
              </p>
              <p className="text-[10.5px] text-neutral-500 dark:text-neutral-400 leading-snug">
                See who viewed your profile. Only you can see this list.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleHistory()}
              aria-pressed={isHistoryEnabled}
              aria-label="Toggle profile view history"
              className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
                isHistoryEnabled
                  ? 'bg-neutral-950 dark:bg-white justify-end'
                  : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full transition-transform ${
                  isHistoryEnabled
                    ? 'bg-white dark:bg-black'
                    : 'bg-white dark:bg-neutral-200'
                }`}
              />
            </button>
          </div>

          {/* Visitors List */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1.5">
            {clearError && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold">
                {clearError}
              </div>
            )}
            {!isHistoryEnabled ? (
              <div className="py-12 px-5 text-center space-y-2.5">
                <div className="w-12 h-12 mx-auto rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-500">
                  <EyeOff size={22} />
                </div>
                <p className="text-xs font-bold text-neutral-900 dark:text-white">
                  Profile view history is turned off
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto leading-relaxed">
                  Turn on Profile view history above to see who visited your profile. Other people will also see when you visit theirs.
                </p>
              </div>
            ) : validVisitorList.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-2.5">
                <div className="w-12 h-12 mx-auto rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-500">
                  <Footprints size={22} />
                </div>
                <p className="text-xs font-bold text-neutral-900 dark:text-white">
                  No profile visitors yet
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto leading-relaxed">
                  When signed-in users visit your profile, they will appear here automatically.
                </p>
              </div>
            ) : (
              validVisitorList.map((visitor) => {
                const liveAcc = allAccounts.find(
                  (u) => u.uid === visitor.visitorId
                );
                const username = liveAcc?.username || visitor.username;
                const displayName =
                  liveAcc?.displayName || visitor.displayName || username;
                const photoURL = liveAcc?.photoURL || visitor.photoURL;
                const isVerified = liveAcc?.isVerified ?? visitor.isVerified;
                const hasGoldCrown =
                  liveAcc?.hasGoldCrown ?? visitor.hasGoldCrown;
                const isFollowing = followingIds.includes(visitor.visitorId);
                const isMandatory = isMandatoryAdminFollow(visitor.visitorId);
                const isSelf = visitor.visitorId === currentUser.uid;
                const isBlocked = Boolean(
                  !isSelf &&
                    (currentUser.blockedUsers?.includes(visitor.visitorId) ||
                      liveAcc?.blockedUsers?.includes(currentUser.uid))
                );

                return (
                  <div
                    key={visitor.visitorId}
                    className="flex items-center justify-between p-2 rounded-2xl hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewProfile(visitor.visitorId);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Avatar
                        src={photoURL}
                        alt={username}
                        size="md"
                        hasGoldCrown={hasGoldCrown}
                        hologramRingStyle={liveAcc?.hologramRingStyle}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-bold truncate text-neutral-950 dark:text-white">
                            {displayName}
                          </span>
                          {isVerified && <VerifiedBadge size={12} />}
                          {hasGoldCrown && <GoldCrownBadge size={12} />}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <span className="truncate">@{username}</span>
                          <span>•</span>
                          <span className="shrink-0">
                            {formatRelativeVisit(visitor.visitedAt)}
                          </span>
                        </div>
                      </div>
                    </button>

                    {!isSelf && !isBlocked && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleFollow(visitor.visitorId).catch(() => {})
                        }
                        className={`ml-2 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all active:scale-95 cursor-pointer flex items-center gap-1 ${
                          isFollowing
                            ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                            : 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <Check size={12} />
                            <span>Following</span>
                            {isMandatory && <Lock size={10} className="opacity-70" />}
                          </>
                        ) : (
                          <>
                            <UserPlus size={12} />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </motion.div>
      </div>
      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="প্রোফাইল ভিজিটর তালিকা মুছে ফেলতে চান?"
        description="এটি আপনার সব সাম্প্রতিক প্রোফাইল ভিজিটরের তালিকা মুছে ফেলবে। পরে আর ফিরিয়ে আনা যাবে না।"
        confirmText="হ্যাঁ, মুছে ফেলুন"
        cancelText="বাতিল"
        loading={clearing}
        onConfirm={handleClearVisitors}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </AnimatePresence>
  );
};
