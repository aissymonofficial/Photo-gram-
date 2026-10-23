import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

export interface UploadProgressState {
  isUploading: boolean;
  progress: number; // 0 - 100
  statusText: string;
  isCompleted: boolean;
}

interface UploadProgressContextType {
  uploadState: UploadProgressState;
  startUpload: (message?: string) => void;
  updateProgress: (progress: number, message?: string) => void;
  finishUpload: (successMessage?: string) => void;
  resetUpload: () => void;
}

const UploadProgressContext = createContext<UploadProgressContextType | undefined>(undefined);

export const UploadProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [uploadState, setUploadState] = useState<UploadProgressState>({
    isUploading: false,
    progress: 0,
    statusText: '',
    isCompleted: false,
  });

  const completionTimerRef = useRef<any>(null);

  const startUpload = useCallback((message = 'ছবি আপলোড প্রসেসিং হচ্ছে...') => {
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current);
    }
    setUploadState({
      isUploading: true,
      progress: 15,
      statusText: message,
      isCompleted: false,
    });
  }, []);

  const updateProgress = useCallback((progress: number, message?: string) => {
    setUploadState(prev => ({
      ...prev,
      isUploading: true,
      progress: Math.min(100, Math.max(0, progress)),
      statusText: message !== undefined ? message : prev.statusText,
      isCompleted: false,
    }));
  }, []);

  const finishUpload = useCallback((successMessage = 'ছবি আপলোড সম্পন্ন হয়েছে!') => {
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
    }, 2800);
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

  return (
    <UploadProgressContext.Provider
      value={{
        uploadState,
        startUpload,
        updateProgress,
        finishUpload,
        resetUpload,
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
