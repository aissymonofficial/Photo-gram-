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

export interface ManagedUploadTaskControls {
  signal: AbortSignal;
  onProgress: (progress: number, stageLabel?: string) => void;
}

export interface ManagedUploadTaskOptions {
  fileName: string;
  mediaType: 'image' | 'video';
  category: MediaCategory;
  task: (controls: ManagedUploadTaskControls) => Promise<void>;
}

interface InternalManagedJob {
  options: ManagedUploadTaskOptions;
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
  runManagedUploadTask: (
    options: ManagedUploadTaskOptions
  ) => { id: string; promise: Promise<void>; cancel: () => void };
  cancelQueueItem: (id: string) => void;
  retryQueueItem: (id: string) => Promise<TelegramMediaItem | null>;
  dismissQueueItem: (id: string) => void;
  clearFailedHistory: () => void;
}

const UploadProgressContext = createContext<UploadProgressContextType | undefined>(undefined);

const normalizeStageLabel = (pct: number, rawLabel?: string): string => {
  if (rawLabel && rawLabel.trim()) {
    const clean = rawLabel.trim();
    if (!/telegram|টেলিগ্রাম|firebase|ফায়ারবেস|ফায়ারবেস|channel|চ্যানেল|ডাটাবেজ|সার্ভার/i.test(clean)) {
      return clean;
    }
  }
  return pct >= 85 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে';
};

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
  const managedJobsRef = useRef<Map<string, InternalManagedJob>>(new Map());
  const completionTimerRef = useRef<any>(null);
  const uploadSessionOpenRef = useRef<boolean>(false);

  const persistFailed = (items: UploadQueueItem[]) => {
    try {
      localStorage.setItem('social_city_failed_uploads', JSON.stringify(items.slice(0, 15)));
    } catch {}
  };

  const startUpload = useCallback((message = 'আপলোড হচ্ছে') => {
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
    }
    uploadSessionOpenRef.current = true;
    setUploadState({
      isUploading: true,
      progress: 8,
      statusText: normalizeStageLabel(8, message),
      isCompleted: false,
    });
  }, []);

  const updateProgress = useCallback((progress: number, message?: string) => {
    if (!uploadSessionOpenRef.current) return;
    const pct = Math.min(100, Math.max(0, progress));
    setUploadState((prev) => ({
      ...prev,
      isUploading: true,
      progress: pct,
      statusText: normalizeStageLabel(pct, message),
      isCompleted: false,
    }));
  }, []);

  const finishUpload = useCallback((successMessage = 'সম্পন্ন ✓') => {
    uploadSessionOpenRef.current = false;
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
      completionTimerRef.current = null;
      setUploadState({
        isUploading: false,
        progress: 0,
        statusText: '',
        isCompleted: false,
      });
    }, 1000);
  }, []);

  const resetUpload = useCallback(() => {
    uploadSessionOpenRef.current = false;
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
    }
    setUploadState({
      isUploading: false,
      progress: 0,
      statusText: '',
      isCompleted: false,
    });
  }, []);

  const activePromisesRef = useRef<Map<string, Promise<TelegramMediaItem>>>(new Map());

  const runJob = useCallback(
    async (id: string, job: InternalJob): Promise<TelegramMediaItem> => {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? { ...q, status: 'uploading', progress: 4, statusText: 'আপলোড হচ্ছে', error: undefined }
            : q
        )
      );
      startUpload('আপলোড হচ্ছে');

      let jobSettled = false;
      try {
        const result = await uploadMediaToTelegram(job.file, {
          ...job.options,
          signal: job.controller.signal,
          onProgress: (pct, label) => {
            if (jobSettled || job.controller.signal.aborted) return;
            const stage = normalizeStageLabel(pct, label);
            setQueue((prev) =>
              prev.map((q) =>
                q.id === id
                  ? { ...q, progress: pct, statusText: stage }
                  : q
              )
            );
            updateProgress(pct, stage);
          },
        });
        jobSettled = true;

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
          activePromisesRef.current.delete(id);
        }, 1000);
        return result;
      } catch (err: any) {
        jobSettled = true;
        activePromisesRef.current.delete(id);
        const isCancelled = err?.name === 'AbortError';
        const errMsg = isCancelled ? 'বাতিল করা হয়েছে' : err?.message || 'ব্যর্থ হয়েছে';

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
        } else {
          setQueue((prev) => prev.filter((q) => q.id !== id));
        }
        resetUpload();
        throw err;
      }
    },
    [finishUpload, resetUpload, startUpload, updateProgress]
  );

  const runManagedJob = useCallback(
    async (id: string, job: InternalManagedJob): Promise<void> => {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? { ...q, status: 'uploading', progress: 6, statusText: 'আপলোড হচ্ছে', error: undefined }
            : q
        )
      );
      startUpload('আপলোড হচ্ছে');

      let jobSettled = false;
      try {
        await job.options.task({
          signal: job.controller.signal,
          onProgress: (pct, stageLabel) => {
            if (jobSettled || job.controller.signal.aborted) return;
            const bounded = Math.min(99, Math.max(2, Math.round(pct)));
            const stage = normalizeStageLabel(bounded, stageLabel);
            setQueue((prev) =>
              prev.map((q) =>
                q.id === id ? { ...q, progress: bounded, statusText: stage } : q
              )
            );
            updateProgress(bounded, stage);
          },
        });
        jobSettled = true;

        setQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? { ...q, status: 'completed', progress: 100, statusText: 'সম্পন্ন ✓' }
              : q
          )
        );
        finishUpload('সম্পন্ন ✓');
        setTimeout(() => {
          setQueue((prev) => prev.filter((q) => q.id !== id));
          managedJobsRef.current.delete(id);
        }, 1000);
      } catch (err: any) {
        jobSettled = true;
        const isCancelled = err?.name === 'AbortError' || job.controller.signal.aborted;
        const errMsg = isCancelled ? 'বাতিল করা হয়েছে' : err?.message || 'ব্যর্থ হয়েছে';

        if (isCancelled) {
          setQueue((prev) => prev.filter((q) => q.id !== id));
          managedJobsRef.current.delete(id);
          resetUpload();
          return;
        }

        const failedRecord: UploadQueueItem = {
          id,
          fileName: job.options.fileName,
          mediaType: job.options.mediaType,
          category: job.options.category,
          progress: 0,
          status: 'failed',
          statusText: errMsg,
          error: errMsg,
          createdAt: Date.now(),
        };

        setQueue((prev) => prev.map((q) => (q.id === id ? failedRecord : q)));
        setFailedUploads((prev) => {
          const next = [failedRecord, ...prev.filter((p) => p.id !== id)].slice(0, 15);
          persistFailed(next);
          return next;
        });
        resetUpload();
        throw err;
      }
    },
    [finishUpload, resetUpload, startUpload, updateProgress]
  );

  const enqueueTelegramUpload = useCallback(
    (file: File, options: InternalJob['options']) => {
      for (const [existingId, existingJob] of jobsRef.current.entries()) {
        const existingPromise = activePromisesRef.current.get(existingId);
        if (
          existingPromise &&
          existingJob.file.name === file.name &&
          existingJob.file.size === file.size &&
          existingJob.options.category === options.category
        ) {
          return {
            id: existingId,
            promise: existingPromise,
            cancel: () => existingJob.controller.abort(),
          };
        }
      }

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
        statusText: 'আপলোড হচ্ছে',
        createdAt: Date.now(),
      };

      setQueue((prev) => [newItem, ...prev]);

      const promise = runJob(id, job);
      activePromisesRef.current.set(id, promise);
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

  const runManagedUploadTask = useCallback(
    (options: ManagedUploadTaskOptions) => {
      const id = `um_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const controller = new AbortController();
      const job: InternalManagedJob = { options, controller };
      managedJobsRef.current.set(id, job);

      const newItem: UploadQueueItem = {
        id,
        fileName: options.fileName || 'media',
        mediaType: options.mediaType,
        category: options.category,
        progress: 4,
        status: 'queued',
        statusText: 'আপলোড হচ্ছে',
        createdAt: Date.now(),
      };

      setQueue((prev) => [newItem, ...prev]);

      const promise = runManagedJob(id, job);
      promise.catch(() => {});
      return {
        id,
        promise,
        cancel: () => {
          controller.abort();
        },
      };
    },
    [runManagedJob]
  );

  const cancelQueueItem = useCallback((id: string) => {
    const job = jobsRef.current.get(id);
    if (job) {
      job.controller.abort();
      jobsRef.current.delete(id);
    }
    const managedJob = managedJobsRef.current.get(id);
    if (managedJob) {
      managedJob.controller.abort();
      managedJobsRef.current.delete(id);
    }
    setQueue((prev) => prev.filter((q) => q.id !== id));
    resetUpload();
  }, [resetUpload]);

  const retryQueueItem = useCallback(
    async (id: string): Promise<TelegramMediaItem | null> => {
      const prevManaged = managedJobsRef.current.get(id);
      if (prevManaged) {
        const newController = new AbortController();
        const renewedManaged: InternalManagedJob = { ...prevManaged, controller: newController };
        managedJobsRef.current.set(id, renewedManaged);
        setFailedUploads((prev) => {
          const next = prev.filter((f) => f.id !== id);
          persistFailed(next);
          return next;
        });
        await runManagedJob(id, renewedManaged).catch(() => {});
        return null;
      }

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
      return runJob(id, renewedJob).catch(() => null);
    },
    [runJob, runManagedJob]
  );

  const dismissQueueItem = useCallback((id: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== id));
    setFailedUploads((prev) => {
      const next = prev.filter((f) => f.id !== id);
      persistFailed(next);
      return next;
    });
    jobsRef.current.delete(id);
    managedJobsRef.current.delete(id);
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
        runManagedUploadTask,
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
