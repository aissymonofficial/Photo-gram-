import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Bell, 
  BellOff, 
  Moon, 
  Heart, 
  MessageCircle, 
  UserPlus, 
  AtSign, 
  Radio, 
  Sparkles, 
  Volume2, 
  VolumeX, 
  Vibrate, 
  CheckCheck, 
  Trash2, 
  SlidersHorizontal,
  Eye,
  Clock,
  ShieldAlert,
  Flame
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { safeLocalStorageSet } from '../../utils/safeStorage';
import { db } from '../../firebase/config';
import { collection, query, where, getDocs, writeBatch, doc } from 'firebase/firestore';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface ActivitySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentFilter: 'all' | 'follows' | 'likes' | 'comments';
  onSetFilter: (filter: 'all' | 'follows' | 'likes' | 'comments') => void;
}

export const ActivitySettingsModal: React.FC<ActivitySettingsModalProps> = ({
  isOpen,
  onClose,
  currentFilter,
  onSetFilter,
}) => {
  const { currentUser } = useAuth();

  // Notification Preferences State (Persisted in localStorage for instant reactive feedback)
  const [pauseAll, setPauseAll] = useState(() => {
    return localStorage.getItem('ais_pause_all_notifs') === 'true';
  });
  const [pauseDuration, setPauseDuration] = useState(() => {
    return localStorage.getItem('ais_pause_duration') || '1h';
  });
  
  const [quietMode, setQuietMode] = useState(() => {
    return localStorage.getItem('ais_quiet_mode') === 'true';
  });

  const [likesNotif, setLikesNotif] = useState<'everyone' | 'following' | 'off'>(() => {
    return (localStorage.getItem('ais_notif_likes') as any) || 'everyone';
  });

  const [commentsNotif, setCommentsNotif] = useState<'everyone' | 'following' | 'off'>(() => {
    return (localStorage.getItem('ais_notif_comments') as any) || 'everyone';
  });

  const [followsNotif, setFollowsNotif] = useState(() => localStorage.getItem('ais_notif_follows') !== 'false');
  const [tagsNotif, setTagsNotif] = useState(() => localStorage.getItem('ais_notif_tags') !== 'false');
  const [liveNotif, setLiveNotif] = useState(() => localStorage.getItem('ais_notif_live') !== 'false');
  const [milestonesNotif, setMilestonesNotif] = useState(() => localStorage.getItem('ais_notif_milestones') !== 'false');

  // Sound and Haptics
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('ais_notif_sound') !== 'false');
  const [soundTone, setSoundTone] = useState(() => localStorage.getItem('ais_notif_tone') || 'AiS Pulse');
  const [vibrateEnabled, setVibrateEnabled] = useState(() => localStorage.getItem('ais_notif_vibrate') !== 'false');
  const [showThumbnails, setShowThumbnails] = useState(() => localStorage.getItem('ais_notif_thumbnails') !== 'false');

  // Batch actions
  const [isClearing, setIsClearing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionIsError, setActionIsError] = useState(false);

  const handleTogglePause = (val: boolean) => {
    setPauseAll(val);
    safeLocalStorageSet('ais_pause_all_notifs', String(val));
    showMessage(val ? `All notifications paused for ${pauseDuration}` : 'Notifications resumed');
  };

  const handleToggleQuietMode = (val: boolean) => {
    setQuietMode(val);
    safeLocalStorageSet('ais_quiet_mode', String(val));
    showMessage(val ? 'Quiet Hours enabled (11 PM - 7 AM)' : 'Quiet Hours disabled');
  };

  const showMessage = (msg: string, isError = false) => {
    setActionIsError(isError);
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 2500);
  };

  // Mark all notifications as read
  const handleMarkAllRead = async () => {
    if (!currentUser?.uid) {
      showMessage('Please sign in first', true);
      return;
    }
    setIsClearing(true);
    try {
      const q = query(collection(db, 'notifications'), where('recipientId', '==', currentUser.uid));
      const snaps = await getDocs(q);
      if (!snaps.empty) {
        const batch = writeBatch(db);
        snaps.forEach(d => {
          batch.update(doc(db, 'notifications', d.id), { read: true, isRead: true });
        });
        await batch.commit();
      }
      showMessage('All activity marked as read');
    } catch (e) {
      console.warn(e);
      showMessage('Could not mark activity as read. Please try again.', true);
    } finally {
      setIsClearing(false);
    }
  };

  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  // Clear all notifications
  const handleClearAllHistory = async () => {
    if (!currentUser?.uid) {
      showMessage('Please sign in first', true);
      setConfirmClearHistory(false);
      return;
    }
    setIsClearing(true);
    try {
      const q = query(collection(db, 'notifications'), where('recipientId', '==', currentUser.uid));
      const snaps = await getDocs(q);
      if (!snaps.empty) {
        const batch = writeBatch(db);
        snaps.forEach(d => {
          batch.delete(doc(db, 'notifications', d.id));
        });
        await batch.commit();
      }
      showMessage('Activity feed cleared successfully');
    } catch (e) {
      console.warn(e);
      showMessage('Could not clear activity feed. Please try again.', true);
    } finally {
      setIsClearing(false);
      setConfirmClearHistory(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        {/* Right-Side Slide Drawer */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="relative w-full max-w-[340px] sm:max-w-[360px] h-full bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col z-10 shadow-2xl border-l border-neutral-200 dark:border-neutral-800"
        >
          {/* Header */}
          <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0 bg-white/90 dark:bg-neutral-950/90 backdrop-blur-md">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <Heart size={18} className="fill-rose-500" />
              </div>
              <div className="flex flex-col">
                <h1 className="font-extrabold text-sm tracking-tight">Activity & Alerts</h1>
                <span className="text-[10px] text-neutral-400">Notifications & Delivery</span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 active:scale-90 transition-all"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {/* Toast Notice */}
          <AnimatePresence>
            {actionMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`mx-3 mt-2 px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-lg ${
                  actionIsError
                    ? 'bg-rose-600 text-white'
                    : 'bg-neutral-900 dark:bg-white text-white dark:text-black'
                }`}
              >
                {actionIsError ? (
                  <ShieldAlert size={16} className="shrink-0" />
                ) : (
                  <CheckCheck size={16} className="text-emerald-400 dark:text-emerald-600 shrink-0" />
                )}
                <span>{actionMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Drawer Content */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-4 pb-20">
            {/* Section 1: Feed Filter Preset */}
            <div className="space-y-2">
              <label className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider px-1 flex items-center space-x-1.5">
                <SlidersHorizontal size={13} className="text-neutral-700 dark:text-neutral-300" />
                <span>Activity Filter</span>
              </label>

              <div className="grid grid-cols-2 gap-1.5 bg-neutral-100 dark:bg-neutral-900/70 p-1.5 rounded-2xl border border-neutral-200 dark:border-neutral-800">
                {[
                  { id: 'all', label: 'All Activity', icon: Sparkles },
                  { id: 'likes', label: 'Likes & Hearts', icon: Heart },
                  { id: 'comments', label: 'Comments', icon: MessageCircle },
                  { id: 'follows', label: 'Followers', icon: UserPlus },
                ].map(item => {
                  const Icon = item.icon;
                  const isSelected = currentFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onSetFilter(item.id as any);
                        showMessage(`Filtered feed: ${item.label}`);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-neutral-950 dark:bg-white text-white dark:text-black shadow-xs font-extrabold'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon size={14} className={isSelected ? 'text-white dark:text-black' : ''} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Quick Feed Clean-up */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider px-1">
                Feed Actions
              </label>
              
              <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 overflow-hidden divide-y divide-neutral-200/60 dark:divide-neutral-800/60">
                <button
                  onClick={handleMarkAllRead}
                  disabled={isClearing}
                  className="w-full p-3 flex items-center justify-between text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800/60 active:bg-neutral-200 dark:active:bg-neutral-800 transition-colors"
                >
                  <div className="flex items-center space-x-2.5 text-neutral-800 dark:text-neutral-200">
                    <CheckCheck size={16} className="text-emerald-500" />
                    <span>Mark all as read</span>
                  </div>
                  <span className="text-[10px] text-neutral-400">Clear badge</span>
                </button>

                <button
                  onClick={() => {
                    if (!currentUser?.uid) {
                      showMessage('Please sign in first', true);
                      return;
                    }
                    setConfirmClearHistory(true);
                  }}
                  disabled={isClearing}
                  className="w-full p-3 flex items-center justify-between text-xs font-semibold transition-colors text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 active:bg-rose-100 dark:active:bg-rose-950/40"
                >
                  <div className="flex items-center space-x-2.5">
                    <Trash2 size={16} />
                    <span>Clear activity history</span>
                  </div>
                  <span className="text-[10px] font-normal text-rose-400">Delete</span>
                </button>
              </div>
            </div>

            {/* Section 3: Pause & Quiet Hours (Unique to Love / Activity) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider px-1">
                Pause & Quiet Hours
              </label>

              <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-3.5 space-y-3">
                {/* Pause All Toggle */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                      {pauseAll ? <BellOff size={16} /> : <Bell size={16} />}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">Pause All Notifications</span>
                      <span className="text-[10px] text-neutral-400">Temporarily silence alerts</span>
                    </div>
                  </div>

                  <input
                    type="checkbox"
                    checked={pauseAll}
                    onChange={e => handleTogglePause(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>

                {pauseAll && (
                  <div className="pt-1 flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                    {['15m', '1h', '2h', '4h', '8h'].map(dur => (
                      <button
                        key={dur}
                        onClick={() => {
                          setPauseDuration(dur);
                          safeLocalStorageSet('ais_pause_duration', dur);
                          showMessage(`Paused for ${dur}`);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          pauseDuration === dur
                            ? 'bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-950 dark:border-white'
                            : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        {dur}
                      </button>
                    ))}
                  </div>
                )}

                <div className="h-px bg-neutral-200/60 dark:bg-neutral-800/60" />

                {/* Quiet Hours Toggle */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-1.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200">
                      <Moon size={16} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">Quiet Mode (11 PM - 7 AM)</span>
                      <span className="text-[10px] text-neutral-400">Mutes sound during sleep</span>
                    </div>
                  </div>

                  <input
                    type="checkbox"
                    checked={quietMode}
                    onChange={e => handleToggleQuietMode(e.target.checked)}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Specific Alert Triggers */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider px-1">
                Notification Triggers
              </label>

              <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
                {/* Likes from */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Heart size={16} className="text-rose-500" />
                    <span className="text-xs font-semibold">Likes & Reactions</span>
                  </div>
                  <select
                    value={likesNotif}
                    onChange={e => {
                      setLikesNotif(e.target.value as any);
                      safeLocalStorageSet('ais_notif_likes', e.target.value);
                    }}
                    className="bg-neutral-100 dark:bg-neutral-800 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 rounded-lg px-2 py-1 border border-neutral-200 dark:border-neutral-700 focus:outline-hidden"
                  >
                    <option value="everyone">From Everyone</option>
                    <option value="following">From Following</option>
                    <option value="off">Off</option>
                  </select>
                </div>

                {/* Comments from */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <MessageCircle size={16} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Comments & Replies</span>
                  </div>
                  <select
                    value={commentsNotif}
                    onChange={e => {
                      setCommentsNotif(e.target.value as any);
                      safeLocalStorageSet('ais_notif_comments', e.target.value);
                    }}
                    className="bg-neutral-100 dark:bg-neutral-800 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 rounded-lg px-2 py-1 border border-neutral-200 dark:border-neutral-700 focus:outline-hidden"
                  >
                    <option value="everyone">From Everyone</option>
                    <option value="following">From Following</option>
                    <option value="off">Off</option>
                  </select>
                </div>

                {/* New Followers */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <UserPlus size={16} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">New Followers</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={followsNotif}
                    onChange={e => {
                      setFollowsNotif(e.target.checked);
                      safeLocalStorageSet('ais_notif_follows', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>

                {/* Tags & Mentions */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <AtSign size={16} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Tags & Mentions</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={tagsNotif}
                    onChange={e => {
                      setTagsNotif(e.target.checked);
                      safeLocalStorageSet('ais_notif_tags', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>

                {/* Live Broadcasts */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Radio size={16} className="text-rose-500 animate-pulse" />
                    <span className="text-xs font-semibold">Live Broadcasts</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={liveNotif}
                    onChange={e => {
                      setLiveNotif(e.target.checked);
                      safeLocalStorageSet('ais_notif_live', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>

                {/* Milestone Celebrations */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Flame size={16} className="text-amber-500" />
                    <span className="text-xs font-semibold">Milestones & Crowns</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={milestonesNotif}
                    onChange={e => {
                      setMilestonesNotif(e.target.checked);
                      safeLocalStorageSet('ais_notif_milestones', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Section 5: Sounds & Haptics */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-neutral-400 uppercase tracking-wider px-1">
                Sounds & Vibration
              </label>

              <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
                {/* In-app sounds */}
                <div className="p-3 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      safeLocalStorageSet('ais_notif_sound', String(next));
                    }}
                    className="flex items-center space-x-2.5 text-left cursor-pointer"
                  >
                    {soundEnabled ? <Volume2 size={16} className="text-neutral-800 dark:text-neutral-200" /> : <VolumeX size={16} className="text-neutral-400" />}
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Alert Tone</span>
                      <span className="text-[10px] text-neutral-400">{soundEnabled ? soundTone : 'Muted'}</span>
                    </div>
                  </button>
                  <select
                    value={soundTone}
                    onChange={e => {
                      setSoundTone(e.target.value);
                      safeLocalStorageSet('ais_notif_tone', e.target.value);
                    }}
                    className="bg-neutral-100 dark:bg-neutral-800 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 rounded-lg px-2 py-1 border border-neutral-200 dark:border-neutral-700 focus:outline-hidden"
                  >
                    <option value="AiS Pulse">AiS Pulse</option>
                    <option value="Crystal Bell">Crystal Bell</option>
                    <option value="Subtle Ping">Subtle Ping</option>
                    <option value="Classic Chime">Classic Chime</option>
                  </select>
                </div>

                {/* Vibration */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Vibrate size={16} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Vibrate on Activity</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={vibrateEnabled}
                    onChange={e => {
                      setVibrateEnabled(e.target.checked);
                      safeLocalStorageSet('ais_notif_vibrate', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>

                {/* Show thumbnails in alerts */}
                <div className="p-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <Eye size={16} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Photo Previews in Alerts</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showThumbnails}
                    onChange={e => {
                      setShowThumbnails(e.target.checked);
                      safeLocalStorageSet('ais_notif_thumbnails', String(e.target.checked));
                    }}
                    className="w-4 h-4 accent-neutral-950 dark:accent-white rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Note at bottom */}
            <div className="p-3 rounded-2xl bg-neutral-100/70 dark:bg-neutral-900/50 border border-neutral-200/50 dark:border-neutral-800/50 text-center">
              <span className="text-[11px] text-neutral-400">
                Account privacy, security & profile settings can be accessed from your <strong className="text-neutral-700 dark:text-neutral-300">Profile ☰ Menu</strong>.
              </span>
            </div>
          </div>
        </motion.div>
      </div>
      <ConfirmDialog
        isOpen={confirmClearHistory}
        title="সব অ্যাক্টিভিটি হিস্টোরি মুছে ফেলতে চান?"
        description="আপনার সব নোটিফিকেশন ও অ্যাক্টিভিটি হিস্টোরি স্থায়ীভাবে মুছে যাবে। পরে আর ফিরিয়ে আনা যাবে না।"
        confirmText="হ্যাঁ, মুছে ফেলুন"
        cancelText="বাতিল"
        loading={isClearing}
        onConfirm={handleClearAllHistory}
        onCancel={() => setConfirmClearHistory(false)}
      />
    </AnimatePresence>
  );
};
