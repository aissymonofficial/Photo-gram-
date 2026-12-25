import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInAnonymously,
  sendPasswordResetEmail,
  signOut, 
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  collection, 
  query, 
  where, 
  getDocs, 
  onSnapshot, 
  serverTimestamp,
  increment,
  runTransaction
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import { sanitizeFirestoreData } from '../utils/firestoreUtils';
import { saveDeviceAccount } from '../utils/deviceAccounts';
import { updateUserPresence } from '../utils/presenceUtils';
import { UserProfile } from '../types';
import { getDefaultAvatar } from '../utils/defaultAvatars';
import { safeLocalStorageSet, compactUsersForCache, compactProfileForStorage } from '../utils/safeStorage';

const ACTIVE_PROFILE_KEY = 'aissymon_active_profile';
const ACTIVE_PROFILE_BACKUP_KEY = 'aissymon_active_profile_backup';
const EXPLICIT_LOGOUT_KEY = 'aissymon_explicit_logout';

const readSavedActiveProfile = (): UserProfile | null => {
  try {
    if (localStorage.getItem(EXPLICIT_LOGOUT_KEY) === '1') return null;
  } catch {}
  const sources = [
    () => localStorage.getItem(ACTIVE_PROFILE_KEY),
    () => localStorage.getItem(ACTIVE_PROFILE_BACKUP_KEY),
    () => sessionStorage.getItem(ACTIVE_PROFILE_KEY),
  ];
  for (const getRaw of sources) {
    try {
      const saved = getRaw();
      if (!saved) continue;
      const parsed = JSON.parse(saved);
      if (parsed && parsed.uid && !String(parsed.uid).startsWith('demo_user_')) {
        return parsed;
      }
    } catch {}
  }
  return null;
};

const clearSavedActiveProfile = () => {
  try {
    localStorage.setItem(EXPLICIT_LOGOUT_KEY, '1');
    localStorage.removeItem(ACTIVE_PROFILE_KEY);
    localStorage.removeItem(ACTIVE_PROFILE_BACKUP_KEY);
    sessionStorage.removeItem(ACTIVE_PROFILE_KEY);
  } catch {}
};

const markSessionActive = () => {
  try {
    localStorage.removeItem(EXPLICIT_LOGOUT_KEY);
  } catch {}
};

const stripSensitiveUserFields = <T extends Record<string, any>>(user: T): T => {
  if (!user || typeof user !== 'object') return user;
  const { passwordHash: _ph, ...safe } = user;
  return safe as T;
};

// Purge any legacy plaintext credentials previously saved in localStorage
const purgeLegacyCredentialVault = () => {
  try {
    localStorage.removeItem('aissymon_user_credentials');
    localStorage.removeItem('aissymon_credentials');
  } catch {}
};

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  followingIds: string[];
  savedPostIds: string[];
  likedPostIds: string[];
  allAccounts: UserProfile[];
  usersSynced: boolean;
  isMandatoryAdminFollow: (targetUid: string) => boolean;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  resetPassword: (identifier: string, newPass: string) => Promise<void>;
  signupWithEmail: (email: string, pass: string, username: string, displayName: string, photoURL?: string) => Promise<UserProfile>;
  checkUsernameAvailability: (username: string, excludeUid?: string) => Promise<{ available: boolean; reason?: string }>;
  searchUsersByUsername: (queryText: string) => Promise<UserProfile[]>;
  loginWithGoogle: () => Promise<void>;
  loginAsDemoUser: (user: UserProfile) => void;
  switchUserAccount: (uid: string) => boolean;
  logout: () => Promise<void>;
  logoutUser: (uid?: string) => Promise<void>;
  logoutAll: () => Promise<void>;
  updateUserProfile: (data: Partial<UserProfile>) => Promise<void>;
  updateAnyUserProfile: (targetUid: string, data: Partial<UserProfile>) => Promise<void>;
  updateUserRole: (targetUid: string, role: 'admin' | 'user') => Promise<void>;
  toggleLikePost: (postId: string, postAuthorId?: string, postImageUrl?: string) => Promise<boolean>;
  toggleFollow: (targetUserId: string) => Promise<boolean>;
  removeFollower: (followerUid: string) => Promise<void>;
  toggleSavePost: (postId: string) => Promise<boolean>;
  blockedUsers: string[];
  restrictedUsers: string[];
  mutedUsers: string[];
  blockUser: (targetUserId: string) => Promise<void>;
  unblockUser: (targetUserId: string) => Promise<void>;
  restrictUser: (targetUserId: string) => Promise<void>;
  unrestrictUser: (targetUserId: string) => Promise<void>;
  muteUser: (targetUserId: string) => Promise<void>;
  unmuteUser: (targetUserId: string) => Promise<void>;
  addHiddenWord: (word: string) => Promise<void>;
  removeHiddenWord: (word: string) => Promise<void>;
  deactivateAccount: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  removeAccountByAdmin: (targetUid: string) => Promise<void>;
  toggleGoldCrown: (targetUserId: string, active: boolean) => Promise<void>;
  toggleMandatoryAdminFollow: (adminUserId: string, active: boolean) => Promise<void>;
  isLoggedIn: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => readSavedActiveProfile());

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [rawFollowingDocs, setRawFollowingDocs] = useState<Array<{ docId: string; followingId: string }>>([]);
  const [usersSynced, setUsersSynced] = useState<boolean>(false);
  const cleanedOrphanFollowDocIdsRef = useRef<Set<string>>(new Set());
  const explicitLogoutInFlightRef = useRef<boolean>(false);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);

  // Mandatory admin UID cache
  const [mandatoryAdminUids, setMandatoryAdminUids] = useState<string[]>([]);

  // All registered accounts loaded from Firestore & persisted
  const [allAccounts, setAllAccounts] = useState<UserProfile[]>(() => {
    try {
      const saved = localStorage.getItem('aissymon_registered_accounts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const map = new Map<string, UserProfile>();
          parsed.forEach((u) => {
            if (u && u.uid && !u.uid.startsWith('demo_user_')) {
              map.set(u.uid, u);
            }
          });
          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const validUserIdSet = useMemo(() => {
    const ids = new Set<string>();
    allAccounts.forEach(u => {
      if (u?.uid) ids.add(u.uid);
    });
    if (currentUser?.uid) ids.add(currentUser.uid);
    return ids;
  }, [allAccounts, currentUser?.uid]);

  // Authoritative real-time following list: excludes self-follows and deleted/non-existent users
  const followingIds = useMemo(() => {
    const unique = new Set<string>();
    rawFollowingDocs.forEach(({ followingId }) => {
      if (!followingId || followingId === currentUser?.uid) return;
      if (usersSynced && validUserIdSet.size > 0 && !validUserIdSet.has(followingId)) return;
      unique.add(followingId);
    });
    return Array.from(unique);
  }, [rawFollowingDocs, currentUser?.uid, usersSynced, validUserIdSet]);

  // Auto-clean orphaned/self-follow Firestore docs belonging to currentUser after live users list settles
  useEffect(() => {
    if (
      !usersSynced ||
      !firebaseUser?.uid ||
      firebaseUser.isAnonymous ||
      !currentUser?.uid ||
      validUserIdSet.size === 0
    ) {
      return;
    }

    const orphans = rawFollowingDocs.filter(
      ({ docId, followingId }) =>
        docId &&
        !cleanedOrphanFollowDocIdsRef.current.has(docId) &&
        (!followingId || followingId === currentUser.uid || !validUserIdSet.has(followingId))
    );

    if (orphans.length === 0) return;

    const timer = window.setTimeout(() => {
      orphans.forEach(({ docId }) => {
        if (cleanedOrphanFollowDocIdsRef.current.has(docId)) return;
        cleanedOrphanFollowDocIdsRef.current.add(docId);
        deleteDoc(doc(db, 'follows', docId)).catch((err) => {
          console.warn('Orphan follow cleanup note:', docId, err);
        });
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [rawFollowingDocs, usersSynced, firebaseUser?.uid, firebaseUser?.isAnonymous, currentUser?.uid, validUserIdSet]);

  // Sync custom accounts to localStorage and isolated device accounts
  const saveCustomAccount = (account: UserProfile) => {
    if (!account?.uid || account.uid.startsWith('demo_user_')) return;
    
    // Save to this physical device's isolated storage
    saveDeviceAccount(account);

    setAllAccounts(prev => {
      const filteredPrev = prev.filter(u => u && u.uid && !u.uid.startsWith('demo_user_'));
      const exists = filteredPrev.some(u => u.uid === account.uid);
      const updated = exists ? filteredPrev.map(u => u.uid === account.uid ? account : u) : [account, ...filteredPrev];
      try {
        safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(updated)));
        window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  // Purge any legacy plaintext credentials on startup & sync current user state safely
  useEffect(() => {
    purgeLegacyCredentialVault();
  }, []);

  useEffect(() => {
    if (currentUser && !currentUser.uid.startsWith('demo_user_')) {
      markSessionActive();
      const safeCurrent = compactProfileForStorage(stripSensitiveUserFields(currentUser));
      const serialized = JSON.stringify(safeCurrent);
      safeLocalStorageSet(ACTIVE_PROFILE_KEY, serialized);
      safeLocalStorageSet(ACTIVE_PROFILE_BACKUP_KEY, serialized);
      try {
        sessionStorage.setItem(ACTIVE_PROFILE_KEY, serialized);
      } catch {}
      saveDeviceAccount(safeCurrent);
    }
  }, [currentUser]);

  // Real-time online presence heartbeat (gated on authenticated non-anonymous Firebase session)
  useEffect(() => {
    if (
      !currentUser?.uid ||
      !firebaseUser?.uid ||
      firebaseUser.isAnonymous ||
      currentUser.uid.startsWith('demo_user_')
    ) {
      return;
    }
    const uid = currentUser.uid;

    // Immediately mark active
    void updateUserPresence(uid, true);

    // Continuous heartbeat every 25 seconds
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void updateUserPresence(uid, true);
      }
    }, 25_000);

    let hideTimeout: any = null;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (hideTimeout) clearTimeout(hideTimeout);
        void updateUserPresence(uid, true);
      } else {
        // Only mark offline if hidden for more than 45 seconds (avoids flickering during gallery picking or keyboard popup)
        hideTimeout = setTimeout(() => {
          void updateUserPresence(uid, false);
        }, 45_000);
      }
    };

    const handleFocus = () => {
      if (hideTimeout) clearTimeout(hideTimeout);
      void updateUserPresence(uid, true);
    };

    const handleBeforeUnload = () => {
      void updateUserPresence(uid, false);
    };

    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      if (hideTimeout) clearTimeout(hideTimeout);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [currentUser?.uid, firebaseUser?.uid, firebaseUser?.isAnonymous]);

  // Sync followingIds, savedPostIds, and likedPostIds to localStorage
  useEffect(() => {
    safeLocalStorageSet('aissymon_following_ids', JSON.stringify(followingIds));
  }, [followingIds]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_saved_post_ids', JSON.stringify(savedPostIds));
  }, [savedPostIds]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_liked_post_ids', JSON.stringify(likedPostIds));
  }, [likedPostIds]);

  // Ensure Firebase Auth session stays active & auto-restore signed-in user profile without overwriting real sessions
  useEffect(() => {
    let cancelled = false;
    let anonFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let sawRealFirebaseUser = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);

    const ensureGuestAnonSession = async () => {
      if (cancelled || sawRealFirebaseUser) return;
      if (auth.currentUser) return;
      try {
        await signInAnonymously(auth);
      } catch (anonErr) {
        console.warn('Anonymous auth note:', anonErr);
      }
    };

    const bootstrapAuth = async () => {
      try {
        if (typeof (auth as any).authStateReady === 'function') {
          await (auth as any).authStateReady();
        }
      } catch {}
      if (cancelled) return;
      if (auth.currentUser) {
        if (!auth.currentUser.isAnonymous) {
          sawRealFirebaseUser = true;
        }
        return;
      }

      // If a real user profile is already saved locally, give persistence extra time to finish
      // restoring before falling back to anonymous guest auth.
      const savedProfile = readSavedActiveProfile();
      if (savedProfile && !explicitLogoutInFlightRef.current) {
        anonFallbackTimer = setTimeout(() => {
          void ensureGuestAnonSession();
        }, 2500);
        return;
      }

      await ensureGuestAnonSession();
    };

    void bootstrapAuth();

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      setFirebaseUser(user);

      // Keep real authenticated user signed in across refreshes, reloads, and updates
      if (user && !user.isAnonymous) {
        sawRealFirebaseUser = true;
        if (anonFallbackTimer) {
          clearTimeout(anonFallbackTimer);
          anonFallbackTimer = null;
        }

        if (!explicitLogoutInFlightRef.current) {
          markSessionActive();
          const existingSaved = readSavedActiveProfile();
          if (existingSaved && existingSaved.uid === user.uid) {
            setCurrentUser((existing) =>
              existing && existing.uid === user.uid ? existing : existingSaved
            );
          }

          try {
            const needRemoteRestore = !existingSaved || existingSaved.uid !== user.uid;
            if (needRemoteRestore) {
              const userDoc = await getDoc(doc(db, 'users', user.uid));
              let restored: UserProfile | undefined = userDoc.exists()
                ? stripSensitiveUserFields({ ...(userDoc.data() as UserProfile), uid: user.uid })
                : undefined;
              if (!restored && user.email) {
                const cleanEmail = user.email.trim().toLowerCase();
                restored = await findFirestoreUserByEmail(user.email, cleanEmail);
              }
              if (
                !cancelled &&
                restored &&
                restored.accountStatus !== 'banned' &&
                restored.accountStatus !== 'suspended' &&
                restored.accountStatus !== 'deactivated'
              ) {
                markSessionActive();
                setCurrentUser(restored);
                saveCustomAccount(restored);
              }
            }
          } catch (restoreErr) {
            console.warn('Session profile restore note:', restoreErr);
          }
        }
      }
    });

    return () => {
      cancelled = true;
      if (anonFallbackTimer) {
        clearTimeout(anonFallbackTimer);
      }
      unsubAuth();
    };
  }, []);

  // Real-time Firestore sync for active user's likes, follows & saved posts
  useEffect(() => {
    if (!currentUser?.uid) {
      setLikedPostIds([]);
      setRawFollowingDocs([]);
      setSavedPostIds([]);
      cleanedOrphanFollowDocIdsRef.current.clear();
      return;
    }
    if (!firebaseUser?.uid) return;

    try {
      // 1. Real-time deterministic likes listener
      const likesQuery = query(collection(db, 'likes'), where('userId', '==', currentUser.uid));
      const unsubLikes = onSnapshot(likesQuery, (snapshot) => {
        const lIds = new Set<string>();
        snapshot.forEach(d => {
          const data = d.data();
          if (data && data.postId) {
            lIds.add(data.postId);
          }
        });
        setLikedPostIds(Array.from(lIds));
      }, (err) => {
        console.warn('Real-time likes sync note:', err);
      });

      // 2. Real-time follows listener (track doc IDs so orphaned/self/legacy docs can be purged)
      const followsQuery = query(collection(db, 'follows'), where('followerId', '==', currentUser.uid));
      const unsubFollows = onSnapshot(followsQuery, (snapshot) => {
        const docs: Array<{ docId: string; followingId: string }> = [];
        snapshot.forEach(d => {
          const data = d.data();
          const followingId = data?.followingId ? String(data.followingId) : '';
          docs.push({ docId: d.id, followingId });
        });
        setRawFollowingDocs(docs);
      }, (err) => {
        console.warn('Real-time follows sync note:', err);
      });

      // 3. Real-time saved posts listener (non-anonymous only per firestore.rules)
      let unsubSaved: (() => void) | undefined;
      if (!firebaseUser.isAnonymous) {
        const savedQuery = query(collection(db, 'savedPosts'), where('userId', '==', currentUser.uid));
        unsubSaved = onSnapshot(savedQuery, (snapshot) => {
          const sIds = new Set<string>();
          snapshot.forEach(d => {
            const data = d.data();
            if (data && data.postId) {
              sIds.add(data.postId);
            }
          });
          setSavedPostIds(Array.from(sIds));
        }, (err) => {
          console.warn('Real-time saved sync note:', err);
        });
      } else {
        setSavedPostIds([]);
      }

      // 4. Real-time listener for current user's profile updates in Firestore
      const userDocRef = doc(db, 'users', currentUser.uid);
      const unsubUser = onSnapshot(userDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = stripSensitiveUserFields(docSnap.data() as UserProfile);
          if (data.accountStatus === 'banned' || data.accountStatus === 'suspended') {
            clearSavedActiveProfile();
            setCurrentUser(null);
            void signOut(auth).catch(() => {});
            return;
          }
          setCurrentUser(prev => prev ? { ...prev, ...data } : data);
        }
      }, (err) => {
        console.warn('User profile sync note:', err);
      });

      return () => {
        unsubLikes();
        unsubFollows();
        unsubSaved?.();
        unsubUser();
      };
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid, firebaseUser?.uid, firebaseUser?.isAnonymous]);

  // Global Real-time Firestore Collection Listener for registered users (gated on authenticated session)
  useEffect(() => {
    if (!firebaseUser) {
      setUsersSynced(false);
      return;
    }
    try {
      const usersColRef = collection(db, 'users');
      const unsub = onSnapshot(usersColRef, (snapshot) => {
        const usersMap = new Map<string, UserProfile>();
        snapshot.forEach((docSnap) => {
          const docData = stripSensitiveUserFields(docSnap.data());
          const uid = docData?.uid || docSnap.id;
          if (uid) {
            usersMap.set(uid, { ...docData, uid } as UserProfile);
          }
        });

        const isAuthoritative = usersMap.size > 0 && !snapshot.metadata.fromCache;
        if (isAuthoritative) {
          setUsersSynced(true);
        }

        // Use authoritative server list when live (prevents deleted accounts lingering in lists/counts)
        setAllAccounts(prev => {
          const map = new Map<string, UserProfile>();
          if (!isAuthoritative) {
            prev.forEach(u => map.set(u.uid, stripSensitiveUserFields(u)));
          }
          usersMap.forEach((u, uid) => {
            const existing = prev.find(p => p.uid === uid);
            map.set(uid, stripSensitiveUserFields({ ...existing, ...u }));
          });
          const merged = Array.from(map.values());
          safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(merged)));

          // Update currentUser strictly by UID match so another account doc can never overwrite currentUser.uid
          setCurrentUser((curr) => {
            if (!curr) return null;
            const updated = merged.find(u => u.uid === curr.uid);
            if (updated) {
              return stripSensitiveUserFields({ ...curr, ...updated });
            }
            return curr;
          });

          return merged;
        });
      }, (err) => {
        console.warn('Realtime users collection sync warning:', err.message);
      });

      return () => unsub();
    } catch (e) {
      console.warn('Snapshot listener error:', e);
    }
  }, [firebaseUser?.uid]);

  const findFirestoreUsersByEmail = async (rawTrimmedEmail: string, lowerEmail: string): Promise<UserProfile[]> => {
    const candidatesMap = new Map<string, UserProfile>();
    const addCandidate = (raw: any, fallbackId?: string) => {
      if (!raw) return;
      const safe = stripSensitiveUserFields(raw);
      const uid = String(safe.uid || fallbackId || '');
      if (!uid) return;
      if (!candidatesMap.has(uid)) {
        candidatesMap.set(uid, { ...safe, uid } as UserProfile);
      }
    };

    try {
      const [snapLower, snapEmailLower] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('email', '==', lowerEmail))),
        getDocs(query(collection(db, 'users'), where('emailLower', '==', lowerEmail))),
      ]);
      snapLower.forEach((d) => addCandidate(d.data(), d.id));
      snapEmailLower.forEach((d) => addCandidate(d.data(), d.id));

      if (rawTrimmedEmail !== lowerEmail) {
        const snapRaw = await getDocs(query(collection(db, 'users'), where('email', '==', rawTrimmedEmail)));
        snapRaw.forEach((d) => addCandidate(d.data(), d.id));
      }
    } catch (dbErr) {
      console.warn('Firestore email lookup note:', dbErr);
    }

    return Array.from(candidatesMap.values()).sort((a, b) => {
      const aActive = !a.accountStatus || a.accountStatus === 'active' ? 0 : 1;
      const bActive = !b.accountStatus || b.accountStatus === 'active' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      const aFb = a.uid && !a.uid.startsWith('user_') ? 0 : 1;
      const bFb = b.uid && !b.uid.startsWith('user_') ? 0 : 1;
      return aFb - bFb;
    });
  };

  const findFirestoreUserByEmail = async (rawTrimmedEmail: string, lowerEmail: string): Promise<UserProfile | undefined> => {
    const list = await findFirestoreUsersByEmail(rawTrimmedEmail, lowerEmail);
    return list[0];
  };

  const loginWithEmail = async (emailInput: string, pass: string) => {
    const rawTrimmed = emailInput.trim();
    const cleanEmail = rawTrimmed.toLowerCase();
    const cleanPass = pass.trim();

    if (!cleanEmail) {
      throw new Error('Please enter your email address.');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      throw new Error('Please enter a valid email address (e.g. name@example.com). Logging in with a username is not permitted.');
    }

    if (!cleanPass && !pass) {
      throw new Error('Please enter your password.');
    }

    let fbCredUser: FirebaseUser | null = null;
    try {
      const candidates = pass !== cleanPass ? [pass, cleanPass] : [cleanPass];
      let lastErr: any = null;
      for (const candidate of candidates) {
        if (!candidate) continue;
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, candidate);
          fbCredUser = cred.user;
          break;
        } catch (err: any) {
          lastErr = err;
          if (err?.code !== 'auth/wrong-password' && err?.code !== 'auth/invalid-credential') {
            break;
          }
        }
      }
      if (!fbCredUser && lastErr) {
        throw lastErr;
      }
    } catch (fbErr: any) {
      const fbCode = fbErr?.code;
      if (fbCode === 'auth/wrong-password' || fbCode === 'auth/invalid-credential') {
        throw new Error('ইমেইল বা পাসওয়ার্ড সঠিক নয়। পাসওয়ার্ড ভুলে গেলে নিচে "Forgot Password?" ব্যবহার করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।');
      }
      if (fbCode === 'auth/user-not-found') {
        throw new Error('No registered account found with this email address. Please sign up.');
      }
      if (fbCode === 'auth/user-disabled') {
        throw new Error('This account has been banned due to Community Guidelines violations.');
      }
      if (fbCode === 'auth/too-many-requests') {
        throw new Error('অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
      }
      throw new Error(fbErr?.message || 'লগইন সম্পন্ন করা যায়নি।');
    }

    if (!fbCredUser) {
      throw new Error('লগইন সেশন যাচাই করা যায়নি।');
    }

    let isAuthorizedFirebaseAdmin = false;
    try {
      const adminDoc = await getDoc(doc(db, 'adminUsers', fbCredUser.uid));
      if (adminDoc.exists()) {
        isAuthorizedFirebaseAdmin = true;
      } else if (fbCredUser.email) {
        const adminByEmail = await getDoc(doc(db, 'adminUsers', fbCredUser.email.toLowerCase().trim()));
        if (adminByEmail.exists()) isAuthorizedFirebaseAdmin = true;
      }
    } catch {}

    const userDoc = await getDoc(doc(db, 'users', fbCredUser.uid));
    let resolvedRaw: UserProfile | undefined = userDoc.exists()
      ? stripSensitiveUserFields({ ...(userDoc.data() as UserProfile), uid: fbCredUser.uid })
      : await findFirestoreUserByEmail(rawTrimmed, cleanEmail);

    if (resolvedRaw) {
      if (resolvedRaw.accountStatus === 'banned') {
        await signOut(auth).catch(() => {});
        throw new Error('This account has been banned due to Community Guidelines violations.');
      }
      if (resolvedRaw.accountStatus === 'suspended') {
        await signOut(auth).catch(() => {});
        throw new Error('This account is temporarily suspended.');
      }
      if (resolvedRaw.accountStatus === 'deactivated') {
        await signOut(auth).catch(() => {});
        throw new Error('This account is deactivated. Please register or contact support.');
      }

      const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(resolvedRaw.role?.toLowerCase()?.trim() || '');
      const resolvedProfile: UserProfile = stripSensitiveUserFields({
        ...resolvedRaw,
        email: resolvedRaw.email?.toLowerCase().trim() || cleanEmail,
        ...((isDocAdmin || isAuthorizedFirebaseAdmin) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {}),
      });
      explicitLogoutInFlightRef.current = false;
      markSessionActive();
      setCurrentUser(resolvedProfile);
      saveCustomAccount(resolvedProfile);
      return;
    }

    const derivedUsername = (fbCredUser.email?.split('@')[0] || `user_${fbCredUser.uid.slice(0, 5)}`).toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const fallbackProfile: UserProfile = {
      uid: fbCredUser.uid,
      username: derivedUsername,
      displayName: fbCredUser.displayName || derivedUsername,
      email: (fbCredUser.email || cleanEmail).toLowerCase(),
      photoURL: fbCredUser.photoURL || getDefaultAvatar(fbCredUser.uid),
      bio: isAuthorizedFirebaseAdmin ? 'Official Platform Administrator ✨' : 'Creative storyteller on Social City ✨',
      website: '',
      pronouns: '',
      gender: '',
      isVerified: isAuthorizedFirebaseAdmin,
      hasGoldCrown: isAuthorizedFirebaseAdmin,
      role: isAuthorizedFirebaseAdmin ? 'admin' : 'user',
      isMandatoryFollow: false,
      accountStatus: 'active',
      isPrivate: false,
      postsCount: 0,
      followersCount: 0,
      followingCount: 0,
      createdAt: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, 'users', fbCredUser.uid), sanitizeFirestoreData({
        ...fallbackProfile,
        emailLower: cleanEmail,
        usernameLower: derivedUsername,
        firebaseAuthCreated: true,
        createdAt: serverTimestamp(),
      }));
    } catch (saveErr) {
      console.warn('Could not save fallback profile to Firestore:', saveErr);
    }
    explicitLogoutInFlightRef.current = false;
    markSessionActive();
    setCurrentUser(fallbackProfile);
    saveCustomAccount(fallbackProfile);
  };

  const resetPassword = async (identifier: string, _newPass: string) => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      throw new Error('অনুগ্রহ করে আপনার নিবন্ধিত ইমেইল ঠিকানা দিন।');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    let targetEmail = emailRegex.test(cleanId) ? cleanId.toLowerCase() : '';

    if (!targetEmail) {
      const normalizedQuery = cleanId.toLowerCase().replace(/^@/, '');
      const matched = allAccounts.find(
        acc => acc.username?.toLowerCase().trim() === normalizedQuery && acc.email
      );
      if (matched?.email) {
        targetEmail = matched.email.trim().toLowerCase();
      } else {
        try {
          const q = query(collection(db, 'users'), where('username', '==', normalizedQuery));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const data = snap.docs[0].data();
            if (data?.email) targetEmail = String(data.email).trim().toLowerCase();
          }
        } catch {}
      }
    }

    if (!targetEmail) {
      throw new Error('পাসওয়ার্ড রিসেট লিংক পেতে একটি সঠিক নিবন্ধিত ইমেইল ঠিকানা দিন।');
    }

    try {
      await sendPasswordResetEmail(auth, targetEmail);
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/user-not-found') {
        throw new Error('এই ইমেইল দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি। অনুগ্রহ করে সাইন আপ করুন।');
      }
      if (code === 'auth/invalid-email') {
        throw new Error('সঠিক ইমেইল ঠিকানা দিন।');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('কিছুক্ষণ পর আবার পাসওয়ার্ড রিসেট করার চেষ্টা করুন।');
      }
      throw new Error(err?.message || 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।');
    }
  };

  const signupWithEmail = async (
    email: string, 
    pass: string, 
    username: string, 
    displayName: string,
    photoURL?: string
  ): Promise<UserProfile> => {
    const cleanEmail = email.trim();
    const cleanPass = pass.trim();
    const rawUsername = username.trim();
    const cleanDisplayName = displayName.trim();

    // 1. Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      throw new Error('Please enter a valid email address (e.g. name@gmail.com).');
    }

    // 2. Username format validation
    const cleanUsername = rawUsername.toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (!cleanUsername || cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters long and contain only letters, numbers, underscores or dots.');
    }

    // 3. Password length validation (Strict min 8 characters)
    if (!cleanPass || cleanPass.length < 8) {
      throw new Error('Password must be at least 8 characters long (পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে).');
    }

    const normEmail = cleanEmail.toLowerCase();
    const normUsername = cleanUsername.toLowerCase();

    const isUsernameTaken = allAccounts.some(acc => acc.username?.toLowerCase().trim() === normUsername);
    if (isUsernameTaken) {
      throw new Error(`This username (@${cleanUsername}) is already taken. Please choose another username.`);
    }

    // Check Firestore username uniqueness
    try {
      const [snapUser, snapUserLower] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('username', '==', cleanUsername))),
        getDocs(query(collection(db, 'users'), where('usernameLower', '==', cleanUsername))),
      ]);
      if (!snapUser.empty || !snapUserLower.empty) {
        throw new Error(`This username (@${cleanUsername}) is already taken. Please choose another username.`);
      }
    } catch (dbCheckErr: any) {
      if (dbCheckErr?.message && dbCheckErr.message.includes('already taken')) {
        throw dbCheckErr;
      }
    }

    // Mandatory Firebase Auth user creation (never mint synthetic local UIDs)
    let uid = '';
    try {
      const res = await createUserWithEmailAndPassword(auth, normEmail, cleanPass);
      uid = res.user.uid;
    } catch (fbErr: any) {
      const fbCode = fbErr?.code;
      if (fbCode === 'auth/email-already-in-use') {
        throw new Error('This email address is already registered. Please log in with your password.');
      }
      if (fbCode === 'auth/invalid-email') {
        throw new Error('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা দিন।');
      }
      if (fbCode === 'auth/weak-password') {
        throw new Error('পাসওয়ার্ড আরও শক্তিশালী করুন (কমপক্ষে ৮ অক্ষর)।');
      }
      throw new Error(fbErr?.message || 'অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।');
    }

    if (!uid) {
      throw new Error('অ্যাকাউন্ট ভেরিফিকেশন সম্পন্ন হয়নি।');
    }

    // Check if this new user UID or email was granted admin in Firebase adminUsers collection
    let isAuthorizedNewAdmin = false;
    try {
      const adminDoc = await getDoc(doc(db, 'adminUsers', uid));
      if (adminDoc.exists()) {
        isAuthorizedNewAdmin = true;
      } else {
        const adminByEmail = await getDoc(doc(db, 'adminUsers', normEmail));
        if (adminByEmail.exists()) isAuthorizedNewAdmin = true;
      }
    } catch {}

    const newProfile: UserProfile = {
      uid,
      username: normUsername,
      displayName: cleanDisplayName || normUsername,
      email: normEmail,
      photoURL: photoURL || getDefaultAvatar(uid),
      bio: isAuthorizedNewAdmin ? 'Official Platform Administrator ✨' : 'Creative storyteller on Social City ✨',
      website: '',
      pronouns: '',
      gender: '',
      isVerified: isAuthorizedNewAdmin,
      hasGoldCrown: isAuthorizedNewAdmin,
      role: isAuthorizedNewAdmin ? 'admin' : 'user',
      isMandatoryFollow: false,
      accountStatus: 'active',
      isPrivate: false,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      totalLikesCount: 0,
      createdAt: new Date(),
    };

    try {
      await setDoc(doc(db, 'users', uid), sanitizeFirestoreData({
        ...newProfile,
        emailLower: normEmail,
        usernameLower: normUsername,
        firebaseAuthCreated: true,
        createdAt: serverTimestamp(),
      }));
    } catch (dbErr) {
      console.warn('Firestore doc creation note:', dbErr);
    }

    explicitLogoutInFlightRef.current = false;
    markSessionActive();
    setCurrentUser(newProfile);
    saveCustomAccount(newProfile);
    return newProfile;
  };

  const loginWithGoogle = async () => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        const cleanGoogleEmail = (res.user.email || '').trim().toLowerCase();
        // Check if user was granted admin in adminUsers collection
        let isAuthorizedFromAdminDb = false;
        try {
          const adminDoc = await getDoc(doc(db, 'adminUsers', res.user.uid));
          if (adminDoc.exists()) {
            isAuthorizedFromAdminDb = true;
          } else if (cleanGoogleEmail) {
            const adminByEmail = await getDoc(doc(db, 'adminUsers', cleanGoogleEmail));
            if (adminByEmail.exists()) isAuthorizedFromAdminDb = true;
          }
        } catch (e) {}

        const userDoc = await getDoc(doc(db, 'users', res.user.uid));
        if (userDoc.exists()) {
          const profile = stripSensitiveUserFields(userDoc.data() as UserProfile);
          if (profile.accountStatus === 'banned') {
            await signOut(auth).catch(() => {});
            throw new Error('This account has been banned due to Community Guidelines violations.');
          }
          if (profile.accountStatus === 'suspended') {
            await signOut(auth).catch(() => {});
            throw new Error('This account is temporarily suspended.');
          }
          if (profile.accountStatus === 'deactivated') {
            await signOut(auth).catch(() => {});
            throw new Error('This account is deactivated. Please register or contact support.');
          }
          const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(profile.role?.toLowerCase()?.trim() || '');
          const resolvedProfile: UserProfile = {
            ...profile,
            uid: profile.uid || res.user.uid,
            ...((isDocAdmin || isAuthorizedFromAdminDb) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
          };
          explicitLogoutInFlightRef.current = false;
          markSessionActive();
          setCurrentUser(resolvedProfile);
          saveCustomAccount(resolvedProfile);
        } else {
          // Recover an existing account registered with the same email under another UID before creating a new profile
          const existingByEmail = cleanGoogleEmail
            ? await findFirestoreUserByEmail(res.user.email || cleanGoogleEmail, cleanGoogleEmail)
            : undefined;
          if (existingByEmail) {
            if (existingByEmail.accountStatus === 'banned') {
              await signOut(auth).catch(() => {});
              throw new Error('This account has been banned due to Community Guidelines violations.');
            }
            if (existingByEmail.accountStatus === 'suspended') {
              await signOut(auth).catch(() => {});
              throw new Error('This account is temporarily suspended.');
            }
            if (existingByEmail.accountStatus === 'deactivated') {
              await signOut(auth).catch(() => {});
              throw new Error('This account is deactivated. Please register or contact support.');
            }
            const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(existingByEmail.role?.toLowerCase()?.trim() || '');
            const resolvedProfile: UserProfile = {
              ...existingByEmail,
              ...((isDocAdmin || isAuthorizedFromAdminDb) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
            };
            explicitLogoutInFlightRef.current = false;
            markSessionActive();
            setCurrentUser(resolvedProfile);
            saveCustomAccount(resolvedProfile);
            return;
          }

          const derivedUsername = (cleanGoogleEmail.split('@')[0] || `user_${res.user.uid.slice(0, 6)}`).toLowerCase().replace(/[^a-z0-9_.]/g, '') || `user_${res.user.uid.slice(0, 6)}`;
          const newProfile: UserProfile = {
            uid: res.user.uid,
            username: derivedUsername,
            displayName: res.user.displayName || derivedUsername,
            email: cleanGoogleEmail,
            photoURL: res.user.photoURL || getDefaultAvatar(res.user.uid),
            bio: isAuthorizedFromAdminDb ? 'Official Platform Administrator ✨' : 'Creative storyteller on Social City ✨',
            website: '',
            pronouns: '',
            gender: '',
            isVerified: isAuthorizedFromAdminDb,
            hasGoldCrown: isAuthorizedFromAdminDb,
            role: isAuthorizedFromAdminDb ? 'admin' : 'user',
            isMandatoryFollow: false,
            accountStatus: 'active',
            isPrivate: false,
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            totalLikesCount: 0,
            createdAt: new Date(),
          };
          await setDoc(doc(db, 'users', res.user.uid), sanitizeFirestoreData({
            ...newProfile,
            emailLower: cleanGoogleEmail,
            usernameLower: derivedUsername,
            firebaseAuthCreated: true,
            createdAt: serverTimestamp(),
          }));
          explicitLogoutInFlightRef.current = false;
          markSessionActive();
          setCurrentUser(newProfile);
          saveCustomAccount(newProfile);
        }
      }
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        throw new Error('Google সাইন-ইন বাতিল করা হয়েছে।');
      }
      throw new Error(err?.message || 'Google দিয়ে লগইন করা যায়নি।');
    }
  };

  const loginAsDemoUser = (_user: UserProfile) => {
    // Disabled
  };

  const switchUserAccount = (uid: string): boolean => {
    const targetUser = allAccounts.find(u => u.uid === uid);
    if (
      targetUser &&
      !targetUser.uid.startsWith('demo_user_') &&
      auth.currentUser &&
      !auth.currentUser.isAnonymous &&
      auth.currentUser.uid === uid
    ) {
      markSessionActive();
      setCurrentUser(stripSensitiveUserFields(targetUser));
      return true;
    }
    return false;
  };

  const logoutUser = async (_uid?: string) => {
    const activeUid = currentUser?.uid;
    explicitLogoutInFlightRef.current = true;
    clearSavedActiveProfile();
    setCurrentUser(null);
    try {
      if (activeUid) {
        await updateUserPresence(activeUid, false);
      }
      await signOut(auth);
    } catch (e) {
      console.error(e);
    } finally {
      explicitLogoutInFlightRef.current = false;
    }
  };

  const logoutAll = async () => {
    const activeUid = currentUser?.uid;
    explicitLogoutInFlightRef.current = true;
    clearSavedActiveProfile();
    setCurrentUser(null);
    try {
      if (activeUid) {
        await updateUserPresence(activeUid, false);
      }
      await signOut(auth);
    } catch (e) {
      console.error(e);
    } finally {
      explicitLogoutInFlightRef.current = false;
    }
  };

  const checkUsernameAvailability = async (
    rawUsername: string,
    excludeUid?: string
  ): Promise<{ available: boolean; reason?: string }> => {
    const clean = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');

    if (!clean) {
      return { available: false, reason: 'Username cannot be empty' };
    }
    if (clean.length < 3) {
      return { available: false, reason: 'Must be at least 3 characters' };
    }
    if (clean.length > 30) {
      return { available: false, reason: 'Maximum 30 characters' };
    }
    if (!/^[a-z0-9_.]+$/.test(clean)) {
      return { available: false, reason: 'Only letters, numbers, underscores and dots allowed' };
    }

    // 1. Check in local accounts cache
    const matchInLocal = allAccounts.find(
      u => u.uid !== excludeUid && u.username?.toLowerCase().trim() === clean
    );
    if (matchInLocal) {
      return { available: false, reason: 'is not available' };
    }

    // 2. Query Firestore directly for real-time guarantee
    try {
      const [snap, snapLower] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('username', '==', clean))),
        getDocs(query(collection(db, 'users'), where('usernameLower', '==', clean))),
      ]);
      const conflict =
        snap.docs.some(d => d.id !== excludeUid) ||
        snapLower.docs.some(d => d.id !== excludeUid);
      if (conflict) {
        return { available: false, reason: 'is not available' };
      }
    } catch (err) {
      console.warn('Firestore username check note:', err);
    }

    return { available: true, reason: 'is available' };
  };

  const searchUsersByUsername = async (queryText: string): Promise<UserProfile[]> => {
    const clean = queryText.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return [];

    const userMap = new Map<string, UserProfile>();

    // 1. In-memory accounts search
    allAccounts.forEach(u => {
      const uName = (u.username || '').toLowerCase();
      const dName = (u.displayName || '').toLowerCase();
      if (uName.includes(clean) || dName.includes(clean)) {
        userMap.set(u.uid, u);
      }
    });

    // 2. Real-time Firestore search fallback
    try {
      const usersRef = collection(db, 'users');
      // Exact match query
      const exactQ = query(usersRef, where('username', '==', clean));
      const exactSnap = await getDocs(exactQ);
      exactSnap.forEach(d => {
        const data = d.data() as UserProfile;
        if (data && data.uid) {
          userMap.set(data.uid, data);
        }
      });

      // Range prefix query
      const q = query(
        usersRef,
        where('username', '>=', clean),
        where('username', '<=', clean + '\uf8ff')
      );
      const snap = await getDocs(q);
      snap.forEach(d => {
        const docData = stripSensitiveUserFields(d.data());
        const uid = docData?.uid || d.id;
        if (uid) {
          userMap.set(uid, { ...docData, uid } as UserProfile);
        }
      });
    } catch (e) {
      console.warn('Firestore search query note:', e);
    }

    // Exact match first, then startsWith, then follower count
    const sorted = Array.from(userMap.values()).sort((a, b) => {
      const aUser = (a.username || '').toLowerCase();
      const bUser = (b.username || '').toLowerCase();
      if (aUser === clean && bUser !== clean) return -1;
      if (bUser === clean && aUser !== clean) return 1;
      if (aUser.startsWith(clean) && !bUser.startsWith(clean)) return -1;
      if (!aUser.startsWith(clean) && bUser.startsWith(clean)) return 1;
      return (b.followersCount || 0) - (a.followersCount || 0);
    });

    return sorted;
  };

  const logout = async () => {
    await logoutUser();
  };

  const updateUserProfile = async (data: Partial<UserProfile>) => {
    if (!currentUser) return;

    const payload: Partial<UserProfile> = { ...data };
    if (!isUserAdmin) {
      delete (payload as any).role;
      delete (payload as any).isVerified;
      delete (payload as any).hasGoldCrown;
      delete (payload as any).hologramRingStyle;
      delete (payload as any).isMandatoryFollow;
      delete (payload as any).isMandatoryAdminFollow;
      delete (payload as any).isAdmin;
      delete (payload as any).uid;
    }

    // Strict uniqueness check if username is changed
    if (payload.username) {
      const cleanUser = payload.username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
      if (cleanUser !== (currentUser.username || '').toLowerCase().trim()) {
        const availability = await checkUsernameAvailability(cleanUser, currentUser.uid);
        if (!availability.available) {
          throw new Error(`Username @${cleanUser} ${availability.reason || 'is not available'}. Please choose another username.`);
        }
        payload.username = cleanUser;
        (payload as any).usernameLower = cleanUser;
      } else {
        payload.username = cleanUser;
        (payload as any).usernameLower = cleanUser;
      }
    }

    const previousUser = currentUser;
    const updated = stripSensitiveUserFields({ ...currentUser, ...payload });
    setCurrentUser(updated);
    saveCustomAccount(updated);

    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const cleanData = sanitizeFirestoreData({
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await setDoc(userRef, cleanData, { merge: true });
    } catch (err) {
      console.warn('Firestore update profile note:', err);
      setCurrentUser(previousUser);
      saveCustomAccount(previousUser);
      throw err;
    }
  };

  const updateAnyUserProfile = async (targetUid: string, data: Partial<UserProfile>) => {
    if (!isUserAdmin) {
      throw new Error('Only authorized administrators can update other user profiles.');
    }

    setAllAccounts(prev => {
      const updated = prev.map(u => (u.uid === targetUid ? { ...u, ...data } : u));
      safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(updated)));
      return updated;
    });

    if (currentUser?.uid === targetUid) {
      setCurrentUser(prev => {
        if (!prev) return null;
        const updated = { ...prev, ...data };
        safeLocalStorageSet(ACTIVE_PROFILE_KEY, JSON.stringify(compactProfileForStorage(updated)));
        return updated;
      });
    }

    try {
      const userRef = doc(db, 'users', targetUid);
      const cleanData = sanitizeFirestoreData({
        ...data,
        updatedAt: serverTimestamp(),
      });
      await setDoc(userRef, cleanData, { merge: true });
    } catch (err) {
      console.warn('Firestore updateAnyUserProfile note:', err);
    }
  };

  const updateUserRole = async (targetUid: string, role: 'admin' | 'user') => {
    if (!isUserAdmin) {
      throw new Error('Only authorized administrators can update user roles.');
    }
    if (role === 'admin') {
      console.warn('Security policy: Admin roles can only be set manually in Firebase Console database.');
      return;
    }

    setAllAccounts(prev =>
      prev.map(u => (u.uid === targetUid ? { 
        ...u, 
        role 
      } : u))
    );

    if (currentUser?.uid === targetUid) {
      setCurrentUser(prev => prev ? { 
        ...prev, 
        role 
      } : null);
    }

    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, {
        role,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      const adminUserRef = doc(db, 'adminUsers', targetUid);
      await deleteDoc(adminUserRef).catch(() => {});
    } catch (err) {
      console.warn('Firestore role update note:', err);
    }
  };

  const isMandatoryAdminFollow = (targetUid: string) => {
    if (!targetUid) return false;
    const acc = allAccounts.find(a => a.uid === targetUid);
    if (acc?.isMandatoryAdminFollow || (acc as any)?.isMandatoryFollow) return true;
    return mandatoryAdminUids.includes(targetUid);
  };

  // Per-item mutex sets prevent rapid double-taps from issuing duplicate counter transactions
  const inFlightLikesRef = useRef<Set<string>>(new Set());
  const inFlightFollowsRef = useRef<Set<string>>(new Set());
  const inFlightSavesRef = useRef<Set<string>>(new Set());

  const toggleLikePost = async (postId: string, postAuthorId?: string, postImageUrl?: string): Promise<boolean> => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous || !postId) return false;
    if (inFlightLikesRef.current.has(postId)) {
      return likedPostIds.includes(postId);
    }

    const isCurrentlyLiked = likedPostIds.includes(postId);
    const targetState = !isCurrentlyLiked;
    const delta = targetState ? 1 : -1;

    inFlightLikesRef.current.add(postId);

    // Optimistic UI state update (with full rollback snapshot including totalLikesCount)
    const previousLikedList = [...likedPostIds];
    const newLikedList = targetState
      ? Array.from(new Set([...likedPostIds, postId]))
      : likedPostIds.filter(id => id !== postId);

    setLikedPostIds(newLikedList);
    if (postAuthorId) {
      if (currentUser.uid === postAuthorId) {
        setCurrentUser(prev => prev ? {
          ...prev,
          totalLikesCount: Math.max(0, (prev.totalLikesCount || 0) + delta)
        } : null);
      }
      setAllAccounts(prev => prev.map(u => u.uid === postAuthorId ? {
        ...u,
        totalLikesCount: Math.max(0, (u.totalLikesCount || 0) + delta)
      } : u));
    }

    try {
      const likeDocId = `${currentUser.uid}_${postId}`;
      const likeDocRef = doc(db, 'likes', likeDocId);
      const postDocRef = doc(db, 'posts', postId);
      const authorDocRef = postAuthorId ? doc(db, 'users', postAuthorId) : null;

      // Atomic transaction guarantees unique like per user, no ghost docs, and accurate counters
      const committedState = await runTransaction(db, async (tx) => {
        const [likeSnap, postSnap, authorSnap] = await Promise.all([
          tx.get(likeDocRef),
          tx.get(postDocRef),
          authorDocRef ? tx.get(authorDocRef) : Promise.resolve(null),
        ]);

        if (targetState) {
          if (likeSnap.exists()) return true;
          tx.set(likeDocRef, {
            id: likeDocId,
            userId: currentUser.uid,
            postId,
            createdAt: serverTimestamp(),
          });
          if (postSnap.exists()) {
            const currentLikes = Math.max(0, Number(postSnap.data()?.likesCount) || 0);
            tx.update(postDocRef, {
              likesCount: currentLikes + 1,
              updatedAt: serverTimestamp(),
            });
          }
          if (authorDocRef && authorSnap?.exists()) {
            const currentTotal = Math.max(0, Number(authorSnap.data()?.totalLikesCount) || 0);
            tx.update(authorDocRef, {
              totalLikesCount: currentTotal + 1,
              updatedAt: serverTimestamp(),
            });
          }
          return true;
        } else {
          if (!likeSnap.exists()) return false;
          tx.delete(likeDocRef);
          if (postSnap.exists()) {
            const currentLikes = Math.max(0, Number(postSnap.data()?.likesCount) || 0);
            tx.update(postDocRef, {
              likesCount: Math.max(0, currentLikes - 1),
              updatedAt: serverTimestamp(),
            });
          }
          if (authorDocRef && authorSnap?.exists()) {
            const currentTotal = Math.max(0, Number(authorSnap.data()?.totalLikesCount) || 0);
            tx.update(authorDocRef, {
              totalLikesCount: Math.max(0, currentTotal - 1),
              updatedAt: serverTimestamp(),
            });
          }
          return false;
        }
      });

      if (postAuthorId && postAuthorId !== currentUser.uid) {
        const notifId = `notif_like_${currentUser.uid}_${postId}`;
        if (committedState) {
          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientId: postAuthorId,
            senderId: currentUser.uid,
            senderUsername: currentUser.username,
            senderDisplayName: currentUser.displayName,
            senderPhotoURL: currentUser.photoURL,
            senderHasGoldCrown: currentUser.hasGoldCrown || false,
            type: 'like',
            postId,
            postImageUrl: postImageUrl || '',
            read: false,
            isRead: false,
            createdAt: serverTimestamp(),
          }).catch((err) => console.warn('Notification write note:', err));
        } else {
          await deleteDoc(doc(db, 'notifications', notifId)).catch(() => {});
        }
      }

      return committedState;
    } catch (err) {
      console.warn('Firestore toggleLikePost failed, rolling back:', err);
      setLikedPostIds(previousLikedList);
      if (postAuthorId) {
        if (currentUser.uid === postAuthorId) {
          setCurrentUser(prev => prev ? {
            ...prev,
            totalLikesCount: Math.max(0, (prev.totalLikesCount || 0) - delta)
          } : null);
        }
        setAllAccounts(prev => prev.map(u => u.uid === postAuthorId ? {
          ...u,
          totalLikesCount: Math.max(0, (u.totalLikesCount || 0) - delta)
        } : u));
      }
      throw err;
    } finally {
      inFlightLikesRef.current.delete(postId);
    }
  };

  const toggleFollow = async (targetUserId: string): Promise<boolean> => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous || !targetUserId || targetUserId === currentUser.uid) return false;
    if (inFlightFollowsRef.current.has(targetUserId)) {
      return followingIds.includes(targetUserId);
    }

    const isCurrentlyFollowing = followingIds.includes(targetUserId);

    // Prevent non-admin users from unfollowing mandatory admin accounts
    if (isCurrentlyFollowing && isMandatoryAdminFollow(targetUserId) && !isUserAdmin) {
      return true;
    }

    // Enforce blocked user restriction on new follows
    if (!isCurrentlyFollowing) {
      const targetAccount = allAccounts.find(u => u.uid === targetUserId);
      const isBlockedByMe = (currentUser.blockedUsers || []).includes(targetUserId);
      const isBlockedByTarget = (targetAccount?.blockedUsers || []).includes(currentUser.uid);
      if (isBlockedByMe || isBlockedByTarget) {
        return false;
      }
    }

    inFlightFollowsRef.current.add(targetUserId);

    const prevRawDocs = [...rawFollowingDocs];
    const delta = isCurrentlyFollowing ? -1 : 1;
    const followDocId = `${currentUser.uid}_${targetUserId}`;
    const matchingDocs = rawFollowingDocs.filter(d => d.followingId === targetUserId);
    const nextRawDocs = isCurrentlyFollowing
      ? rawFollowingDocs.filter(d => d.followingId !== targetUserId)
      : [...rawFollowingDocs.filter(d => d.followingId !== targetUserId), { docId: followDocId, followingId: targetUserId }];

    setRawFollowingDocs(nextRawDocs);
    setCurrentUser(prev => prev ? {
      ...prev,
      followingCount: Math.max(0, (prev.followingCount || 0) + delta)
    } : null);

    setAllAccounts(prev => prev.map(u => {
      if (u.uid === currentUser.uid) {
        return { ...u, followingCount: Math.max(0, (u.followingCount || 0) + delta) };
      }
      if (u.uid === targetUserId) {
        return { ...u, followersCount: Math.max(0, (u.followersCount || 0) + delta) };
      }
      return u;
    }));

    try {
      const followRef = doc(db, 'follows', followDocId);
      const meRef = doc(db, 'users', currentUser.uid);
      const targetRef = doc(db, 'users', targetUserId);

      // Atomic transaction prevents duplicate follow docs, negative counts, and ghost user docs
      const committedFollowing = await runTransaction(db, async (tx) => {
        const [followSnap, meSnap, targetSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(meRef),
          tx.get(targetRef),
        ]);

        if (!isCurrentlyFollowing) {
          if (followSnap.exists()) return true;
          if (!targetSnap.exists()) {
            throw new Error('User account not found');
          }
          tx.set(followRef, {
            id: followDocId,
            followerId: currentUser.uid,
            followingId: targetUserId,
            isMandatoryAdminFollow: false,
            createdAt: serverTimestamp(),
          });
          if (meSnap.exists()) {
            const cur = Math.max(0, Number(meSnap.data()?.followingCount) || 0);
            tx.update(meRef, { followingCount: cur + 1, updatedAt: serverTimestamp() });
          }
          const curFollowers = Math.max(0, Number(targetSnap.data()?.followersCount) || 0);
          tx.update(targetRef, { followersCount: curFollowers + 1, updatedAt: serverTimestamp() });
          return true;
        } else {
          if (!followSnap.exists()) return false;
          if (followSnap.data()?.isMandatoryAdminFollow === true && !isUserAdmin) {
            return true;
          }
          tx.delete(followRef);
          if (meSnap.exists()) {
            const cur = Math.max(0, Number(meSnap.data()?.followingCount) || 0);
            tx.update(meRef, { followingCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
          }
          if (targetSnap.exists()) {
            const curFollowers = Math.max(0, Number(targetSnap.data()?.followersCount) || 0);
            tx.update(targetRef, { followersCount: Math.max(0, curFollowers - 1), updatedAt: serverTimestamp() });
          }
          return false;
        }
      });

      // Clean up any legacy non-canonical duplicate follow docs after unfollow
      if (!committedFollowing && matchingDocs.length > 0) {
        const extraIds = matchingDocs
          .map(d => d.docId)
          .filter(id => id && id !== followDocId);
        if (extraIds.length > 0) {
          await Promise.allSettled(extraIds.map(id => deleteDoc(doc(db, 'follows', id))));
        }
      }

      // Deterministic notification ID prevents duplicate spam on repeated follow/unfollow
      const notifId = `notif_follow_${currentUser.uid}_${targetUserId}`;
      const notifRef = doc(db, 'notifications', notifId);
      if (committedFollowing && targetUserId !== currentUser.uid) {
        await setDoc(notifRef, {
          id: notifId,
          recipientId: targetUserId,
          senderId: currentUser.uid,
          senderUsername: currentUser.username,
          senderDisplayName: currentUser.displayName,
          senderPhotoURL: currentUser.photoURL,
          senderHasGoldCrown: currentUser.hasGoldCrown || false,
          type: 'follow',
          read: false,
          isRead: false,
          createdAt: serverTimestamp(),
        }).catch((err) => console.warn('Notification write note:', err));
      } else if (!committedFollowing && targetUserId !== currentUser.uid) {
        await deleteDoc(notifRef).catch(() => {});
      }

      return committedFollowing;
    } catch (err) {
      console.warn('Follow update sync note, rolling back:', err);
      setRawFollowingDocs(prevRawDocs);
      setCurrentUser(prev => prev ? {
        ...prev,
        followingCount: Math.max(0, (prev.followingCount || 0) - delta)
      } : null);
      setAllAccounts(prev => prev.map(u => {
        if (u.uid === currentUser.uid) {
          return { ...u, followingCount: Math.max(0, (u.followingCount || 0) - delta) };
        }
        if (u.uid === targetUserId) {
          return { ...u, followersCount: Math.max(0, (u.followersCount || 0) - delta) };
        }
        return u;
      }));
      return isCurrentlyFollowing;
    } finally {
      inFlightFollowsRef.current.delete(targetUserId);
    }
  };

  const removeFollower = async (followerUid: string): Promise<void> => {
    if (!currentUser || !firebaseUser?.uid || firebaseUser.isAnonymous || !followerUid || followerUid === currentUser.uid) return;
    if (inFlightFollowsRef.current.has(`rm_${followerUid}`)) return;
    inFlightFollowsRef.current.add(`rm_${followerUid}`);

    const prevFollowersCount = currentUser.followersCount;
    setCurrentUser(prev => prev ? {
      ...prev,
      followersCount: Math.max(0, (prev.followersCount || 0) - 1)
    } : null);

    setAllAccounts(prev => prev.map(u => {
      if (u.uid === currentUser.uid) {
        return { ...u, followersCount: Math.max(0, (u.followersCount || 0) - 1) };
      }
      if (u.uid === followerUid) {
        return { ...u, followingCount: Math.max(0, (u.followingCount || 0) - 1) };
      }
      return u;
    }));

    try {
      const followDocId = `${followerUid}_${currentUser.uid}`;
      const followRef = doc(db, 'follows', followDocId);
      const meRef = doc(db, 'users', currentUser.uid);
      const followerRef = doc(db, 'users', followerUid);

      let removedCanonical = false;
      await runTransaction(db, async (tx) => {
        const [followSnap, meSnap, followerSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(meRef),
          tx.get(followerRef),
        ]);
        if (followSnap.exists()) {
          if (followSnap.data()?.isMandatoryAdminFollow === true && !isUserAdmin) {
            return;
          }
          tx.delete(followRef);
          removedCanonical = true;
          if (meSnap.exists()) {
            const cur = Math.max(0, Number(meSnap.data()?.followersCount) || 0);
            tx.update(meRef, { followersCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
          }
          if (followerSnap.exists()) {
            const cur = Math.max(0, Number(followerSnap.data()?.followingCount) || 0);
            tx.update(followerRef, { followingCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
          }
        }
      });

      // Also remove any legacy/non-standard follow docs linking this follower to current user
      try {
        const legacySnap = await getDocs(
          query(
            collection(db, 'follows'),
            where('followerId', '==', followerUid),
            where('followingId', '==', currentUser.uid)
          )
        );
        if (!legacySnap.empty) {
          await Promise.allSettled(legacySnap.docs.map(d => deleteDoc(doc(db, 'follows', d.id))));
          if (!removedCanonical) {
            await runTransaction(db, async (tx) => {
              const [meSnap, followerSnap] = await Promise.all([
                tx.get(meRef),
                tx.get(followerRef),
              ]);
              if (meSnap.exists()) {
                const cur = Math.max(0, Number(meSnap.data()?.followersCount) || 0);
                tx.update(meRef, { followersCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
              }
              if (followerSnap.exists()) {
                const cur = Math.max(0, Number(followerSnap.data()?.followingCount) || 0);
                tx.update(followerRef, { followingCount: Math.max(0, cur - 1), updatedAt: serverTimestamp() });
              }
            }).catch(() => {});
          }
        }
      } catch {}
    } catch (err) {
      console.warn('Remove follower sync note, rolling back:', err);
      setCurrentUser(prev => prev ? { ...prev, followersCount: prevFollowersCount } : null);
      setAllAccounts(prev => prev.map(u => {
        if (u.uid === currentUser.uid) {
          return { ...u, followersCount: prevFollowersCount };
        }
        if (u.uid === followerUid) {
          return { ...u, followingCount: Math.max(0, (u.followingCount || 0) + 1) };
        }
        return u;
      }));
    } finally {
      inFlightFollowsRef.current.delete(`rm_${followerUid}`);
    }
  };

  const toggleSavePost = async (postId: string): Promise<boolean> => {
    if (!currentUser || !firebaseUser?.uid || firebaseUser.isAnonymous || !postId) return false;
    if (inFlightSavesRef.current.has(postId)) {
      return savedPostIds.includes(postId);
    }

    const isSaved = savedPostIds.includes(postId);
    const prevSaved = [...savedPostIds];
    const newSaved = isSaved
      ? savedPostIds.filter(id => id !== postId)
      : Array.from(new Set([...savedPostIds, postId]));

    inFlightSavesRef.current.add(postId);
    setSavedPostIds(newSaved);

    try {
      const saveDocId = `${currentUser.uid}_${postId}`;
      const saveRef = doc(db, 'savedPosts', saveDocId);
      const postRef = doc(db, 'posts', postId);

      const committedSaved = await runTransaction(db, async (tx) => {
        const [saveSnap, postSnap] = await Promise.all([
          tx.get(saveRef),
          tx.get(postRef),
        ]);
        if (isSaved) {
          if (!saveSnap.exists()) return false;
          tx.delete(saveRef);
          if (postSnap.exists()) {
            const cur = Math.max(0, Number(postSnap.data()?.savesCount) || 0);
            tx.update(postRef, { savesCount: Math.max(0, cur - 1) });
          }
          return false;
        } else {
          if (saveSnap.exists()) return true;
          tx.set(saveRef, {
            id: saveDocId,
            userId: currentUser.uid,
            postId,
            createdAt: serverTimestamp(),
          });
          if (postSnap.exists()) {
            const cur = Math.max(0, Number(postSnap.data()?.savesCount) || 0);
            tx.update(postRef, { savesCount: cur + 1 });
          }
          return true;
        }
      });

      return committedSaved;
    } catch (err) {
      console.warn('Save post sync failed, rolling back:', err);
      setSavedPostIds(prevSaved);
      return isSaved;
    } finally {
      inFlightSavesRef.current.delete(postId);
    }
  };

  const blockUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId || targetUserId === currentUser.uid) return;
    const blocked = Array.from(new Set([...(currentUser.blockedUsers || []), targetUserId]));
    await updateUserProfile({ blockedUsers: blocked });
  };

  const unblockUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId) return;
    const blocked = (currentUser.blockedUsers || []).filter(id => id !== targetUserId);
    await updateUserProfile({ blockedUsers: blocked });
  };

  const restrictUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId || targetUserId === currentUser.uid) return;
    const restricted = Array.from(new Set([...(currentUser.restrictedUsers || []), targetUserId]));
    await updateUserProfile({ restrictedUsers: restricted });
  };

  const unrestrictUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId) return;
    const restricted = (currentUser.restrictedUsers || []).filter(id => id !== targetUserId);
    await updateUserProfile({ restrictedUsers: restricted });
  };

  const muteUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId || targetUserId === currentUser.uid) return;
    const muted = Array.from(new Set([...(currentUser.mutedUsers || []), targetUserId]));
    await updateUserProfile({ mutedUsers: muted });
  };

  const unmuteUser = async (targetUserId: string) => {
    if (!currentUser || !targetUserId) return;
    const muted = (currentUser.mutedUsers || []).filter(id => id !== targetUserId);
    await updateUserProfile({ mutedUsers: muted });
  };

  const addHiddenWord = async (word: string) => {
    if (!currentUser || !word.trim()) return;
    const hiddenWords = Array.from(new Set([...(currentUser.hiddenWords || []), word.trim().toLowerCase()]));
    await updateUserProfile({ hiddenWords });
  };

  const removeHiddenWord = async (word: string) => {
    if (!currentUser) return;
    const hiddenWords = (currentUser.hiddenWords || []).filter(w => w !== word.toLowerCase());
    await updateUserProfile({ hiddenWords });
  };

  const deactivateAccount = async () => {
    if (!currentUser) return;
    await updateUserProfile({ accountStatus: 'deactivated' });
    await logout();
  };

  const purgeFollowDocsForUser = async (uid: string) => {
    if (!uid) return;
    try {
      const [asFollowerSnap, asFollowingSnap] = await Promise.all([
        getDocs(query(collection(db, 'follows'), where('followerId', '==', uid))).catch(() => null),
        getDocs(query(collection(db, 'follows'), where('followingId', '==', uid))).catch(() => null),
      ]);
      const docIds = new Set<string>();
      asFollowerSnap?.forEach(d => docIds.add(d.id));
      asFollowingSnap?.forEach(d => docIds.add(d.id));
      await Promise.allSettled(Array.from(docIds).map(id => deleteDoc(doc(db, 'follows', id))));
    } catch (e) {
      console.warn('Purge follow docs note:', e);
    }
  };

  const deleteAccount = async () => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    await purgeFollowDocsForUser(uid);
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (e) {
      console.warn(e);
    }
    await logout();
  };

  const removeAccountByAdmin = async (targetUid: string) => {
    if (!isUserAdmin) {
      throw new Error('Only authorized administrators can delete user accounts.');
    }
    // Admin or self cannot be deleted
    const targetUser = allAccounts.find(u => u.uid === targetUid);
    const isTargetAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(targetUser?.role?.toLowerCase()?.trim() || '');
    if (targetUid === currentUser?.uid || isTargetAdmin) {
      throw new Error('Platform administrator accounts cannot be deleted or banned.');
    }

    setAllAccounts(prev => {
      const filtered = prev.filter(u => u.uid !== targetUid);
      safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(filtered)));
      return filtered;
    });

    purgeLegacyCredentialVault();
    await purgeFollowDocsForUser(targetUid);

    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch (err) {
      console.warn('Firestore remove account note:', err);
    }
  };

  const isUserAdmin = Boolean(
    currentUser?.uid &&
    firebaseUser &&
    !firebaseUser.isAnonymous &&
    currentUser?.role &&
    ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(currentUser.role.toLowerCase().trim())
  );

  const toggleGoldCrown = async (targetUserId: string, active: boolean) => {
    if (!isUserAdmin) {
      throw new Error('Only authorized platform administrators can manage Gold Crown privileges.');
    }
    try {
      const userRef = doc(db, 'users', targetUserId);
      await updateDoc(userRef, { hasGoldCrown: active });
    } catch (e) {
      console.warn('Admin Gold Crown toggle local update:', e);
    }
  };

  const toggleMandatoryAdminFollow = async (adminUserId: string, active: boolean) => {
    if (!isUserAdmin) {
      throw new Error('Only administrators can configure automatic mandatory follows.');
    }
    if (active) {
      setMandatoryAdminUids(prev => Array.from(new Set([...prev, adminUserId])));
    } else {
      setMandatoryAdminUids(prev => prev.filter(id => id !== adminUserId));
    }
    try {
      const userRef = doc(db, 'users', adminUserId);
      await updateDoc(userRef, { isMandatoryFollow: active });
    } catch (e) {
      console.warn(e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        loading,
        followingIds,
        savedPostIds,
        likedPostIds,
        allAccounts,
        usersSynced,
        isMandatoryAdminFollow,
        loginWithEmail,
        resetPassword,
        signupWithEmail,
        checkUsernameAvailability,
        searchUsersByUsername,
        loginWithGoogle,
        loginAsDemoUser,
        switchUserAccount,
        logout,
        logoutUser,
        logoutAll,
        updateUserProfile,
        updateAnyUserProfile,
        updateUserRole,
        toggleLikePost,
        toggleFollow,
        removeFollower,
        toggleSavePost,
        blockedUsers: currentUser?.blockedUsers || [],
        restrictedUsers: currentUser?.restrictedUsers || [],
        mutedUsers: currentUser?.mutedUsers || [],
        blockUser,
        unblockUser,
        restrictUser,
        unrestrictUser,
        muteUser,
        unmuteUser,
        addHiddenWord,
        removeHiddenWord,
        deactivateAccount,
        deleteAccount,
        removeAccountByAdmin,
        toggleGoldCrown,
        toggleMandatoryAdminFollow,
        isLoggedIn: !!currentUser,
        isAdmin: isUserAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
