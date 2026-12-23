import { UserProfile } from '../types';
import { safeLocalStorageSet } from './safeStorage';

const STORAGE_KEY = 'aissymon_device_saved_accounts';

export interface DeviceAccount {
  uid: string;
  username: string;
  displayName?: string;
  email?: string;
  photoURL?: string;
  isVerified?: boolean;
  hasGoldCrown?: boolean;
  hologramRingStyle?: any;
  lastUsedAt: number;
}

/**
 * Retrieves ONLY the accounts that were logged in or registered on THIS specific device.
 * Never leaks accounts from other devices or the global database.
 */
export const getDeviceAccounts = (): DeviceAccount[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const accounts: DeviceAccount[] = JSON.parse(raw);
    if (!Array.isArray(accounts)) return [];
    const deduped = new Map<string, DeviceAccount>();
    accounts
      .filter(acc => acc && acc.uid && !acc.uid.startsWith('demo_user_') && !acc.uid.includes('demo'))
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .forEach(acc => {
        if (!deduped.has(acc.uid)) {
          deduped.set(acc.uid, acc);
        }
      });
    return Array.from(deduped.values());
  } catch (e) {
    console.warn('Error reading device accounts:', e);
    return [];
  }
};

/**
 * Saves or updates an account in THIS local device's isolated storage upon login/signup.
 */
export const saveDeviceAccount = (account: Partial<UserProfile>): void => {
  if (!account || !account.uid || account.uid.startsWith('demo_user_')) return;
  try {
    const current = getDeviceAccounts();
    const safePhoto =
      typeof account.photoURL === 'string' && account.photoURL.startsWith('data:') && account.photoURL.length > 16384
        ? ''
        : (account.photoURL || '');
    const updated: DeviceAccount[] = [
      {
        uid: account.uid,
        username: account.username || 'user',
        displayName: account.displayName || account.username || 'User',
        email: account.email || '',
        photoURL: safePhoto,
        isVerified: !!account.isVerified,
        hasGoldCrown: !!account.hasGoldCrown,
        hologramRingStyle: account.hologramRingStyle,
        lastUsedAt: Date.now(),
      },
      ...current.filter(acc => acc.uid !== account.uid),
    ].slice(0, 5); // Keep up to 5 accounts for this device

    safeLocalStorageSet(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('aissymon_device_accounts_changed'));
  } catch (e) {
    console.warn('Error saving device account:', e);
  }
};

/**
 * Removes an account from THIS local device.
 */
export const removeDeviceAccount = (uid: string): void => {
  try {
    const current = getDeviceAccounts();
    const filtered = current.filter(acc => acc.uid !== uid);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    window.dispatchEvent(new CustomEvent('aissymon_device_accounts_changed'));
  } catch (e) {
    console.warn('Error removing device account:', e);
  }
};

/**
 * Clears all accounts stored on THIS local device.
 */
export const clearDeviceAccounts = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('aissymon_device_accounts_changed'));
  } catch (e) {
    console.warn('Error clearing device accounts:', e);
  }
};
