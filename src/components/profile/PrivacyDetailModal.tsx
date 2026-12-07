import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  X, 
  Check, 
  Shield, 
  Lock, 
  Eye, 
  EyeOff, 
  MessageCircle, 
  Users, 
  AtSign, 
  Sliders, 
  UserX, 
  VolumeX, 
  AlertCircle,
  Clock,
  Radio
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type PrivacySectionType = 
  | 'hidden_words' 
  | 'limits' 
  | 'comments' 
  | 'posts' 
  | 'mentions' 
  | 'story' 
  | 'live' 
  | 'guides' 
  | 'activity_status' 
  | 'messages' 
  | 'restricted' 
  | 'blocked' 
  | 'muted';

interface PrivacyDetailModalProps {
  isOpen: boolean;
  section: PrivacySectionType | null;
  onClose: () => void;
}

export const PrivacyDetailModal: React.FC<PrivacyDetailModalProps> = ({ isOpen, section, onClose }) => {
  const { currentUser, blockedUsers, unblockUser } = useAuth();

  // Local interaction states
  const [hideOffensiveComments, setHideOffensiveComments] = useState(true);
  const [advancedCommentFiltering, setAdvancedCommentFiltering] = useState(true);
  const [hideMessageRequests, setHideMessageRequests] = useState(true);
  const [customWords, setCustomWords] = useState<string[]>(['spam', 'scam', 'free money', 'fake']);
  const [newWord, setNewWord] = useState('');

  const [limitsEnabled, setLimitsEnabled] = useState(false);
  const [allowCommentsFrom, setAllowCommentsFrom] = useState<'everyone' | 'following' | 'followers'>('everyone');
  const [allowMentionsFrom, setAllowMentionsFrom] = useState<'everyone' | 'following' | 'no_one'>('everyone');
  const [showActivityStatus, setShowActivityStatus] = useState(true);
  const [allowStorySharing, setAllowStorySharing] = useState(true);
  const [saveStoryToArchive, setSaveStoryToArchive] = useState(true);
  const [saveLiveToArchive, setSaveLiveToArchive] = useState(true);
  const [allowGuides, setAllowGuides] = useState(true);
  const [messageControls, setMessageControls] = useState<'requests' | 'inbox' | 'dont_receive'>('requests');

  if (!isOpen || !section) return null;

  const handleAddCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = newWord.trim().toLowerCase();
    if (normalized && !customWords.some(w => w.toLowerCase() === normalized)) {
      setCustomWords([...customWords, normalized]);
      setNewWord('');
    } else if (normalized) {
      setNewWord('');
    }
  };

  const handleRemoveWord = (word: string) => {
    setCustomWords(customWords.filter(w => w !== word));
  };

  const renderContent = () => {
    switch (section) {
      case 'hidden_words':
        return (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-sm font-bold">Offensive words and phrases</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Protect yourself from comments and message requests that contain offensive words, phrases, or emojis.
              </p>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold block">Hide comments</span>
                  <span className="text-[10px] text-neutral-400">
                    Comments with commonly reported words will be hidden.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={hideOffensiveComments}
                  onChange={e => setHideOffensiveComments(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold block">Advanced comment filtering</span>
                  <span className="text-[10px] text-neutral-400">
                    Additional automated review for abusive phrases.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={advancedCommentFiltering}
                  onChange={e => setAdvancedCommentFiltering(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold block">Hide message requests</span>
                  <span className="text-[10px] text-neutral-400">
                    Filter spam direct message requests into hidden folder.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={hideMessageRequests}
                  onChange={e => setHideMessageRequests(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>
            </div>

            {/* Custom Words List */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Custom words and phrases
              </h3>
              <form onSubmit={handleAddCustomWord} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add words separated by commas..."
                  value={newWord}
                  onChange={e => setNewWord(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-hidden focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={!newWord.trim()}
                  className="px-4 py-2 bg-sky-500 text-white text-xs font-bold rounded-xl disabled:opacity-40"
                >
                  Add
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {Array.from(new Set<string>(customWords)).map(word => (
                  <span
                    key={word}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs"
                  >
                    <span>{word}</span>
                    <button
                      onClick={() => handleRemoveWord(word)}
                      className="hover:text-red-500"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        );

      case 'limits':
        return (
          <div className="space-y-5">
            <div className="space-y-2">
              <h2 className="text-sm font-bold">Limits</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                If you feel like you are being targeted by harassment, you can temporarily limit unwanted comments and messages.
              </p>
            </div>

            <div className="p-4 bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold block">Limit unwanted interactions</span>
                <span className="text-[10px] text-neutral-400">
                  Accounts that aren't following you or recently followed you.
                </span>
              </div>
              <input
                type="checkbox"
                checked={limitsEnabled}
                onChange={e => setLimitsEnabled(e.target.checked)}
                className="w-5 h-5 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        );

      case 'comments':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Controls</h2>
              <span className="text-xs text-neutral-500">Allow comments from</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              {[
                { id: 'everyone', label: 'Everyone' },
                { id: 'following', label: 'People you follow' },
                { id: 'followers', label: 'Your followers' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setAllowCommentsFrom(opt.id as any)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {allowCommentsFrom === opt.id && <Check size={16} className="text-sky-500 stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>
        );

      case 'mentions':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Mentions</h2>
              <span className="text-xs text-neutral-500">Choose who can @mention you in captions, comments and stories.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              {[
                { id: 'everyone', label: 'Allow @mentions from Everyone' },
                { id: 'following', label: 'Allow @mentions from People You Follow' },
                { id: 'no_one', label: 'Don\'t Allow @mentions' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setAllowMentionsFrom(opt.id as any)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {allowMentionsFrom === opt.id && <Check size={16} className="text-sky-500 stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>
        );

      case 'story':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Story Controls</h2>
              <span className="text-xs text-neutral-500">Sharing and archiving options.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold block">Allow sharing to story</span>
                  <span className="text-[10px] text-neutral-400">Other people can add your posts to their stories.</span>
                </div>
                <input
                  type="checkbox"
                  checked={allowStorySharing}
                  onChange={e => setAllowStorySharing(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold block">Save story to archive</span>
                  <span className="text-[10px] text-neutral-400">Automatically save your stories in your private archive.</span>
                </div>
                <input
                  type="checkbox"
                  checked={saveStoryToArchive}
                  onChange={e => setSaveStoryToArchive(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>
            </div>
          </div>
        );

      case 'live':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Live Stream Controls</h2>
              <span className="text-xs text-neutral-500">Archiving and live broadcast privacy.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold block">Save Live to Archive</span>
                <span className="text-[10px] text-neutral-400">Save your live videos to archive for 30 days.</span>
              </div>
              <input
                type="checkbox"
                checked={saveLiveToArchive}
                onChange={e => setSaveLiveToArchive(e.target.checked)}
                className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        );

      case 'activity_status':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Show Activity Status</h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Allow accounts you follow and anyone you message to see when you were last active or are currently active on Social City.
              </p>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold block">Activity Status</span>
                <span className="text-[10px] text-neutral-400">Show online green indicator in Direct chats.</span>
              </div>
              <input
                type="checkbox"
                checked={showActivityStatus}
                onChange={e => setShowActivityStatus(e.target.checked)}
                className="w-5 h-5 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        );

      case 'messages':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Message Controls</h2>
              <span className="text-xs text-neutral-500">Decide where you receive message requests.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              {[
                { id: 'requests', label: 'Message Requests folder', sub: 'Deliver new unknown messages to requests' },
                { id: 'inbox', label: 'Primary Chat Inbox', sub: 'Deliver directly to main message list' },
                { id: 'dont_receive', label: 'Don\'t receive requests', sub: 'Block new requests from unknown users' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setMessageControls(opt.id as any)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="text-[10px] text-neutral-400">{opt.sub}</span>
                  </div>
                  {messageControls === opt.id && <Check size={16} className="text-sky-500 stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>
        );

      case 'blocked':
        return (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Blocked Accounts</h2>
              <p className="text-xs text-neutral-500">
                You can unblock accounts at any time.
              </p>
            </div>

            {blockedUsers.length === 0 ? (
              <div className="p-8 text-center bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 text-neutral-400 space-y-2">
                <UserX size={32} className="mx-auto opacity-50" />
                <p className="text-xs font-medium">No blocked accounts</p>
              </div>
            ) : (
              <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
                {Array.from(new Set<string>(blockedUsers)).map(uid => (
                  <div key={uid} className="p-3 flex items-center justify-between">
                    <span className="text-xs font-semibold">{uid}</span>
                    <button
                      onClick={() => unblockUser(uid)}
                      className="px-3 py-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-xs font-bold rounded-lg text-neutral-900 dark:text-white"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'restricted':
      case 'muted':
      case 'guides':
      case 'posts':
      default:
        return (
          <div className="space-y-4 text-center py-8">
            <Shield size={36} className="mx-auto text-sky-500" />
            <h2 className="text-sm font-bold capitalize">{section.replace('_', ' ')}</h2>
            <p className="text-xs text-neutral-500 max-w-[280px] mx-auto">
              Your {section.replace('_', ' ')} settings are currently configured according to Instagram safety guidelines.
            </p>
          </div>
        );
    }
  };

  const getTitle = () => {
    switch (section) {
      case 'hidden_words': return 'Hidden Words';
      case 'limits': return 'Limits';
      case 'comments': return 'Comments';
      case 'posts': return 'Posts';
      case 'mentions': return 'Mentions';
      case 'story': return 'Story';
      case 'live': return 'Live';
      case 'guides': return 'Guides';
      case 'activity_status': return 'Activity Status';
      case 'messages': return 'Messages';
      case 'restricted': return 'Restricted accounts';
      case 'blocked': return 'Blocked accounts';
      case 'muted': return 'Muted accounts';
      default: return 'Privacy';
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 flex flex-col select-none max-w-[430px] mx-auto overflow-hidden">
        {/* Header */}
        <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center space-x-3 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            onClick={onClose}
            className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
          >
            <ArrowLeft size={22} />
          </button>
          <h1 className="font-bold text-sm">{getTitle()}</h1>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 no-scrollbar pb-16">
          {renderContent()}
        </div>
      </div>
    </AnimatePresence>
  );
};
