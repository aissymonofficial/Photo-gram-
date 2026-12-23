const DISPOSABLE_CACHE_KEYS = [
  'aissymon_admin_posts',
  'aissymon_cached_posts',
  'aissymon_admin_stories',
  'aissymon_cached_stories',
  'aissymon_admin_audit_logs',
  'aissymon_admin_reports',
  'aissymon_user_shop_products',
  'aissymon_custom_posts',
  'aissymon_custom_stories',
  'aissymon_admin_users',
  'aissymon_registered_accounts',
];

const stripOversizedDataUrl = (val: unknown, maxLen = 8192): any => {
  if (typeof val === 'string' && val.startsWith('data:') && val.length > maxLen) {
    return '';
  }
  return val;
};

export const compactPostsForCache = <T extends Record<string, any>>(posts: T[], limit = 25): T[] => {
  if (!Array.isArray(posts)) return [];
  return posts.slice(0, limit).map((post) => {
    if (!post || typeof post !== 'object') return post;
    const next: Record<string, any> = {
      ...post,
      imageUrl: stripOversizedDataUrl(post.imageUrl),
      videoUrl: stripOversizedDataUrl(post.videoUrl),
      thumbnailUrl: stripOversizedDataUrl(post.thumbnailUrl),
      coverImageUrl: stripOversizedDataUrl(post.coverImageUrl),
      authorPhoto: stripOversizedDataUrl(post.authorPhoto),
    };
    if (Array.isArray(post.mediaItems)) {
      next.mediaItems = post.mediaItems.map((item: any) =>
        item && typeof item === 'object'
          ? {
              ...item,
              url: stripOversizedDataUrl(item.url),
              thumbnailUrl: stripOversizedDataUrl(item.thumbnailUrl),
              coverImageUrl: stripOversizedDataUrl(item.coverImageUrl),
            }
          : item
      );
    }
    return next as T;
  });
};

export const compactStoriesForCache = <T extends Record<string, any>>(stories: T[], limit = 20): T[] => {
  if (!Array.isArray(stories)) return [];
  return stories.slice(0, limit).map((story) => {
    if (!story || typeof story !== 'object') return story;
    return {
      ...story,
      mediaUrl: stripOversizedDataUrl(story.mediaUrl),
      imageUrl: stripOversizedDataUrl(story.imageUrl),
      videoUrl: stripOversizedDataUrl(story.videoUrl),
      thumbnailUrl: stripOversizedDataUrl(story.thumbnailUrl),
      authorPhoto: stripOversizedDataUrl(story.authorPhoto),
    } as T;
  });
};

export const compactUsersForCache = <T extends Record<string, any>>(users: T[], limit = 80): T[] => {
  if (!Array.isArray(users)) return [];
  return users.slice(0, limit).map((user) => {
    if (!user || typeof user !== 'object') return user;
    const { passwordHash: _ph, ...safeUser } = user;
    return {
      ...safeUser,
      photoURL: stripOversizedDataUrl(safeUser.photoURL, 16384),
      coverPhotoURL: stripOversizedDataUrl(safeUser.coverPhotoURL, 16384),
    } as unknown as T;
  });
};

export const compactProfileForStorage = <T extends Record<string, any>>(profile: T): T => {
  if (!profile || typeof profile !== 'object') return profile;
  const { passwordHash: _ph, ...safeProfile } = profile;
  return {
    ...safeProfile,
    photoURL: stripOversizedDataUrl(safeProfile.photoURL, 32768),
    coverPhotoURL: stripOversizedDataUrl(safeProfile.coverPhotoURL, 32768),
  } as unknown as T;
};

export const safeLocalStorageSet = (key: string, value: string): boolean => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    // Attempt to free disposable caches when quota is exceeded, then retry once
    try {
      for (const cacheKey of DISPOSABLE_CACHE_KEYS) {
        if (cacheKey !== key) {
          try {
            localStorage.removeItem(cacheKey);
          } catch {}
        }
      }
      localStorage.setItem(key, value);
      return true;
    } catch (retryErr) {
      console.warn(`safeLocalStorageSet skipped "${key}" due to storage quota:`, retryErr || err);
      return false;
    }
  }
};

export const safeLocalStorageSetJSON = (key: string, data: unknown): boolean => {
  try {
    return safeLocalStorageSet(key, JSON.stringify(data));
  } catch (err) {
    console.warn(`safeLocalStorageSetJSON failed for "${key}":`, err);
    return false;
  }
};
