import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  X,
  Check,
  Shield,
  UserX,
  VolumeX
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';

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
  const {
    currentUser,
    allAccounts,
    blockedUsers,
    restrictedUsers,
    mutedUsers,
    unblockUser,
    unrestrictUser,
    unmuteUser,
    addHiddenWord,
    removeHiddenWord,
    updateUserProfile,
  } = useAuth();

  const savedPrivacy = currentUser?.preferences?.privacy;

  const [hideOffensiveComments, setHideOffensiveComments] = useState(savedPrivacy?.hideOffensiveComments ?? true);
  const [advancedCommentFiltering, setAdvancedCommentFiltering] = useState(savedPrivacy?.advancedCommentFiltering ?? true);
  const [hideMessageRequests, setHideMessageRequests] = useState(savedPrivacy?.hideMessageRequests ?? true);
  const [newWord, setNewWord] = useState('');

  const [limitsEnabled, setLimitsEnabled] = useState(savedPrivacy?.limitsEnabled ?? false);
  const [allowCommentsFrom, setAllowCommentsFrom] = useState<'everyone' | 'following' | 'followers'>(savedPrivacy?.allowCommentsFrom || 'everyone');
  const [allowMentionsFrom, setAllowMentionsFrom] = useState<'everyone' | 'following' | 'no_one'>(savedPrivacy?.allowMentionsFrom || 'everyone');
  const [allowPostsTaggingFrom, setAllowPostsTaggingFrom] = useState<'everyone' | 'following' | 'no_one'>(savedPrivacy?.allowPostsTaggingFrom || 'everyone');
  const [showActivityStatus, setShowActivityStatus] = useState(savedPrivacy?.showActivityStatus ?? true);
  const [allowStorySharing, setAllowStorySharing] = useState(savedPrivacy?.allowStorySharing ?? true);
  const [saveStoryToArchive, setSaveStoryToArchive] = useState(savedPrivacy?.saveStoryToArchive ?? (currentUser?.preferences?.saveStoriesToArchive ?? true));
  const [saveLiveToArchive, setSaveLiveToArchive] = useState(savedPrivacy?.saveLiveToArchive ?? true);
  const [allowGuides, setAllowGuides] = useState(savedPrivacy?.allowGuides ?? true);
  const [messageControls, setMessageControls] = useState<'requests' | 'inbox' | 'dont_receive'>(savedPrivacy?.messageControls || 'requests');
  const [privacyError, setPrivacyError] = useState<string | null>(null);

  useEffect(() => {
    const p = currentUser?.preferences?.privacy;
    if (!p) return;
    if (typeof p.hideOffensiveComments === 'boolean') setHideOffensiveComments(p.hideOffensiveComments);
    if (typeof p.advancedCommentFiltering === 'boolean') setAdvancedCommentFiltering(p.advancedCommentFiltering);
    if (typeof p.hideMessageRequests === 'boolean') setHideMessageRequests(p.hideMessageRequests);
    if (typeof p.limitsEnabled === 'boolean') setLimitsEnabled(p.limitsEnabled);
    if (p.allowCommentsFrom) setAllowCommentsFrom(p.allowCommentsFrom);
    if (p.allowMentionsFrom) setAllowMentionsFrom(p.allowMentionsFrom);
    if (p.allowPostsTaggingFrom) setAllowPostsTaggingFrom(p.allowPostsTaggingFrom);
    if (typeof p.showActivityStatus === 'boolean') setShowActivityStatus(p.showActivityStatus);
    if (typeof p.allowStorySharing === 'boolean') setAllowStorySharing(p.allowStorySharing);
    if (typeof p.saveStoryToArchive === 'boolean') setSaveStoryToArchive(p.saveStoryToArchive);
    if (typeof p.saveLiveToArchive === 'boolean') setSaveLiveToArchive(p.saveLiveToArchive);
    if (typeof p.allowGuides === 'boolean') setAllowGuides(p.allowGuides);
    if (p.messageControls) setMessageControls(p.messageControls);
  }, [currentUser?.preferences?.privacy]);

  if (!isOpen || !section) return null;

  const customWords = currentUser?.hiddenWords || ['spam', 'scam', 'fake'];

  const persistPrivacyPatch = async (
    patch: Partial<NonNullable<NonNullable<typeof currentUser>['preferences']>['privacy']>,
    onRollback?: () => void
  ) => {
    setPrivacyError(null);
    const nextPrivacy = {
      ...(currentUser?.preferences?.privacy || {}),
      ...patch,
    };
    try {
      await updateUserProfile({
        preferences: {
          ...(currentUser?.preferences || {}),
          privacy: nextPrivacy,
        },
      });
    } catch (err: any) {
      onRollback?.();
      setPrivacyError(err?.message || 'প্রাইভেসি সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleAddCustomWord = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrivacyError(null);
    const parts = newWord
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return;
    try {
      for (const part of parts) {
        await addHiddenWord(part);
      }
      setNewWord('');
    } catch (err: any) {
      setPrivacyError(err?.message || 'শব্দ যোগ করা যায়নি।');
    }
  };

  const handleRemoveWord = async (word: string) => {
    setPrivacyError(null);
    try {
      await removeHiddenWord(word);
    } catch (err: any) {
      setPrivacyError(err?.message || 'শব্দ মুছে ফেলা যায়নি।');
    }
  };

  const handleModerationUnaction = async (action: (uid: string) => Promise<void>, uid: string) => {
    setPrivacyError(null);
    try {
      await action(uid);
    } catch (err: any) {
      setPrivacyError(err?.message || 'অ্যাকশন সম্পন্ন করা যায়নি।');
    }
  };

  const renderUserModerationList = (
    uids: string[],
    emptyTitle: string,
    emptyIcon: React.ReactNode,
    actionLabel: string,
    onAction: (uid: string) => Promise<void>
  ) => {
    const uniqueUids = Array.from(new Set<string>(uids));
    if (uniqueUids.length === 0) {
      return (
        <div className="p-8 text-center bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 text-neutral-400 space-y-2">
          {emptyIcon}
          <p className="text-xs font-medium">{emptyTitle}</p>
        </div>
      );
    }

    return (
      <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
        {uniqueUids.map(uid => {
          const user = allAccounts.find(u => u.uid === uid);
          return (
            <div key={uid} className="p-3 flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={user?.photoURL}
                  alt={user?.username || uid}
                  size="sm"
                  hasGoldCrown={user?.hasGoldCrown}
                />
                <div className="min-w-0">
                  <div className="flex items-center space-x-1">
                    <span className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                      @{user?.username || uid.slice(0, 12)}
                    </span>
                    {user?.isVerified && <VerifiedBadge size={12} />}
                    {user?.hasGoldCrown && <GoldCrownBadge size={12} />}
                  </div>
                  {user?.displayName && (
                    <span className="text-[10px] text-neutral-400 block truncate">
                      {user.displayName}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => onAction(uid)}
                className="px-3 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-xs font-bold rounded-xl text-neutral-950 dark:text-white shrink-0 transition-colors cursor-pointer"
              >
                {actionLabel}
              </button>
            </div>
          );
        })}
      </div>
    );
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
                  onChange={e => {
                    const prev = hideOffensiveComments;
                    const val = e.target.checked;
                    setHideOffensiveComments(val);
                    void persistPrivacyPatch({ hideOffensiveComments: val }, () => setHideOffensiveComments(prev));
                  }}
                  className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                  onChange={e => {
                    const prev = advancedCommentFiltering;
                    const val = e.target.checked;
                    setAdvancedCommentFiltering(val);
                    void persistPrivacyPatch({ advancedCommentFiltering: val }, () => setAdvancedCommentFiltering(prev));
                  }}
                  className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                  onChange={e => {
                    const prev = hideMessageRequests;
                    const val = e.target.checked;
                    setHideMessageRequests(val);
                    void persistPrivacyPatch({ hideMessageRequests: val }, () => setHideMessageRequests(prev));
                  }}
                  className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
                />
              </div>
            </div>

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
                  className="flex-1 px-3 py-2 text-xs bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-hidden focus:border-neutral-950 dark:focus:border-white"
                />
                <button
                  type="submit"
                  disabled={!newWord.trim()}
                  className="px-4 py-2 bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold rounded-xl disabled:opacity-40 cursor-pointer"
                >
                  Add
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {Array.from(new Set<string>(customWords)).map(word => (
                  <span
                    key={word}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 rounded-lg text-xs"
                  >
                    <span>{word}</span>
                    <button
                      onClick={() => handleRemoveWord(word)}
                      className="hover:text-rose-500 cursor-pointer"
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
                onChange={e => {
                  const val = e.target.checked;
                  setLimitsEnabled(val);
                  persistPrivacyPatch({ limitsEnabled: val });
                }}
                className="w-5 h-5 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                  onClick={() => {
                    const val = opt.id as 'everyone' | 'following' | 'followers';
                    setAllowCommentsFrom(val);
                    persistPrivacyPatch({ allowCommentsFrom: val });
                  }}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {allowCommentsFrom === opt.id && <Check size={16} className="text-neutral-950 dark:text-white stroke-[3]" />}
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
                  onClick={() => {
                    const val = opt.id as 'everyone' | 'following' | 'no_one';
                    setAllowMentionsFrom(val);
                    persistPrivacyPatch({ allowMentionsFrom: val });
                  }}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {allowMentionsFrom === opt.id && <Check size={16} className="text-neutral-950 dark:text-white stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>
        );

      case 'posts':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Sharing and posts</h2>
              <span className="text-xs text-neutral-500">Choose who can tag you in photos, reels, and carousels.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              {[
                { id: 'everyone', label: 'Allow tags from Everyone' },
                { id: 'following', label: 'Allow tags from People You Follow' },
                { id: 'no_one', label: 'Don\'t allow tags' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => {
                    const val = opt.id as 'everyone' | 'following' | 'no_one';
                    setAllowPostsTaggingFrom(val);
                    persistPrivacyPatch({ allowPostsTaggingFrom: val });
                  }}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  {allowPostsTaggingFrom === opt.id && <Check size={16} className="text-neutral-950 dark:text-white stroke-[3]" />}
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
                  onChange={e => {
                    const prev = allowStorySharing;
                    const val = e.target.checked;
                    setAllowStorySharing(val);
                    void persistPrivacyPatch({ allowStorySharing: val }, () => setAllowStorySharing(prev));
                  }}
                  className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                  onChange={async e => {
                    setPrivacyError(null);
                    const prev = saveStoryToArchive;
                    const val = e.target.checked;
                    setSaveStoryToArchive(val);
                    try {
                      await updateUserProfile({
                        preferences: {
                          ...(currentUser?.preferences || {}),
                          saveStoriesToArchive: val,
                          privacy: {
                            ...(currentUser?.preferences?.privacy || {}),
                            saveStoryToArchive: val,
                          },
                        },
                      });
                    } catch (err: any) {
                      setSaveStoryToArchive(prev);
                      setPrivacyError(err?.message || 'আর্কাইভ সেটিংস সংরক্ষণ করা যায়নি।');
                    }
                  }}
                  className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                onChange={e => {
                  const val = e.target.checked;
                  setSaveLiveToArchive(val);
                  persistPrivacyPatch({ saveLiveToArchive: val });
                }}
                className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
              />
            </div>
          </div>
        );

      case 'guides':
        return (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Guides</h2>
              <span className="text-xs text-neutral-500">Control whether others can feature your public posts in Guides.</span>
            </div>

            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold block">Allow others to use your posts</span>
                <span className="text-[10px] text-neutral-400">Your username will remain attributed on shared posts.</span>
              </div>
              <input
                type="checkbox"
                checked={allowGuides}
                onChange={e => {
                  const val = e.target.checked;
                  setAllowGuides(val);
                  persistPrivacyPatch({ allowGuides: val });
                }}
                className="w-4 h-4 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                <span className="text-[10px] text-neutral-400">Show active status indicator in Direct chats.</span>
              </div>
              <input
                type="checkbox"
                checked={showActivityStatus}
                onChange={e => {
                  const val = e.target.checked;
                  setShowActivityStatus(val);
                  persistPrivacyPatch({ showActivityStatus: val });
                }}
                className="w-5 h-5 accent-neutral-950 dark:accent-white rounded-md cursor-pointer"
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
                  onClick={() => {
                    const val = opt.id as 'requests' | 'inbox' | 'dont_receive';
                    setMessageControls(val);
                    persistPrivacyPatch({ messageControls: val });
                  }}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="text-[10px] text-neutral-400">{opt.sub}</span>
                  </div>
                  {messageControls === opt.id && <Check size={16} className="text-neutral-950 dark:text-white stroke-[3]" />}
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
                Blocked accounts cannot view your profile, posts, stories, or send you messages.
              </p>
            </div>
            {renderUserModerationList(
              blockedUsers,
              'No blocked accounts',
              <UserX size={32} className="mx-auto opacity-50" />,
              'Unblock',
              (uid) => handleModerationUnaction(unblockUser, uid)
            )}
          </div>
        );

      case 'restricted':
        return (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Restricted Accounts</h2>
              <p className="text-xs text-neutral-500">
                Comments from restricted accounts are hidden unless approved, and they cannot see your active status.
              </p>
            </div>
            {renderUserModerationList(
              restrictedUsers,
              'No restricted accounts',
              <Shield size={32} className="mx-auto opacity-50" />,
              'Unrestrict',
              (uid) => handleModerationUnaction(unrestrictUser, uid)
            )}
          </div>
        );

      case 'muted':
        return (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Muted Accounts</h2>
              <p className="text-xs text-neutral-500">
                Posts and reels from muted accounts are hidden from your Home and Explore feeds.
              </p>
            </div>
            {renderUserModerationList(
              mutedUsers,
              'No muted accounts',
              <VolumeX size={32} className="mx-auto opacity-50" />,
              'Unmute',
              (uid) => handleModerationUnaction(unmuteUser, uid)
            )}
          </div>
        );

      default:
        return null;
    }
  };

  const getTitle = () => {
    switch (section) {
      case 'hidden_words': return 'Hidden Words';
      case 'limits': return 'Limits';
      case 'comments': return 'Comments';
      case 'posts': return 'Sharing and posts';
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
      <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col select-none overflow-hidden">
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={21} />
          </button>
          <h1 className="font-bold text-sm tracking-tight">{getTitle()}</h1>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar pb-20">
          <div className="w-full max-w-2xl mx-auto p-4 space-y-3">
            {privacyError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center justify-between">
                <span>{privacyError}</span>
                <button type="button" onClick={() => setPrivacyError(null)} className="ml-2 font-bold cursor-pointer">
                  ✕
                </button>
              </div>
            )}
            {renderContent()}
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
