import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Edit3, 
  ArrowLeft, 
  Phone, 
  Video, 
  Camera, 
  Plus, 
  Music, 
  Smile, 
  X, 
  Sparkles,
  ChevronDown,
  MessageSquare
} from 'lucide-react';
import { UserProfile, UserNote } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { isUserOnline, formatUserPresence } from '../../utils/presenceUtils';

interface InboxScreenProps {
  onBack: () => void;
  onOpenConversation: (targetUser: UserProfile) => void;
}

interface ConversationSummary {
  id: string;
  participants: string[];
  lastMessage?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: any;
  unreadBy?: string[];
  participantUsers?: Record<string, any>;
}

export const InboxScreen: React.FC<InboxScreenProps> = ({ onBack, onOpenConversation }) => {
  const { currentUser, allAccounts } = useAuth();
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'primary' | 'general' | 'requests'>('primary');
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [myNote, setMyNote] = useState<string>('Creating with Social City 📸');
  const [showNoteModal, setShowNoteModal] = useState<boolean>(false);
  const [noteInput, setNoteInput] = useState<string>('');
  const [showComposeModal, setShowComposeModal] = useState<boolean>(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);

  // Real-time live presence ticker to re-evaluate isUserOnline every 3 seconds
  const [, setPresenceTicker] = useState<number>(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceTicker(t => t + 1);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // Real-time Firestore notes listener
  useEffect(() => {
    try {
      const q = query(collection(db, 'notes'));
      const unsub = onSnapshot(q, (snapshot) => {
        const notesMap = new Map<string, UserNote>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.userId === currentUser?.uid) {
            setMyNote(data.text || '');
          } else {
            notesMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            } as UserNote);
          }
        });
        setNotes(Array.from(notesMap.values()));
      }, (err) => {
        console.warn('Real-time notes sync note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid]);

  // Real-time Firestore conversations listener for current user
  useEffect(() => {
    if (!currentUser?.uid) return;
    try {
      const convQuery = query(
        collection(db, 'conversations'),
        where('participants', 'array-contains', currentUser.uid)
      );
      const unsub = onSnapshot(convQuery, (snapshot) => {
        const convMap = new Map<string, ConversationSummary>();
        snapshot.forEach((d) => {
          convMap.set(d.id, {
            ...d.data(),
            id: d.id,
          } as ConversationSummary);
        });
        const convList = Array.from(convMap.values());
        convList.sort((a, b) => {
          const timeA = a.lastMessageAt?.toDate ? a.lastMessageAt.toDate().getTime() : (a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0);
          const timeB = b.lastMessageAt?.toDate ? b.lastMessageAt.toDate().getTime() : (b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0);
          return timeB - timeA;
        });
        setConversations(convList);
      }, (err) => {
        console.warn('Conversations listener error:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid]);

  // Combine live registered users
  const otherUsers = allAccounts.filter(u => u.uid !== currentUser?.uid);

  const filteredUsers = otherUsers.filter(
    u =>
      (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  );

  const requestConversations = conversations.filter((c: any) => Boolean(c.isRequest));
  const primaryConversations = conversations.filter((c: any) => !c.isRequest);

  const formatTimeAgo = (dateInput: any) => {
    if (!dateInput) return '';
    const date = dateInput.toDate ? dateInput.toDate() : new Date(dateInput);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
  };

  const handleSaveNote = async () => {
    if (!noteInput.trim() || !currentUser) return;
    const text = noteInput.trim();
    setMyNote(text);
    setShowNoteModal(false);
    setNoteInput('');

    try {
      await setDoc(doc(db, 'notes', currentUser.uid), {
        id: `note_${currentUser.uid}`,
        userId: currentUser.uid,
        username: currentUser.username,
        displayName: currentUser.displayName,
        photoURL: currentUser.photoURL,
        text: text,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Save note Firestore note:', err);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-hidden relative">
      {/* 1. Instagram Inbox Header */}
      <div className="h-11 px-2.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between shrink-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-10">
        <div className="flex items-center space-x-2">
          <button
            onClick={onBack}
            className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
            aria-label="Back"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex items-center space-x-1.5 cursor-pointer">
            <span className="font-bold text-sm tracking-tight truncate">
              {currentUser?.username || 'inbox'}
            </span>
            {currentUser?.isVerified && <VerifiedBadge size={13} />}
            {currentUser?.hasGoldCrown && <GoldCrownBadge size={14} />}
            <ChevronDown size={13} className="text-neutral-400" />
          </div>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => setShowComposeModal(true)}
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-neutral-800 dark:text-neutral-200"
            aria-label="New Message"
          >
            <Edit3 size={18} className="stroke-[2]" />
          </button>
        </div>
      </div>

      {/* 2. Search Bar */}
      <div className="p-2.5 pb-1.5 shrink-0">
        <div className="w-full h-8.5 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-xl flex items-center space-x-2 text-neutral-500 border border-transparent focus-within:border-neutral-300 dark:focus-within:border-neutral-700">
          <Search size={15} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search direct messages and friends..."
            className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
          />
          {search && (
            <button onClick={() => setSearch('')} className="p-0.5 text-neutral-400 hover:text-neutral-600">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 3. Instagram Notes & Active Friends Rail */}
      <div className="px-2.5 py-1.5 border-b border-neutral-100 dark:border-neutral-900 overflow-x-auto no-scrollbar flex items-start space-x-3 shrink-0">
        {/* User's Own Note Bubble */}
        <div className="flex flex-col items-center space-y-1 shrink-0 cursor-pointer group">
          <div 
            onClick={() => {
              setNoteInput(myNote);
              setShowNoteModal(true);
            }}
            className="relative flex flex-col items-center"
          >
            {/* Note thought bubble */}
            <div className="max-w-[78px] px-2 py-1 mb-1 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-[10px] text-neutral-800 dark:text-neutral-200 shadow-xs border border-neutral-200 dark:border-neutral-700/60 text-center truncate relative">
              <span className="truncate block font-medium">
                {myNote ? myNote : '+ Note'}
              </span>
              {/* Bubble pointer tail */}
              <div className="w-2 h-2 bg-neutral-100 dark:bg-neutral-800 border-r border-b border-neutral-200 dark:border-neutral-700 rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2" />
            </div>

            <div className="relative">
              <Avatar
                src={currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400'}
                alt="My note"
                size="md"
                hasGoldCrown={currentUser?.hasGoldCrown}
              />
              <div className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center border-2 border-white dark:border-black text-[10px]">
                <Plus size={10} className="stroke-[3]" />
              </div>
            </div>
          </div>
          <span className="text-[10px] text-neutral-500 truncate w-16 text-center">Your note</span>
        </div>

        {/* Other Users' Notes */}
        {(notes || []).map(note => {
          const matchedUser = (otherUsers || []).find(u => u.uid === note.userId);
          const user: UserProfile | null = matchedUser || (note.userId ? {
            uid: note.userId,
            username: note.username || 'user',
            displayName: note.displayName || note.username || 'User',
            photoURL: note.photoURL || '',
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            isVerified: false,
            hasGoldCrown: false,
            isPrivate: false,
          } : null);
          if (!user) return null;
          return (
            <div
              key={note.id}
              onClick={() => onOpenConversation(user)}
              className="flex flex-col items-center space-y-1 shrink-0 cursor-pointer group"
            >
              <div className="relative flex flex-col items-center">
                {/* Note thought bubble */}
                <div className="max-w-[80px] px-2 py-1 mb-1 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-[10px] text-neutral-800 dark:text-neutral-200 shadow-xs border border-neutral-200 dark:border-neutral-700/60 text-center truncate relative">
                  <span className="truncate block font-medium">{note.text}</span>
                  {note.musicTitle && (
                    <div className="flex items-center justify-center space-x-0.5 text-[8px] text-sky-500 truncate pt-0.5">
                      <Music size={8} className="shrink-0" />
                      <span className="truncate">{note.musicTitle.split('•')[0]}</span>
                    </div>
                  )}
                  {/* Bubble pointer tail */}
                  <div className="w-2 h-2 bg-neutral-100 dark:bg-neutral-800 border-r border-b border-neutral-200 dark:border-neutral-700 rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2" />
                </div>

                <div className="relative">
                  <Avatar
                    src={note.photoURL}
                    alt={note.username}
                    size="md"
                  />
                  {isUserOnline(user) && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-black" />
                  )}
                </div>
              </div>
              <span className="text-[10px] text-neutral-700 dark:text-neutral-300 font-medium truncate w-16 text-center">
                {note.displayName}
              </span>
            </div>
          );
        })}
      </div>

      {/* 4. Tab selection: Primary | General | Requests */}
      <div className="px-4 py-2 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 text-xs font-semibold shrink-0">
        <div className="flex items-center space-x-6">
          <button
            onClick={() => setActiveTab('primary')}
            className={`pb-1.5 transition-colors relative ${
              activeTab === 'primary'
                ? 'text-neutral-900 dark:text-white font-bold'
                : 'text-neutral-400'
            }`}
          >
            Primary
            {activeTab === 'primary' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-neutral-900 dark:bg-white rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('general')}
            className={`pb-1.5 transition-colors relative ${
              activeTab === 'general'
                ? 'text-neutral-900 dark:text-white font-bold'
                : 'text-neutral-400'
            }`}
          >
            General
            {activeTab === 'general' && (
              <span className="absolute bottom-0 inset-x-0 h-0.5 bg-neutral-900 dark:bg-white rounded-full" />
            )}
          </button>
        </div>

        <button
          onClick={() => setActiveTab('requests')}
          className={`pb-1.5 transition-colors text-sky-500 font-semibold relative ${
            activeTab === 'requests' ? 'font-bold' : ''
          }`}
        >
          Requests{requestConversations.length > 0 ? ` (${requestConversations.length})` : ''}
          {activeTab === 'requests' && (
            <span className="absolute bottom-0 inset-x-0 h-0.5 bg-sky-500 rounded-full" />
          )}
        </button>
      </div>

      {/* 5. Messages / Conversations List */}
      <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-900/60 no-scrollbar">
        {activeTab === 'requests' ? (
          requestConversations.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2 text-neutral-400">
              <MessageSquare size={32} className="mx-auto opacity-40" />
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">কোনো মেসেজ রিকোয়েস্ট নেই</p>
              <p className="text-[11px]">নতুন কেউ মেসেজ পাঠালে এখানে দেখতে পাবেন।</p>
            </div>
          ) : (
            requestConversations.map((conv) => {
              const otherUid = conv.participants.find(p => p !== currentUser?.uid) || conv.participants[0];
              const otherUser = allAccounts.find(u => u.uid === otherUid) || (conv.participantUsers && conv.participantUsers[otherUid]) || {
                uid: otherUid,
                username: 'user',
                displayName: 'User',
                photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
                role: 'user',
                isVerified: false,
                hasGoldCrown: false
              };
              const isUnread = conv.unreadBy && conv.unreadBy.includes(currentUser?.uid || '');
              const timeAgoStr = conv.lastMessageAt ? formatTimeAgo(conv.lastMessageAt) : '';
              return (
                <div
                  key={conv.id}
                  onClick={() => onOpenConversation(otherUser as UserProfile)}
                  className={`p-3.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors ${isUnread ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''}`}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <Avatar src={otherUser.photoURL} alt={otherUser.username} size="md" hasGoldCrown={otherUser.hasGoldCrown} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold truncate">{otherUser.displayName || otherUser.username}</span>
                      <span className="text-[11px] text-neutral-500 truncate">
                        {conv.lastMessage || 'Message request'}{timeAgoStr ? ` • ${timeAgoStr}` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )
        ) : activeTab === 'primary' && primaryConversations.length > 0 && !search ? (
          primaryConversations.map((conv) => {
            const otherUid = conv.participants.find(p => p !== currentUser?.uid) || conv.participants[0];
            const otherUser = allAccounts.find(u => u.uid === otherUid) || (conv.participantUsers && conv.participantUsers[otherUid]) || {
              uid: otherUid,
              username: 'user',
              displayName: 'User',
              photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
              role: 'user',
              isVerified: false,
              hasGoldCrown: false
            };

            const isUnread = conv.unreadBy && conv.unreadBy.includes(currentUser?.uid || '');
            const timeAgoStr = conv.lastMessageAt ? formatTimeAgo(conv.lastMessageAt) : '';
            const isMeLastSender = conv.lastMessageSenderId === currentUser?.uid;

            return (
              <div
                key={conv.id}
                onClick={() => onOpenConversation(otherUser as UserProfile)}
                className={`p-3.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors active:bg-neutral-100 dark:active:bg-neutral-900 ${
                  isUnread ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="relative">
                    <Avatar
                      src={otherUser.photoURL}
                      alt={otherUser.username}
                      size="md"
                      hasGoldCrown={otherUser.hasGoldCrown}
                    />
                    {isUserOnline(otherUser) && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-black" />
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center space-x-1">
                      <span className={`text-xs truncate ${isUnread ? 'font-bold text-neutral-950 dark:text-white' : 'font-semibold text-neutral-900 dark:text-neutral-100'}`}>
                        {otherUser.displayName || otherUser.username}
                      </span>
                      {otherUser.isVerified && <VerifiedBadge size={12} />}
                      {otherUser.hasGoldCrown && <GoldCrownBadge size={13} />}
                    </div>
                    <span className={`text-[11px] truncate ${isUnread ? 'font-bold text-neutral-950 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}>
                      {isMeLastSender ? `You: ${conv.lastMessage || 'Sent a message'}` : (conv.lastMessage || 'Sent a message')}
                      {timeAgoStr ? ` • ${timeAgoStr}` : ''}
                    </span>
                  </div>
                </div>

                {/* Action: Quick Camera reply or unread dot */}
                <div className="flex items-center space-x-2 shrink-0">
                  {isUnread && (
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0 ring-2 ring-white dark:ring-black" />
                  )}
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      onOpenConversation(otherUser as UserProfile);
                    }}
                    className="p-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
                    title="Direct Message"
                  >
                    <Camera size={18} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          filteredUsers.map((user) => {
            const userIsOnline = isUserOnline(user);
            return (
              <div
                key={user.uid}
                onClick={() => onOpenConversation(user)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors active:bg-neutral-100 dark:active:bg-neutral-900"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="relative">
                    <Avatar
                      src={user.photoURL}
                      alt={user.username}
                      size="md"
                      hasGoldCrown={user.hasGoldCrown}
                    />
                    {userIsOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-black" />
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center space-x-1">
                      <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        {user.displayName || user.username}
                      </span>
                      {user.isVerified && <VerifiedBadge size={12} />}
                      {user.hasGoldCrown && <GoldCrownBadge size={13} />}
                    </div>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                      @{user.username} • {userIsOnline ? 'Online' : formatUserPresence(user)}
                    </span>
                  </div>
                </div>

                {/* Action: Quick Camera reply */}
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      onOpenConversation(user);
                    }}
                    className="p-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
                    title="Direct Message"
                  >
                    <Camera size={18} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Note Creator Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <span className="font-bold text-sm">New Instagram Note</span>
              <button onClick={() => setShowNoteModal(false)} className="text-neutral-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col items-center py-2 space-y-3">
              <div className="px-3 py-2 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-center max-w-[200px]">
                {noteInput.trim() || 'Share a thought...'}
              </div>
              <Avatar
                src={currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400'}
                alt="My note"
                size="lg"
                hasGoldCrown={currentUser?.hasGoldCrown}
              />
            </div>

            <input
              type="text"
              maxLength={60}
              value={noteInput}
              onChange={e => setNoteInput(e.target.value)}
              placeholder="Share what's on your mind (e.g. Shooting with Social City 📸)..."
              className="w-full px-3 py-2.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden focus:border-sky-500"
            />

            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <span>Visible to mutual followers</span>
              <span>{noteInput.length}/60</span>
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <button
                onClick={() => setShowNoteModal(false)}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveNote}
                disabled={!noteInput.trim()}
                className="flex-1 py-2 rounded-xl bg-sky-500 text-xs font-bold text-white disabled:opacity-40"
              >
                Share Note
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Compose Modal */}
      {showComposeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
              <span className="font-bold text-sm">New Message</span>
              <button onClick={() => setShowComposeModal(false)} className="text-neutral-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 no-scrollbar">
              <span className="text-[11px] text-neutral-500 uppercase font-bold tracking-wider px-1">Suggested</span>
              {(otherUsers || []).map(user => (
                <div
                  key={user.uid}
                  onClick={() => {
                    setShowComposeModal(false);
                    onOpenConversation(user);
                  }}
                  className="p-2.5 rounded-2xl flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Avatar src={user.photoURL} alt={user.username} size="sm" />
                    <div>
                      <div className="flex items-center space-x-1">
                        <span className="text-xs font-semibold">{user.displayName}</span>
                        {user.isVerified && <VerifiedBadge size={12} />}
                      </div>
                      <span className="text-[10px] text-neutral-400">@{user.username}</span>
                    </div>
                  </div>
                  <button className="px-3 py-1 bg-sky-500 text-white rounded-lg text-xs font-bold">
                    Chat
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

