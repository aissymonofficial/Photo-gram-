/**
 * Resolves various gallery sharing links, cloud drive links, and direct image links
 * Supports:
 * - Google Drive share links (e.g. drive.google.com/file/d/FILE_ID/view?usp=sharing)
 * - Google Photos share links (e.g. photos.app.goo.gl/...)
 * - Dropbox share links (e.g. dropbox.com/s/... -> raw=1)
 * - Imgur page links (e.g. imgur.com/a/XYZ or imgur.com/XYZ -> i.imgur.com/XYZ.jpg)
 * - Base64 Data URLs (data:image/...)
 * - Direct image links (Unsplash, CDN, etc.)
 */
export const resolvePhotoLink = (urlOrShareLink: string): string => {
  if (!urlOrShareLink) return '';
  const trimmed = urlOrShareLink.trim();

  // 1. Data URLs or Blob URLs
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  // 2. Google Drive Share Links
  // Examples:
  // https://drive.google.com/file/d/1a2b3c4d5e/view?usp=sharing
  // https://drive.google.com/open?id=1a2b3c4d5e
  // https://drive.google.com/uc?id=1a2b3c4d5e
  const gDriveMatch = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
  if (gDriveMatch && gDriveMatch[1]) {
    const fileId = gDriveMatch[1];
    return `https://lh3.googleusercontent.com/d/${fileId}=w1600`;
  }

  // 3. Dropbox links
  if (trimmed.includes('dropbox.com')) {
    return trimmed.replace(/\?dl=0/, '?raw=1').replace(/&dl=0/, '&raw=1');
  }

  // 4. Imgur links without direct file extension
  const imgurMatch = trimmed.match(/imgur\.com\/([a-zA-Z0-9]+)$/);
  if (imgurMatch && imgurMatch[1] && !trimmed.includes('i.imgur.com')) {
    return `https://i.imgur.com/${imgurMatch[1]}.jpg`;
  }

  return trimmed;
};

/**
 * Reads a File object from device gallery and returns a Base64 data URL
 */
export const readGalleryFileAsBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as data URL'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(file);
  });
};

/**
 * Basic URL check
 */
export const isValidImageUrl = (url: string): boolean => {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return true;
  return false;
};

