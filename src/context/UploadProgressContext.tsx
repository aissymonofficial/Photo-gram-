import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import type { MediaCategory, TelegramMediaItem } from '../types';
import { uploadMediaToTelegram } from '../utils/telegramMedia';

export interface UploadProgressState {
  isUploading: boolean;
  progress: number; // 0 - 100
  statusText: string;
  isCompleted: boolean;
}

export interface UploadQueueItem {
  id: string;
  fileName: string;
  mediaType: 'image' | 'video';
  category: MediaCategory;
  progress: number;
  status: 'queued' | 'uploading' | 'completed' | 'failed' | 'cancelled';
  statusText: string;
  error?: string;
  result?: TelegramMediaItem;
  createdAt: number;
}

interface InternalJob {
  file: File;
  options: {
    category: MediaCategory;
    username?: string;
    caption?: string;
    mediaType?: 'image' | 'video';
    width?: number;
    height?: number;
    duration?: number;
    preserveOriginalQuality?: boolean;
  };
  controller: AbortController;
}

interface UploadProgressContextType {
  uploadState: UploadProgressState;
  queue: UploadQueueItem[];
  failedUploads: UploadQueueItem[];
  startUpload: (message?: string) => void;
  updateProgress: (progress: number, message?: string) => void;
  finishUpload: (successMessage?: string) => void;
  resetUpload: () => void;
  enqueueTelegramUpload: (
    file: File,
    options: InternalJob['options']
  ) => { id: string; promise: Promise<TelegramMediaItem>; cancel: () => void };
  cancelQueueItem: (id: string) => void;
  retryQueueItem: (id: string) => Promise<TelegramMediaItem | null>;
  dismissQueueItem: (id: string) => void;
  clearFailedHistory: () => void;
}

const UploadProgressContext = createContext<UploadProgressContextType | undefined>(undefined);

export const UploadProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [uploadState, setUploadState] = useState<UploadProgressState>({
    isUploading: false,
    progress: 0,
    statusText: '',
    isCompleted: false,
  });

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [failedUploads, setFailedUploads] = useState<UploadQueueItem[]>(() => {
    try {
      const saved = localStorage.getItem('social_city_failed_uploads');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const jobsRef = useRef<Map<string, InternalJob>>(new Map());
  const completionTimerRef = useRef<any>(null);

  const persistFailed = (items: UploadQueueItem[]) => {
    try {
      localStorage.setItem('social_city_failed_uploads', JSON.stringify(items.slice(0, 15)));
    } catch {}
  };

  const startUpload = useCallback((message = 'প্রসেসিং...') => {
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
    }
    setUploadState({
      isUploading: true,
      progress: 12,
      statusText: message,
      isCompleted: false,
    });
  }, []);

  const updateProgress = useCallback((progress: number, message?: string) => {
    setUploadState((prev) => ({
      ...prev,
      isUploading: true,
      progress: Math.min(100, Math.max(0, progress)),
      statusText: message !== undefined ? message : prev.statusText,
      isCompleted: false,
    }));
  }, []);

  const finishUpload = useCallback((successMessage = 'সম্পন্ন ✓') => {
    setUploadState({
      isUploading: false,
      progress: 100,
      statusText: successMessage,
      isCompleted: true,
    });

    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
    }
    completionTimerRef.current = setTimeout(() => {
      setUploadState({
        isUploading: false,
        progress: 0,
        statusText: '',
        isCompleted: false,
      });
    }, 1600);
  }, []);

  const resetUpload = useCallback(() => {
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
    }
    setUploadState({
      isUploading: false,
      progress: 0,
      statusText: '',
      isCompleted: false,
    });
  }, []);

  const runJob = useCallback(
    async (id: string, job: InternalJob): Promise<TelegramMediaItem> => {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? { ...q, status: 'uploading', progress: 4, statusText: 'প্রসেসিং...', error: undefined }
            : q
        )
      );
      startUpload('প্রসেসিং...');

      try {
        const result = await uploadMediaToTelegram(job.file, {
          ...job.options,
          signal: job.controller.signal,
          onProgress: (pct, label) => {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === id
                  ? { ...q, progress: pct, statusText: label || q.statusText }
                  : q
              )
            );
            updateProgress(pct, label || 'প্রসেসিং...');
          },
        });

        setQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? {
                  ...q,
                  status: 'completed',
                  progress: 100,
                  statusText: 'সম্পন্ন ✓',
                  result,
                }
              : q
          )
        );
        finishUpload('সম্পন্ন ✓');
        setTimeout(() => {
          setQueue((prev) => prev.filter((q) => q.id !== id));
          jobsRef.current.delete(id);
        }, 1600);
        return result;
      } catch (err: any) {
        const isCancelled = err?.name === 'AbortError';
        const errMsg = isCancelled ? 'আপলোড বাতিল করা হয়েছে' : err?.message || 'আপলোড ব্যর্থ হয়েছে';

        const failedRecord: UploadQueueItem = {
          id,
          fileName: job.file.name,
          mediaType: job.options.mediaType || (job.file.type.startsWith('video/') ? 'video' : 'image'),
          category: job.options.category,
          progress: 0,
          status: isCancelled ? 'cancelled' : 'failed',
          statusText: errMsg,
          error: errMsg,
          createdAt: Date.now(),
        };

        setQueue((prev) =>
          prev.map((q) => (q.id === id ? failedRecord : q))
        );

        if (!isCancelled) {
          setFailedUploads((prev) => {
            const next = [failedRecord, ...prev.filter((p) => p.id !== id)].slice(0, 15);
            persistFailed(next);
            return next;
          });
        }
        resetUpload();
        throw err;
      }
    },
    [finishUpload, resetUpload, startUpload, updateProgress]
  );

  const enqueueTelegramUpload = useCallback(
    (file: File, options: InternalJob['options']) => {
      const id = `uq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const controller = new AbortController();
      const job: InternalJob = { file, options, controller };
      jobsRef.current.set(id, job);

      const newItem: UploadQueueItem = {
        id,
        fileName: file.name || 'media',
        mediaType: options.mediaType || (file.type.startsWith('video/') ? 'video' : 'image'),
        category: options.category,
        progress: 0,
        status: 'queued',
        statusText: 'সারিবদ্ধ...',
        createdAt: Date.now(),
      };

      setQueue((prev) => [newItem, ...prev]);

      const promise = runJob(id, job);
      return {
        id,
        promise,
        cancel: () => {
          controller.abort();
        },
      };
    },
    [runJob]
  );

  const cancelQueueItem = useCallback((id: string) => {
    const job = jobsRef.current.get(id);
    if (job) {
      job.controller.abort();
    }
    setQueue((prev) => prev.filter((q) => q.id !== id));
    jobsRef.current.delete(id);
    resetUpload();
  }, [resetUpload]);

  const retryQueueItem = useCallback(
    async (id: string): Promise<TelegramMediaItem | null> => {
      const prevJob = jobsRef.current.get(id);
      if (!prevJob) return null;
      const newController = new AbortController();
      const renewedJob: InternalJob = { ...prevJob, controller: newController };
      jobsRef.current.set(id, renewedJob);
      setFailedUploads((prev) => {
        const next = prev.filter((f) => f.id !== id);
        persistFailed(next);
        return next;
      });
      return runJob(id, renewedJob);
    },
    [runJob]
  );

  const dismissQueueItem = useCallback((id: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== id));
    setFailedUploads((prev) => {
      const next = prev.filter((f) => f.id !== id);
      persistFailed(next);
      return next;
    });
    jobsRef.current.delete(id);
  }, []);

  const clearFailedHistory = useCallback(() => {
    setFailedUploads([]);
    persistFailed([]);
  }, []);

  return (
    <UploadProgressContext.Provider
      value={{
        uploadState,
        queue,
        failedUploads,
        startUpload,
        updateProgress,
        finishUpload,
        resetUpload,
        enqueueTelegramUpload,
        cancelQueueItem,
        retryQueueItem,
        dismissQueueItem,
        clearFailedHistory,
      }}
    >
      {children}
    </UploadProgressContext.Provider>
  );
};

export const useUploadProgress = (): UploadProgressContextType => {
  const context = useContext(UploadProgressContext);
  if (!context) {
    throw new Error('useUploadProgress must be used within an UploadProgressProvider');
  }
  return context;
};
