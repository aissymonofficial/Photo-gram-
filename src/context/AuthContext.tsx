import React, { createContext, useContext, useEffect, useState } from 'react';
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
  increment
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import { sanitizeFirestoreData } from '../utils/firestoreUtils';
import { saveDeviceAccount } from '../utils/deviceAccounts';
import { updateUserPresence } from '../utils/presenceUtils';
import { UserProfile } from '../types';

// Helper for local credentials vault
const getStoredCredentials = (): Record<string, string> => {
  try {
    const raw = localStorage.getItem('aissymon_user_credentials');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error(e);
  }
  return {};
};

const saveCredential = (key: string, pass: string) => {
  try {
    const current = getStoredCredentials();
    current[key.toLowerCase().trim()] = pass;
    localStorage.setItem('aissymon_user_credentials', JSON.stringify(current));
  } catch (e) {
    console.error(e);
  }
};

const getCredential = (key?: string): string | undefined => {
  if (!key) return undefined;
  const current = getStoredCredentials();
  return current[key.toLowerCase().trim()];
};

const verifyPasswordForAccount = async (
  account: UserProfile,
  pass: string,
  onFirebaseAuthSuccess?: (firebaseUid: string) => void
): Promise<boolean> => {
  const cleanPass = pass.trim();
  if (!cleanPass && !pass) return false;

  const emailKey = account.email?.toLowerCase().trim();
  const usernameKey = account.username?.toLowerCase().trim();
  const storedPass = (emailKey ? getCredential(emailKey) : undefined) || (usernameKey ? getCredential(usernameKey) : undefined);
  const docPassHash = (account as any).passwordHash as string | undefined;

  // 1. Always attempt real Firebase Auth first when email exists (handles password resets & cross-device logins)
  let fbErrorCode = '';
  if (emailKey) {
    const candidates = pass !== cleanPass ? [cleanPass, pass] : [cleanPass];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const res = await signInWithEmailAndPassword(auth, emailKey, candidate);
        if (res.user) {
          saveCredential(emailKey, candidate);
          if (usernameKey) saveCredential(usernameKey, candidate);
          onFirebaseAuthSuccess?.(res.user.uid);
          // Sync latest verified password hash on Firestore doc
          if (account.uid && docPassHash !== candidate) {
            setDoc(doc(db, 'users', account.uid), { passwordHash: candidate, firebaseAuthCreated: true }, { merge: true }).catch(() => {});
          }
          return true;
        }
      } catch (fbErr: any) {
        fbErrorCode = fbErr?.code || fbErrorCode;
        if (fbErrorCode === 'auth/too-many-requests') {
          break;
        }
      }
    }
  }

  // 2. Fallback for legacy Firestore-only accounts or where Firebase Auth user was never provisioned
  const localMatches = Boolean(
    (docPassHash && (docPassHash === cleanPass || docPassHash === pass)) ||
    (storedPass && (storedPass === cleanPass || storedPass === pass))
  );

  if (localMatches) {
    // Allow fallback when Firebase didn't explicitly confirm a different password for an existing Firebase Auth user
    const isConfirmedMismatchOnAuthUser =
      fbErrorCode === 'auth/wrong-password' ||
      (fbErrorCode === 'auth/invalid-credential' && (account as any).firebaseAuthCreated === true && !account.uid?.startsWith('user_'));

    if (!isConfirmedMismatchOnAuthUser) {
      if (emailKey) saveCredential(emailKey, cleanPass || pass);
      if (usernameKey) saveCredential(usernameKey, cleanPass || pass);
      // Silently ensure Firebase Auth user exists if user-not-found or legacy doc
      if (emailKey && (fbErrorCode === 'auth/user-not-found' || account.uid?.startsWith('user_'))) {
        createUserWithEmailAndPassword(auth, emailKey, cleanPass || pass).catch(() => {});
      }
      return true;
    }
  }

  if (fbErrorCode === 'auth/too-many-requests') {
    throw new Error('অনেকবার ভুল পাসওয়ার্ড চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  }

  return false;
};

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  followingIds: string[];
  savedPostIds: string[];
  likedPostIds: string[];
  allAccounts: UserProfile[];
  isMandatoryAdminFollow: (targetUid: string) => boolean;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  resetPassword: (identifier: string, newPass: string) => Promise<void>;
  signupWithEmail: (email: string, pass: string, username: string, displayName: string, photoURL?: string) => Promise<UserProfile>;
  checkUsernameAvailability: (username: string, excludeUid?: string) => Promise<{ available: boolean; reason?: string }>;
  searchUsersByUsername: (queryText: string) => Promise<UserProfile[]>;
  loginWithGoogle: () => Promise<void>;
  loginAsDemoUser: (user: UserProfile) => void;
  switchUserAccount: (uid: string) => void;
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
  blockUser: (targetUserId: string) => Promise<void>;
  unblockUser: (targetUserId: string) => Promise<void>;
  restrictUser: (targetUserId: string) => Promise<void>;
  unrestrictUser: (targetUserId: string) => Promise<void>;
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
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('aissymon_active_profile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.uid && !parsed.uid.startsWith('demo_user_')) {
          return parsed;
        }
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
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
          return parsed.filter(u => u && u.uid && !u.uid.startsWith('demo_user_'));
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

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
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  // Sync current user state to localStorage
  useEffect(() => {
    if (currentUser && !currentUser.uid.startsWith('demo_user_')) {
      localStorage.setItem('aissymon_active_profile', JSON.stringify(currentUser));
      saveDeviceAccount(currentUser);
    } else if (!currentUser) {
      localStorage.removeItem('aissymon_active_profile');
    }
  }, [currentUser]);

  // Real-time online presence heartbeat
  useEffect(() => {
    if (!currentUser?.uid || currentUser.uid.startsWith('demo_user_')) return;
    const uid = currentUser.uid;

    // Immediately mark active
    updateUserPresence(uid, true);

    // Continuous heartbeat every 25 seconds
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        updateUserPresence(uid, true);
      }
    }, 25_000);

    let hideTimeout: any = null;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (hideTimeout) clearTimeout(hideTimeout);
        updateUserPresence(uid, true);
      } else {
        // Only mark offline if hidden for more than 45 seconds (avoids flickering during gallery picking or keyboard popup)
        hideTimeout = setTimeout(() => {
          updateUserPresence(uid, false);
        }, 45_000);
      }
    };

    const handleBeforeUnload = () => {
      updateUserPresence(uid, false);
    };

    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      if (hideTimeout) clearTimeout(hideTimeout);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [currentUser?.uid]);

  // Sync followingIds, savedPostIds, and likedPostIds to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('aissymon_following_ids', JSON.stringify(followingIds));
    } catch (e) {}
  }, [followingIds]);

  useEffect(() => {
    try {
      localStorage.setItem('aissymon_saved_post_ids', JSON.stringify(savedPostIds));
    } catch (e) {}
  }, [savedPostIds]);

  useEffect(() => {
    try {
      localStorage.setItem('aissymon_liked_post_ids', JSON.stringify(likedPostIds));
    } catch (e) {}
  }, [likedPostIds]);

  // Ensure Firebase Auth session is active
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        // If not authenticated, silently sign in anonymously so that Firestore reads/writes have a valid auth context
        try {
          await signInAnonymously(auth);
        } catch (anonErr) {
          console.warn('Anonymous auth note:', anonErr);
        }
      }
    });
    return () => unsubAuth();
  }, []);

  // Real-time Firestore sync for active user's likes, follows & saved posts
  useEffect(() => {
    if (!currentUser?.uid) {
      setLikedPostIds([]);
      setFollowingIds([]);
      setSavedPostIds([]);
      return;
    }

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

      // 2. Real-time follows listener
      const followsQuery = query(collection(db, 'follows'), where('followerId', '==', currentUser.uid));
      const unsubFollows = onSnapshot(followsQuery, (snapshot) => {
        const fIds = new Set<string>();
        snapshot.forEach(d => {
          const data = d.data();
          if (data && data.followingId) {
            fIds.add(data.followingId);
          }
        });
        setFollowingIds(Array.from(fIds));
      }, (err) => {
        console.warn('Real-time follows sync note:', err);
      });

      // 3. Real-time saved posts listener
      const savedQuery = query(collection(db, 'savedPosts'), where('userId', '==', currentUser.uid));
      const unsubSaved = onSnapshot(savedQuery, (snapshot) => {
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

      // 4. Real-time listener for current user's profile updates in Firestore
      const userDocRef = doc(db, 'users', currentUser.uid);
      const unsubUser = onSnapshot(userDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as UserProfile;
          setCurrentUser(prev => prev ? { ...prev, ...data } : data);
        }
      }, (err) => {
        console.warn('User profile sync note:', err);
      });

      return () => {
        unsubLikes();
        unsubFollows();
        unsubSaved();
        unsubUser();
      };
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid]);

  // Global Real-time Firestore Collection Listener for all registered users
  useEffect(() => {
    try {
      const usersColRef = collection(db, 'users');
      const unsub = onSnapshot(usersColRef, (snapshot) => {
        const usersMap = new Map<string, UserProfile>();
        snapshot.forEach((docSnap) => {
          const docData = docSnap.data();
          const uid = docData?.uid || docSnap.id;
          if (uid) {
            usersMap.set(uid, { ...docData, uid } as UserProfile);
          }
        });

        // Merge with existing local accounts so local modifications or accounts not yet synced aren't wiped
        setAllAccounts(prev => {
          const map = new Map<string, UserProfile>();
          prev.forEach(u => map.set(u.uid, u));
          usersMap.forEach((u, uid) => {
            const existing = map.get(uid);
            map.set(uid, { ...existing, ...u });
          });
          const merged = Array.from(map.values());
          try {
            localStorage.setItem('aissymon_registered_accounts', JSON.stringify(merged));
          } catch (e) {}

          // Update currentUser if modified remotely (prioritize exact UID match over email match)
          setCurrentUser((curr) => {
            if (!curr) return null;
            const updated =
              merged.find(u => u.uid === curr.uid) ||
              merged.find(u => curr.email && u.email && u.email.toLowerCase().trim() === curr.email.toLowerCase().trim());
            if (updated) {
              return { ...curr, ...updated };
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
  }, []);

  const findFirestoreUserByEmail = async (rawTrimmedEmail: string, lowerEmail: string): Promise<UserProfile | undefined> => {
    try {
      // 1. Exact lowercase email query
      const qLower = query(collection(db, 'users'), where('email', '==', lowerEmail));
      const snapLower = await getDocs(qLower);
      if (!snapLower.empty) {
        const d = snapLower.docs[0];
        return { ...d.data(), uid: d.data().uid || d.id } as UserProfile;
      }

      // 2. Query normalized emailLower field
      const qEmailLower = query(collection(db, 'users'), where('emailLower', '==', lowerEmail));
      const snapEmailLower = await getDocs(qEmailLower);
      if (!snapEmailLower.empty) {
        const d = snapEmailLower.docs[0];
        return { ...d.data(), uid: d.data().uid || d.id } as UserProfile;
      }

      // 3. Exact raw-cased email query (handles earlier accounts stored with capital letters)
      if (rawTrimmedEmail !== lowerEmail) {
        const qRaw = query(collection(db, 'users'), where('email', '==', rawTrimmedEmail));
        const snapRaw = await getDocs(qRaw);
        if (!snapRaw.empty) {
          const d = snapRaw.docs[0];
          return { ...d.data(), uid: d.data().uid || d.id } as UserProfile;
        }
      }

      // 4. Case-insensitive scan fallback for any differently-cased stored emails
      const allSnap = await getDocs(collection(db, 'users'));
      for (const d of allSnap.docs) {
        const data = d.data();
        if (data?.email && String(data.email).toLowerCase().trim() === lowerEmail) {
          return { ...data, uid: data.uid || d.id } as UserProfile;
        }
      }
    } catch (dbErr) {
      console.warn('Firestore email lookup note:', dbErr);
    }

    // 5. Fallback scan in persisted local caches if Firestore returned nothing or was unreachable
    try {
      for (const storageKey of ['aissymon_registered_accounts', 'aissymon_admin_users']) {
        const raw = localStorage.getItem(storageKey);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const found = parsed.find(
            (u: any) => u && u.email && String(u.email).toLowerCase().trim() === lowerEmail
          );
          if (found) return found as UserProfile;
        }
      }
    } catch {}

    return undefined;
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

    if (!cleanPass) {
      throw new Error('Please enter your password.');
    }

    try {
      // Always prefer fresh Firestore lookup so password resets / updates on another browser aren't stale,
      // falling back to local allAccounts cache if offline.
      let matchedAccount = await findFirestoreUserByEmail(rawTrimmed, cleanEmail);
      if (!matchedAccount) {
        matchedAccount = allAccounts.find(
          acc => acc.email?.toLowerCase().trim() === cleanEmail
        );
      }

      if (matchedAccount) {
        if (matchedAccount.accountStatus === 'banned') {
          throw new Error('This account has been banned due to Community Guidelines violations.');
        }
        if (matchedAccount.accountStatus === 'suspended') {
          throw new Error('This account is temporarily suspended.');
        }
        if (matchedAccount.accountStatus === 'deactivated') {
          throw new Error('This account is deactivated. Please register or contact support.');
        }

        let verifiedFirebaseUid: string | undefined;
        const isPasswordValid = await verifyPasswordForAccount(matchedAccount, pass, (fbUid) => {
          verifiedFirebaseUid = fbUid;
        });

        if (!isPasswordValid) {
          throw new Error('Incorrect password. Please check your password and try again.');
        }

        // Check if account has admin role in Firestore or adminUsers collection
        const checkUid = matchedAccount.uid || verifiedFirebaseUid;
        let isDbAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(matchedAccount.role?.toLowerCase()?.trim() || '');
        if (!isDbAdmin && checkUid) {
          try {
            const adminDoc = await getDoc(doc(db, 'adminUsers', checkUid));
            if (adminDoc.exists()) {
              isDbAdmin = true;
            } else if (matchedAccount.email) {
              const adminByEmail = await getDoc(doc(db, 'adminUsers', matchedAccount.email.toLowerCase().trim()));
              if (adminByEmail.exists()) isDbAdmin = true;
            }
          } catch (e) {}
        }

        const resolvedProfile: UserProfile = {
          ...matchedAccount,
          email: matchedAccount.email?.toLowerCase().trim() || cleanEmail,
          ...(isDbAdmin ? { role: 'admin' } : {})
        };

        setCurrentUser(resolvedProfile);
        saveCustomAccount(resolvedProfile);
        return;
      }

      // If not found in Firestore/local cache, attempt direct Firebase Auth sign-in with email
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        if (cred.user) {
          let isAuthorizedFirebaseAdmin = false;
          try {
            const adminDoc = await getDoc(doc(db, 'adminUsers', cred.user.uid));
            if (adminDoc.exists()) {
              isAuthorizedFirebaseAdmin = true;
            } else if (cred.user.email) {
              const adminByEmail = await getDoc(doc(db, 'adminUsers', cred.user.email.toLowerCase().trim()));
              if (adminByEmail.exists()) isAuthorizedFirebaseAdmin = true;
            }
          } catch (e) {}

          const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
            const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(profile.role?.toLowerCase()?.trim() || '');
            const resolvedProfile: UserProfile = {
              ...profile,
              uid: profile.uid || cred.user.uid,
              ...((isDocAdmin || isAuthorizedFirebaseAdmin) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
            };
            saveCredential(cleanEmail, cleanPass);
            setCurrentUser(resolvedProfile);
            saveCustomAccount(resolvedProfile);
            return;
          }

          // Recover any pre-existing user doc matched by email before creating a fallback
          const recovered = await findFirestoreUserByEmail(rawTrimmed, cleanEmail);
          if (recovered) {
            const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(recovered.role?.toLowerCase()?.trim() || '');
            const resolvedProfile: UserProfile = {
              ...recovered,
              ...((isDocAdmin || isAuthorizedFirebaseAdmin) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
            };
            saveCredential(cleanEmail, cleanPass);
            setCurrentUser(resolvedProfile);
            saveCustomAccount(resolvedProfile);
            return;
          }

          const derivedUsername = (cred.user.email?.split('@')[0] || `user_${cred.user.uid.slice(0, 5)}`).toLowerCase().replace(/[^a-z0-9_.]/g, '');
          const fallbackProfile: UserProfile = {
            uid: cred.user.uid,
            username: derivedUsername,
            displayName: cred.user.displayName || derivedUsername,
            email: (cred.user.email || cleanEmail).toLowerCase(),
            photoURL: cred.user.photoURL || `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80`,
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
            await setDoc(doc(db, 'users', cred.user.uid), sanitizeFirestoreData({
              ...fallbackProfile,
              emailLower: cleanEmail,
              usernameLower: derivedUsername,
              firebaseAuthCreated: true,
              passwordHash: cleanPass,
            }));
          } catch (saveErr) {
            console.warn('Could not save fallback profile to Firestore:', saveErr);
          }
          saveCredential(cleanEmail, cleanPass);
          setCurrentUser(fallbackProfile);
          saveCustomAccount(fallbackProfile);
          return;
        }
      } catch (fbErr: any) {
        const fbCode = fbErr?.code;
        if (fbCode === 'auth/wrong-password' || fbCode === 'auth/invalid-credential') {
          throw new Error('ইমেইল বা পাসওয়ার্ড সঠিক নয়। পাসওয়ার্ড ভুলে গেলে নিচে "Forgot Password?" ব্যবহার করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।');
        }
        if (fbCode === 'auth/user-not-found') {
          throw new Error('No registered account found with this email address. Please sign up.');
        }
        if (fbCode === 'auth/too-many-requests') {
          throw new Error('অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
        }
      }

      throw new Error(`No registered account found with email "${cleanEmail}". Please click "Sign Up" to register your account.`);
    } catch (err: any) {
      // Expected credential/validation errors are handled directly in Auth UI without triggering console.error alerts
      throw err;
    }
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

    try {
      const normEmail = cleanEmail.toLowerCase();
      const normUsername = cleanUsername.toLowerCase();

      // Check duplicates in allAccounts
      const matchedLocalAccount = allAccounts.find(acc => acc.email?.toLowerCase().trim() === normEmail);
      if (matchedLocalAccount) {
        const isPasswordValid = await verifyPasswordForAccount(matchedLocalAccount, cleanPass);
        if (isPasswordValid) {
          let isAuthorized = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(matchedLocalAccount.role?.toLowerCase()?.trim() || '');
          if (!isAuthorized && matchedLocalAccount.uid) {
            try {
              const adminDoc = await getDoc(doc(db, 'adminUsers', matchedLocalAccount.uid));
              if (adminDoc.exists()) {
                isAuthorized = true;
              } else if (matchedLocalAccount.email) {
                const adminByEmail = await getDoc(doc(db, 'adminUsers', matchedLocalAccount.email.toLowerCase().trim()));
                if (adminByEmail.exists()) isAuthorized = true;
              }
            } catch (e) {}
          }
          const resolvedProfile: UserProfile = {
            ...matchedLocalAccount,
            ...(isAuthorized ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
          };
          setCurrentUser(resolvedProfile);
          saveCustomAccount(resolvedProfile);
          return resolvedProfile;
        }
        throw new Error('This email address is already registered. Please log in with your password.');
      }

      const isUsernameTaken = allAccounts.some(acc => acc.username?.toLowerCase().trim() === normUsername);
      if (isUsernameTaken) {
        throw new Error(`This username (@${cleanUsername}) is already taken. Please choose another username.`);
      }

      // Check Firestore duplicates (case-insensitive)
      try {
        const matchedDoc = await findFirestoreUserByEmail(cleanEmail, normEmail);
        if (matchedDoc) {
          const isPasswordValid = await verifyPasswordForAccount(matchedDoc, cleanPass);
          if (isPasswordValid) {
            let isAuthorized = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(matchedDoc.role?.toLowerCase()?.trim() || '');
            if (!isAuthorized && matchedDoc.uid) {
              try {
                const adminDoc = await getDoc(doc(db, 'adminUsers', matchedDoc.uid));
                if (adminDoc.exists()) {
                  isAuthorized = true;
                } else if (matchedDoc.email) {
                  const adminByEmail = await getDoc(doc(db, 'adminUsers', matchedDoc.email.toLowerCase().trim()));
                  if (adminByEmail.exists()) isAuthorized = true;
                }
              } catch (e) {}
            }
            const resolvedProfile: UserProfile = {
              ...matchedDoc,
              ...(isAuthorized ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
            };
            setCurrentUser(resolvedProfile);
            saveCustomAccount(resolvedProfile);
            return resolvedProfile;
          }
          throw new Error('This email address is already registered. Please log in with your password.');
        }

        const qUser = query(collection(db, 'users'), where('username', '==', cleanUsername));
        const snapUser = await getDocs(qUser);
        if (!snapUser.empty) {
          throw new Error(`This username (@${cleanUsername}) is already taken. Please choose another username.`);
        }
      } catch (dbCheckErr: any) {
        if (dbCheckErr?.message && (dbCheckErr.message.includes('already registered') || dbCheckErr.message.includes('already taken'))) {
          throw dbCheckErr;
        }
      }

      // Firebase Auth creation
      let uid = `user_${Date.now()}`;
      let firebaseAuthCreated = false;
      try {
        const res = await createUserWithEmailAndPassword(auth, normEmail, cleanPass);
        uid = res.user.uid;
        firebaseAuthCreated = true;
      } catch (fbErr: any) {
        const fbCode = fbErr?.code;
        if (fbCode === 'auth/email-already-in-use') {
          try {
            const signInRes = await signInWithEmailAndPassword(auth, normEmail, cleanPass);
            if (signInRes.user) {
              const userDoc = await getDoc(doc(db, 'users', signInRes.user.uid));
              if (userDoc.exists()) {
                const profile = userDoc.data() as UserProfile;
                saveCredential(normEmail, cleanPass);
                setCurrentUser(profile);
                saveCustomAccount(profile);
                return profile;
              }
            }
          } catch (e) {}
          throw new Error('This email address is already registered. Please log in with your password.');
        }
        if (fbCode === 'auth/invalid-email') {
          throw new Error('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা দিন।');
        }
        if (fbCode === 'auth/weak-password') {
          throw new Error('পাসওয়ার্ড আরও শক্তিশালী করুন (কমপক্ষে ৮ অক্ষর)।');
        }
      }

      // Save credentials in local vault
      saveCredential(normEmail, cleanPass);
      saveCredential(normUsername, cleanPass);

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
      } catch (e) {}

      const newProfile: UserProfile = {
        uid: uid,
        username: normUsername,
        displayName: cleanDisplayName || normUsername,
        email: normEmail,
        photoURL: photoURL || `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80`,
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
          firebaseAuthCreated,
          passwordHash: cleanPass,
          createdAt: serverTimestamp(),
        }));
      } catch (dbErr) {
        console.warn('Firestore doc creation note:', dbErr);
      }

      setCurrentUser(newProfile);
      saveCustomAccount(newProfile);
      return newProfile;
    } catch (err: any) {
      throw err;
    }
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
          const profile = userDoc.data() as UserProfile;
          const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(profile.role?.toLowerCase()?.trim() || '');
          const resolvedProfile: UserProfile = {
            ...profile,
            uid: profile.uid || res.user.uid,
            ...((isDocAdmin || isAuthorizedFromAdminDb) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
          };
          setCurrentUser(resolvedProfile);
          saveCustomAccount(resolvedProfile);
        } else {
          // Recover an existing account registered with the same email under another UID before creating a new profile
          const existingByEmail = cleanGoogleEmail
            ? await findFirestoreUserByEmail(res.user.email || cleanGoogleEmail, cleanGoogleEmail)
            : undefined;
          if (existingByEmail) {
            const isDocAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(existingByEmail.role?.toLowerCase()?.trim() || '');
            const resolvedProfile: UserProfile = {
              ...existingByEmail,
              ...((isDocAdmin || isAuthorizedFromAdminDb) ? { role: 'admin', isVerified: true, hasGoldCrown: true } : {})
            };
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
            photoURL: res.user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80',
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

  const switchUserAccount = (uid: string) => {
    const targetUser = allAccounts.find(u => u.uid === uid);
    if (targetUser && !targetUser.uid.startsWith('demo_user_')) {
      setCurrentUser(targetUser);
    }
  };

  const logoutUser = async (_uid?: string) => {
    try {
      await signOut(auth);
    } catch (e) {
      console.error(e);
    }
    localStorage.removeItem('aissymon_active_profile');
    setCurrentUser(null);
  };

  const logoutAll = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.error(e);
    }
    localStorage.removeItem('aissymon_active_profile');
    setCurrentUser(null);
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
      const q = query(collection(db, 'users'), where('username', '==', clean));
      const snap = await getDocs(q);
      const conflict = snap.docs.some(d => d.id !== excludeUid);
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
        const data = d.data() as UserProfile;
        if (data && data.uid) {
          userMap.set(data.uid, data);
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

    // Strict uniqueness check if username is changed
    if (data.username) {
      const cleanUser = data.username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
      if (cleanUser !== currentUser.username.toLowerCase().trim()) {
        const availability = await checkUsernameAvailability(cleanUser, currentUser.uid);
        if (!availability.available) {
          throw new Error(`Username @${cleanUser} ${availability.reason || 'is not available'}. Please choose another username.`);
        }
        data.username = cleanUser;
        const storedPass = getCredential(currentUser.username) || getCredential(currentUser.email);
        if (storedPass) {
          saveCredential(cleanUser, storedPass);
        }
      }
    }

    const updated = { ...currentUser, ...data };
    setCurrentUser(updated);
    saveCustomAccount(updated);

    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const cleanData = sanitizeFirestoreData({
        ...data,
        updatedAt: serverTimestamp(),
      });
      await setDoc(userRef, cleanData, { merge: true });
    } catch (err) {
      console.warn('Firestore update profile note:', err);
    }
  };

  const updateAnyUserProfile = async (targetUid: string, data: Partial<UserProfile>) => {
    setAllAccounts(prev => {
      const updated = prev.map(u => (u.uid === targetUid ? { ...u, ...data } : u));
      try {
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    if (currentUser?.uid === targetUid) {
      setCurrentUser(prev => {
        if (!prev) return null;
        const updated = { ...prev, ...data };
        try {
          localStorage.setItem('aissymon_active_profile', JSON.stringify(updated));
        } catch (e) {}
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

  const toggleLikePost = async (postId: string, postAuthorId?: string, postImageUrl?: string): Promise<boolean> => {
    if (!currentUser?.uid || !postId) return false;

    const isCurrentlyLiked = likedPostIds.includes(postId);
    const targetState = !isCurrentlyLiked;
    const delta = targetState ? 1 : -1;

    // Optimistic UI state update
    const previousLikedList = [...likedPostIds];
    const newLikedList = targetState 
      ? Array.from(new Set([...likedPostIds, postId]))
      : likedPostIds.filter(id => id !== postId);

    setLikedPostIds(newLikedList);

    try {
      const likeDocId = `${currentUser.uid}_${postId}`;
      const likeDocRef = doc(db, 'likes', likeDocId);
      const postDocRef = doc(db, 'posts', postId);

      if (targetState) {
        // 1. Create Like Document in Firestore
        await setDoc(likeDocRef, {
          id: likeDocId,
          userId: currentUser.uid,
          postId: postId,
          createdAt: serverTimestamp(),
        });

        // 2. Increment likesCount on Post Document
        await setDoc(postDocRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        }, { merge: true }).catch((err) => console.warn('Post like count increment note:', err));

        // 3. Increment author's totalLikesCount if author exists
        if (postAuthorId) {
          await setDoc(doc(db, 'users', postAuthorId), {
            totalLikesCount: increment(1),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(() => {});

          if (currentUser.uid === postAuthorId) {
            setCurrentUser(prev => prev ? {
              ...prev,
              totalLikesCount: Math.max(0, (prev.totalLikesCount || 0) + 1)
            } : null);
          }
          setAllAccounts(prev => prev.map(u => u.uid === postAuthorId ? {
            ...u,
            totalLikesCount: Math.max(0, (u.totalLikesCount || 0) + 1)
          } : u));
        }

        // 4. Send real notification to author if not liking own post
        if (postAuthorId && postAuthorId !== currentUser.uid) {
          const notifId = `notif_like_${currentUser.uid}_${postId}`;
          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientId: postAuthorId,
            senderId: currentUser.uid,
            senderUsername: currentUser.username,
            senderDisplayName: currentUser.displayName,
            senderPhotoURL: currentUser.photoURL,
            senderHasGoldCrown: currentUser.hasGoldCrown || false,
            type: 'like',
            postId: postId,
            postImageUrl: postImageUrl || '',
            read: false,
            createdAt: serverTimestamp(),
          }).catch((err) => console.warn('Notification write note:', err));
        }
      } else {
        // 1. Delete Like Document from Firestore
        await deleteDoc(likeDocRef);

        // 2. Decrement likesCount on Post Document
        await setDoc(postDocRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        }, { merge: true }).catch((err) => console.warn('Post like count decrement note:', err));

        // 3. Decrement author's totalLikesCount
        if (postAuthorId) {
          await setDoc(doc(db, 'users', postAuthorId), {
            totalLikesCount: increment(-1),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(() => {});

          if (currentUser.uid === postAuthorId) {
            setCurrentUser(prev => prev ? {
              ...prev,
              totalLikesCount: Math.max(0, (prev.totalLikesCount || 0) - 1)
            } : null);
          }
          setAllAccounts(prev => prev.map(u => u.uid === postAuthorId ? {
            ...u,
            totalLikesCount: Math.max(0, (u.totalLikesCount || 0) - 1)
          } : u));
        }
      }

      return targetState;
    } catch (err) {
      console.warn('Firestore toggleLikePost failed, rolling back:', err);
      setLikedPostIds(previousLikedList);
      throw err;
    }
  };

  const toggleFollow = async (targetUserId: string): Promise<boolean> => {
    if (!currentUser?.uid || !targetUserId) return false;
    const isCurrentlyFollowing = followingIds.includes(targetUserId);

    // Prevent non-admin users from unfollowing mandatory admin accounts
    if (isCurrentlyFollowing && isMandatoryAdminFollow(targetUserId) && !isUserAdmin) {
      return true;
    }

    const delta = isCurrentlyFollowing ? -1 : 1;
    const newFollowing = isCurrentlyFollowing
      ? followingIds.filter(id => id !== targetUserId)
      : [...followingIds, targetUserId];

    setFollowingIds(newFollowing);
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
      const followDocId = `${currentUser.uid}_${targetUserId}`;
      const followRef = doc(db, 'follows', followDocId);

      if (isCurrentlyFollowing) {
        await deleteDoc(followRef);
      } else {
        await setDoc(followRef, {
          id: followDocId,
          followerId: currentUser.uid,
          followingId: targetUserId,
          isMandatoryAdminFollow: false,
          createdAt: serverTimestamp(),
        });
      }

      await setDoc(doc(db, 'users', currentUser.uid), {
        followingCount: increment(delta),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      await setDoc(doc(db, 'users', targetUserId), {
        followersCount: increment(delta),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      if (!isCurrentlyFollowing && targetUserId !== currentUser.uid) {
        const notifId = `notif_follow_${currentUser.uid}_${Date.now()}`;
        const notifRef = doc(db, 'notifications', notifId);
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
          createdAt: serverTimestamp(),
        }).catch((err) => console.warn('Notification write note:', err));
      }
    } catch (err) {
      console.warn('Follow update sync note:', err);
    }

    return !isCurrentlyFollowing;
  };

  const removeFollower = async (followerUid: string): Promise<void> => {
    if (!currentUser) return;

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
      await deleteDoc(followRef).catch(() => {});

      await setDoc(doc(db, 'users', currentUser.uid), {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      await setDoc(doc(db, 'users', followerUid), {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (err) {
      console.warn('Remove follower sync note:', err);
    }
  };

  const toggleSavePost = async (postId: string): Promise<boolean> => {
    if (!currentUser) return false;
    const isSaved = savedPostIds.includes(postId);
    const newSaved = isSaved 
      ? savedPostIds.filter(id => id !== postId) 
      : [...savedPostIds, postId];

    setSavedPostIds(newSaved);

    try {
      const saveDocId = `${currentUser.uid}_${postId}`;
      const saveRef = doc(db, 'savedPosts', saveDocId);

      if (isSaved) {
        await deleteDoc(saveRef);
      } else {
        await setDoc(saveRef, {
          id: saveDocId,
          userId: currentUser.uid,
          postId: postId,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Save post sync note:', err);
    }

    return !isSaved;
  };

  const blockUser = async (targetUserId: string) => {
    if (!currentUser) return;
    const blocked = Array.from(new Set([...(currentUser.blockedUsers || []), targetUserId]));
    await updateUserProfile({ blockedUsers: blocked });
  };

  const unblockUser = async (targetUserId: string) => {
    if (!currentUser) return;
    const blocked = (currentUser.blockedUsers || []).filter(id => id !== targetUserId);
    await updateUserProfile({ blockedUsers: blocked });
  };

  const restrictUser = async (targetUserId: string) => {
    if (!currentUser) return;
    const restricted = Array.from(new Set([...(currentUser.restrictedUsers || []), targetUserId]));
    await updateUserProfile({ restrictedUsers: restricted });
  };

  const unrestrictUser = async (targetUserId: string) => {
    if (!currentUser) return;
    const restricted = (currentUser.restrictedUsers || []).filter(id => id !== targetUserId);
    await updateUserProfile({ restrictedUsers: restricted });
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

  const deleteAccount = async () => {
    if (!currentUser) return;
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid));
    } catch (e) {
      console.warn(e);
    }
    await logout();
  };

  const removeAccountByAdmin = async (targetUid: string) => {
    // Admin or self cannot be deleted
    const targetUser = allAccounts.find(u => u.uid === targetUid);
    const isTargetAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(targetUser?.role?.toLowerCase()?.trim() || '');
    if (targetUid === currentUser?.uid || isTargetAdmin) {
      throw new Error('Platform administrator accounts cannot be deleted or banned.');
    }

    setAllAccounts(prev => {
      const filtered = prev.filter(u => u.uid !== targetUid);
      try {
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(filtered));
      } catch (e) {}
      return filtered;
    });

    try {
      const credsRaw = localStorage.getItem('aissymon_credentials');
      if (credsRaw) {
        const creds = JSON.parse(credsRaw);
        delete creds[targetUid];
        localStorage.setItem('aissymon_credentials', JSON.stringify(creds));
      }
    } catch (e) {}

    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch (err) {
      console.warn('Firestore remove account note:', err);
    }
  };

  const isUserAdmin = Boolean(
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
        blockUser,
        unblockUser,
        restrictUser,
        unrestrictUser,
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
