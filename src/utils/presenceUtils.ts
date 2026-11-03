import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { UserProfile } from '../types';

/**
 * Calculates whether a user is currently online based on isOnline flag
 * and recent activity heartbeat (within last 90 seconds).
 */
export const isUserOnline = (user?: Partial<UserProfile> | null): boolean => {
  if (!user) return false;

  // If user explicitly navigated away or logged out
  if (user.isOnline === false) {
    if (!user.lastActive) return false;
    try {
      const timeMs = user.lastActive?.toDate 
        ? user.lastActive.toDate().getTime() 
        : new Date(user.lastActive).getTime();
      // Only keep online if there was an active event within the last 15s
      return !isNaN(timeMs) && (Date.now() - timeMs < 15_000);
    } catch {
      return false;
    }
  }

  // If user is marked online or boolean was true
  if (user.isOnline) {
    if (!user.lastActive) return true;
    try {
      const timeMs = user.lastActive?.toDate 
        ? user.lastActive.toDate().getTime() 
        : new Date(user.lastActive).getTime();
      
      if (!isNaN(timeMs)) {
        // Consider online if active within last 120 seconds (2 minutes)
        return Date.now() - timeMs < 120_000;
      }
    } catch {
      return true;
    }
    return true;
  }

  // Fallback if isOnline boolean was not set: check if heartbeat was within 90s
  if (user.lastActive) {
    try {
      const timeMs = user.lastActive?.toDate 
        ? user.lastActive.toDate().getTime() 
        : new Date(user.lastActive).getTime();
      
      if (!isNaN(timeMs)) {
        return Date.now() - timeMs < 90_000;
      }
    } catch {}
  }

  return false;
};

/**
 * Formats user's last activity into human readable string
 */
export const formatUserPresence = (user?: Partial<UserProfile> | null): string => {
  if (!user) return 'Offline';

  if (isUserOnline(user)) {
    return 'Active now';
  }

  if (!user.lastActive) {
    return 'Offline';
  }

  try {
    const timeMs = user.lastActive?.toDate 
      ? user.lastActive.toDate().getTime() 
      : new Date(user.lastActive).getTime();

    if (isNaN(timeMs)) return 'Offline';

    const diffSec = Math.floor((Date.now() - timeMs) / 1000);
    if (diffSec < 60) return 'Active just now';
    if (diffSec < 3600) return `Active ${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `Active ${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172800) return 'Active yesterday';
    return `Active ${new Date(timeMs).toLocaleDateString()}`;
  } catch {
    return 'Offline';
  }
};

/**
 * Updates a user's presence state in Firestore
 */
export const updateUserPresence = async (uid: string, online: boolean): Promise<void> => {
  if (!uid || uid.startsWith('demo_user_')) return;
  try {
    const userRef = doc(db, 'users', uid);
    await setDoc(userRef, {
      isOnline: online,
      lastActive: serverTimestamp(),
    }, { merge: true }).catch(() => {});
  } catch (err) {
    // Fail silently without breaking UI
  }
};
