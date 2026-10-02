import React, { useState } from 'react';
import { 
  Database, 
  X, 
  Wifi, 
  Download, 
  UploadCloud, 
  Check,
  HardDrive
} from 'lucide-react';
import { motion } from 'motion/react';

interface DataStorageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataStorageModal: React.FC<DataStorageModalProps> = ({ isOpen, onClose }) => {
  const [dataSaver, setDataSaver] = useState(false);
  const [highResMedia, setHighResMedia] = useState<'wifi' | 'cellular' | 'never'>('cellular');
  const [highQualityUploads, setHighQualityUploads] = useState(true);
  const [autoDownloadPhotos, setAutoDownloadPhotos] = useState(true);
  const [autoDownloadVideos, setAutoDownloadVideos] = useState(true);
  const [autoDownloadReels, setAutoDownloadReels] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <Database size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                Data and Media Quality
              </h3>
              <span className="text-[10px] text-neutral-400">Manage cellular data & uploads</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Section 1: Data Saver */}
        <div className="space-y-2">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <Wifi size={18} className="text-neutral-500" />
              <div>
                <span className="text-xs font-bold block">Use Less Cellular Data</span>
                <span className="text-[10px] text-neutral-400">Lower video resolution when on cellular</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={dataSaver}
              onChange={e => setDataSaver(e.target.checked)}
              className="w-4 h-4 rounded text-blue-500 accent-blue-500"
            />
          </div>
        </div>

        {/* Section 2: Media Upload Quality */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
            Media Upload Quality
          </span>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <UploadCloud size={18} className="text-neutral-500" />
              <div>
                <span className="text-xs font-bold block">Upload at Highest Quality</span>
                <span className="text-[10px] text-neutral-400">Always upload 4K photos and reels</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={highQualityUploads}
              onChange={e => setHighQualityUploads(e.target.checked)}
              className="w-4 h-4 rounded text-blue-500 accent-blue-500"
            />
          </div>
        </div>

        {/* Section 3: Auto-Download Preferences */}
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
                className="w-4 h-4 rounded text-blue-500 accent-blue-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Videos</span>
              <input
                type="checkbox"
                checked={autoDownloadVideos}
                onChange={e => setAutoDownloadVideos(e.target.checked)}
                className="w-4 h-4 rounded text-blue-500 accent-blue-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Reels</span>
              <input
                type="checkbox"
                checked={autoDownloadReels}
                onChange={e => setAutoDownloadReels(e.target.checked)}
                className="w-4 h-4 rounded text-blue-500 accent-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={handleSave}
          className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold active:scale-95 transition-all flex items-center justify-center space-x-1.5 shadow-md"
        >
          {savedSuccess ? (
            <>
              <Check size={14} className="text-emerald-500" />
              <span>Saved Settings!</span>
            </>
          ) : (
            <span>Save Preferences</span>
          )}
        </button>
      </motion.div>
    </div>
  );
};
