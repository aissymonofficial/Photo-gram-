import { doc, setDoc, deleteDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { Post, Story, UserProfile } from '../types';
import { sanitizeFirestoreData } from './firestoreUtils';
import { safeLocalStorageSet, compactStoriesForCache } from './safeStorage';

const HIDDEN_REELS_KEY = 'sc_hidden_reels';
const SAVED_AUDIO_KEY = 'sc_saved_audio';
const SAVED_AUDIO_TRACKS_KEY = 'sc_saved_audio_tracks';

export interface SavedAudioTrack {
  key: string;
  title: string;
  url: string;
  authorUsername: string;
  sourcePostId?: string;
  savedAt: number;
}

const readJsonArray = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

export const getRepostedStorageKey = (uid?: string) => `sc_reposted_posts_${uid || 'guest'}`;

export const getRepostedPostIds = (uid?: string): Set<string> => {
  return new Set(readJsonArray(getRepostedStorageKey(uid)));
};

export const toggleRepostPost = async (
  postId: string,
  uid?: string,
  authorId?: string
): Promise<boolean> => {
  if (!uid || !postId || (authorId && authorId === uid)) {
    return false;
  }
  const key = getRepostedStorageKey(uid);
  const current = new Set(readJsonArray(key));
  const willRepost = !current.has(postId);

  if (willRepost) current.add(postId);
  else current.delete(postId);

  safeLocalStorageSet(key, JSON.stringify(Array.from(current)));
  window.dispatchEvent(new CustomEvent('sc_repost_sync', { detail: { postId, reposted: willRepost } }));

  if (uid) {
    const ref = doc(db, 'users', uid, 'reposts', postId);
    try {
      if (willRepost) {
        await setDoc(ref, { postId, userId: uid, createdAt: serverTimestamp() });
      } else {
        await deleteDoc(ref);
      }
      await updateDoc(doc(db, 'posts', postId), {
        repostsCount: increment(willRepost ? 1 : -1),
      }).catch(() => {});
    } catch (err) {
      console.warn('Repost persistence note:', err);
    }
  }

  return willRepost;
};

export const getHiddenReelIds = (): Set<string> => {
  return new Set(readJsonArray(HIDDEN_REELS_KEY));
};

export const hidePostFromFeed = (postId: string): void => {
  const current = new Set(readJsonArray(HIDDEN_REELS_KEY));
  current.add(postId);
  safeLocalStorageSet(HIDDEN_REELS_KEY, JSON.stringify(Array.from(current)));
  window.dispatchEvent(new CustomEvent('sc_hidden_sync', { detail: { postId, hidden: true } }));
};

export const unhidePostFromFeed = (postId: string): void => {
  const current = new Set(readJsonArray(HIDDEN_REELS_KEY));
  current.delete(postId);
  safeLocalStorageSet(HIDDEN_REELS_KEY, JSON.stringify(Array.from(current)));
  window.dispatchEvent(new CustomEvent('sc_hidden_sync', { detail: { postId, hidden: false } }));
};

export const getAudioTrackKey = (post: Pick<Post, 'id' | 'audioUrl' | 'audioTitle' | 'authorUsername'>): string => {
  if (post.audioUrl) return `url:${post.audioUrl}`;
  if (post.audioTitle) return `title:${post.audioTitle.toLowerCase().trim()}`;
  return `orig:${post.id}`;
};

export const getSavedAudioKeys = (): Set<string> => {
  return new Set(readJsonArray(SAVED_AUDIO_KEY));
};

export const getSavedAudioTracks = (): SavedAudioTrack[] => {
  try {
    const raw = localStorage.getItem(SAVED_AUDIO_TRACKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAudioTrack =>
        Boolean(item && typeof item.key === 'string' && typeof item.url === 'string' && item.url)
    );
  } catch {
    return [];
  }
};

export const toggleSaveAudioKey = (
  audioKey: string,
  meta?: Omit<SavedAudioTrack, 'key' | 'savedAt'>
): boolean => {
  const current = new Set(readJsonArray(SAVED_AUDIO_KEY));
  const willSave = !current.has(audioKey);
  if (willSave) current.add(audioKey);
  else current.delete(audioKey);
  safeLocalStorageSet(SAVED_AUDIO_KEY, JSON.stringify(Array.from(current)));

  try {
    const existingTracks = getSavedAudioTracks().filter((t) => t.key !== audioKey);
    if (willSave && meta?.url) {
      const nextTracks: SavedAudioTrack[] = [
        {
          key: audioKey,
          title: meta.title || 'Saved Sound',
          url: meta.url,
          authorUsername: meta.authorUsername || 'creator',
          sourcePostId: meta.sourcePostId,
          savedAt: Date.now(),
        },
        ...existingTracks,
      ].slice(0, 30);
      safeLocalStorageSet(SAVED_AUDIO_TRACKS_KEY, JSON.stringify(nextTracks));
    } else {
      safeLocalStorageSet(SAVED_AUDIO_TRACKS_KEY, JSON.stringify(existingTracks));
    }
  } catch {}

  window.dispatchEvent(new CustomEvent('sc_saved_audio_sync'));
  return willSave;
};

export const addPostToStory = async (
  post: Post,
  currentUser: UserProfile,
  onStoryCreated?: (story: Story) => void
): Promise<Story> => {
  const firstSlide = post.mediaItems?.[0];
  const isVideo = Boolean(
    post.videoUrl || post.mediaType === 'video' || firstSlide?.type === 'video'
  );
  const videoUrl = isVideo ? post.videoUrl || firstSlide?.url : undefined;
  const coverUrl =
    post.coverImageUrl ||
    firstSlide?.coverImageUrl ||
    post.imageUrl ||
    firstSlide?.url ||
    '';

  const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 1000 * 60 * 60 * 24);
  const computedDuration = isVideo
    ? Math.max(5, Math.min(60, Math.round(post.duration || 15)))
    : 6;

  const newStory: Story = {
    id: storyId,
    authorId: currentUser.uid,
    authorUsername: currentUser.username,
    authorDisplayName: currentUser.displayName,
    authorPhotoURL: currentUser.photoURL,
    authorIsVerified: !!currentUser.isVerified,
    authorHasGoldCrown: !!currentUser.hasGoldCrown,
    imageUrl: coverUrl || videoUrl || '',
    mediaType: isVideo ? 'video' : 'image',
    videoUrl,
    coverImageUrl: isVideo ? coverUrl : undefined,
    audioUrl: post.audioUrl,
    audioTitle: post.audioTitle,
    audioMediaMeta: post.audioMediaMeta,
    textOverlay: post.overlayText || `@${post.authorUsername}`,
    overlayStyle: 'pill',
    textOverlays: post.textOverlays,
    stickerOverlays: post.stickerOverlays,
    drawStrokes: post.drawStrokes,
    videoFit: post.videoFit || 'contain',
    filter: post.filter,
    audience: 'public',
    trimStart: post.trimStart,
    trimEnd: post.trimEnd,
    muteOriginalAudio: post.muteOriginalAudio,
    duration: computedDuration,
    caption: post.caption ? `@${post.authorUsername}: ${post.caption.slice(0, 120)}` : `Shared from @${post.authorUsername}`,
    createdAt: now,
    expiresAt,
    viewsCount: 0,
    views: [],
  };

  const cleanData = sanitizeFirestoreData({
    ...newStory,
    authorPhotoURL: currentUser.photoURL || '',
    authorIsVerified: !!currentUser.isVerified,
    authorHasGoldCrown: !!currentUser.hasGoldCrown,
    createdAt: serverTimestamp(),
    expiresAt,
  });

  await setDoc(doc(db, 'stories', storyId), cleanData);

  try {
    const cached = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
    safeLocalStorageSet(
      'aissymon_custom_stories',
      JSON.stringify(
        compactStoriesForCache([newStory, ...cached.filter((s: any) => s.id !== newStory.id)], 15)
      )
    );
  } catch {}

  onStoryCreated?.(newStory);
  return newStory;
};
