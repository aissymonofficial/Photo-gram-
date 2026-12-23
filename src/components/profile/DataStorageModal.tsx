import React, { useState, useEffect } from 'react';
import {
  Database,
  ArrowLeft,
  Wifi,
  UploadCloud,
  Check
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { safeLocalStorageSet } from '../../utils/safeStorage';

interface DataStorageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataStorageModal: React.FC<DataStorageModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateUserProfile } = useAuth();
  const saved = currentUser?.preferences?.dataStorage;

  const [dataSaver, setDataSaver] = useState<boolean>(() => {
    if (typeof saved?.dataSaver === 'boolean') return saved.dataSaver;
    return localStorage.getItem('social_city_data_saver') === 'true';
  });
  const [highQualityUploads, setHighQualityUploads] = useState<boolean>(() => {
    if (typeof saved?.highQualityUploads === 'boolean') return saved.highQualityUploads;
    return localStorage.getItem('social_city_hq_uploads') !== 'false';
  });
  const [autoDownloadPhotos, setAutoDownloadPhotos] = useState<boolean>(() => {
    if (typeof saved?.autoDownloadPhotos === 'boolean') return saved.autoDownloadPhotos;
    return localStorage.getItem('social_city_auto_dl_photos') !== 'false';
  });
  const [autoDownloadVideos, setAutoDownloadVideos] = useState<boolean>(() => {
    if (typeof saved?.autoDownloadVideos === 'boolean') return saved.autoDownloadVideos;
    return localStorage.getItem('social_city_auto_dl_videos') !== 'false';
  });
  const [autoDownloadReels, setAutoDownloadReels] = useState<boolean>(() => {
    if (typeof saved?.autoDownloadReels === 'boolean') return saved.autoDownloadReels;
    return localStorage.getItem('social_city_auto_dl_reels') !== 'false';
  });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const ds = currentUser?.preferences?.dataStorage;
    if (!ds) return;
    if (typeof ds.dataSaver === 'boolean') setDataSaver(ds.dataSaver);
    if (typeof ds.highQualityUploads === 'boolean') setHighQualityUploads(ds.highQualityUploads);
    if (typeof ds.autoDownloadPhotos === 'boolean') setAutoDownloadPhotos(ds.autoDownloadPhotos);
    if (typeof ds.autoDownloadVideos === 'boolean') setAutoDownloadVideos(ds.autoDownloadVideos);
    if (typeof ds.autoDownloadReels === 'boolean') setAutoDownloadReels(ds.autoDownloadReels);
  }, [currentUser?.preferences?.dataStorage]);

  if (!isOpen) return null;

  const handleSave = async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      if (currentUser?.uid) {
        await updateUserProfile({
          preferences: {
            ...(currentUser?.preferences || {}),
            dataStorage: {
              dataSaver,
              highQualityUploads,
              autoDownloadPhotos,
              autoDownloadVideos,
              autoDownloadReels,
            },
          },
        });
      }

      safeLocalStorageSet('social_city_data_saver', String(dataSaver));
      safeLocalStorageSet('social_city_hq_uploads', String(highQualityUploads));
      safeLocalStorageSet('social_city_auto_dl_photos', String(autoDownloadPhotos));
      safeLocalStorageSet('social_city_auto_dl_videos', String(autoDownloadVideos));
      safeLocalStorageSet('social_city_auto_dl_reels', String(autoDownloadReels));

      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 800);
    } catch (err: any) {
      setSaveError(err?.message || 'সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Full-Screen Top Header */}
      <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft size={21} />
        </button>
        <span className="font-bold text-sm tracking-tight">Data and Media Quality</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">

        <div className="space-y-2">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <Wifi size={18} className="text-neutral-600 dark:text-neutral-300" />
              <div>
                <span className="text-xs font-bold block">Use Less Cellular Data</span>
                <span className="text-[10px] text-neutral-400">Lower video resolution when on cellular</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={dataSaver}
              onChange={e => setDataSaver(e.target.checked)}
              className="w-4 h-4 rounded accent-neutral-950 dark:accent-white cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
            Media Upload Quality
          </span>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <UploadCloud size={18} className="text-neutral-600 dark:text-neutral-300" />
              <div>
                <span className="text-xs font-bold block">Upload at Highest Quality</span>
                <span className="text-[10px] text-neutral-400">Always upload 4K photos and reels</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={highQualityUploads}
              onChange={e => setHighQualityUploads(e.target.checked)}
              className="w-4 h-4 rounded accent-neutral-950 dark:accent-white cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
            Auto-Download Content
          </span>

          <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Photos</span>
              <input
                type="checkbox"
                checked={autoDownloadPhotos}
                onChange={e => setAutoDownloadPhotos(e.target.checked)}
                className="w-4 h-4 rounded accent-neutral-950 dark:accent-white cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Videos</span>
              <input
                type="checkbox"
                checked={autoDownloadVideos}
                onChange={e => setAutoDownloadVideos(e.target.checked)}
                className="w-4 h-4 rounded accent-neutral-950 dark:accent-white cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Reels</span>
              <input
                type="checkbox"
                checked={autoDownloadReels}
                onChange={e => setAutoDownloadReels(e.target.checked)}
                className="w-4 h-4 rounded accent-neutral-950 dark:accent-white cursor-pointer"
              />
            </div>
          </div>
        </div>

        {saveError && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
            {saveError}
          </div>
        )}

        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          className="w-full py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center space-x-1.5 shadow-md cursor-pointer"
        >
          {savedSuccess ? (
            <>
              <Check size={14} className="text-emerald-500" />
              <span>Saved Settings!</span>
            </>
          ) : (
            <span>{isSaving ? 'Saving...' : 'Save Preferences'}</span>
          )}
        </button>
        </div>
      </div>
    </div>
  );
};
