import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react';

interface FeedPlaybackContextValue {
  activePostId: string | null;
  isSuspended: boolean;
  hasOverlayOpen: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  setSuspended: (suspended: boolean) => void;
  setHasOverlayOpen: (open: boolean) => void;
  reportVisibility: (postId: string, ratio: number) => void;
  unregisterCard: (postId: string) => void;
  requestManualPlay: (postId: string) => void;
}

const FeedPlaybackContext = createContext<FeedPlaybackContextValue>({
  activePostId: null,
  isSuspended: false,
  hasOverlayOpen: false,
  isMuted: true,
  toggleMute: () => {},
  setSuspended: () => {},
  setHasOverlayOpen: () => {},
  reportVisibility: () => {},
  unregisterCard: () => {},
  requestManualPlay: () => {},
});

export const FeedPlaybackProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [isSuspended, setIsSuspended] = useState<boolean>(false);
  const [hasOverlayOpen, setHasOverlayOpen] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sc_feed_muted');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const ratiosRef = useRef<Map<string, number>>(new Map());
  const manualOverrideRef = useRef<string | null>(null);
  const activePostIdRef = useRef<string | null>(null);

  useEffect(() => {
    activePostIdRef.current = activePostId;
  }, [activePostId]);

  const pauseAllHomeFeedMedia = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sc_pause_all_media'));
    }
    if (typeof document !== 'undefined') {
      document
        .querySelectorAll<HTMLMediaElement>('video[data-feed-media="home"], audio[data-feed-media="home"]')
        .forEach((el) => {
          try {
            if (!el.paused) el.pause();
          } catch {}
        });
    }
  }, []);

  const recomputeWinner = useCallback(() => {
    if (
      isSuspended ||
      hasOverlayOpen ||
      (typeof document !== 'undefined' && document.visibilityState === 'hidden')
    ) {
      setActivePostId(null);
      pauseAllHomeFeedMedia();
      return;
    }

    let bestId: string | null = null;
    let bestRatio = 0.28;

    ratiosRef.current.forEach((ratio, id) => {
      if (ratio >= bestRatio) {
        bestRatio = ratio;
        bestId = id;
      }
    });

    const manualId = manualOverrideRef.current;
    const manualRatio = manualId ? ratiosRef.current.get(manualId) || 0 : 0;
    if (manualId && manualRatio >= 0.45 && (!bestId || bestId === manualId || bestRatio <= manualRatio + 0.12)) {
      setActivePostId(manualId);
      return;
    }

    // Hysteresis prevents rapid play/pause flickering when two cards share ~equal viewport area
    const currentId = activePostIdRef.current;
    const currentRatio = currentId ? ratiosRef.current.get(currentId) || 0 : 0;
    if (currentId && currentRatio >= 0.3 && bestId && bestId !== currentId && bestRatio <= currentRatio + 0.12) {
      return;
    }

    manualOverrideRef.current = null;
    setActivePostId(bestId);
  }, [isSuspended, hasOverlayOpen, pauseAllHomeFeedMedia]);

  useEffect(() => {
    recomputeWinner();
  }, [isSuspended, hasOverlayOpen, recomputeWinner]);

  useEffect(() => {
    const onVisChange = () => {
      recomputeWinner();
    };
    const onPageHide = () => {
      pauseAllHomeFeedMedia();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [recomputeWinner, pauseAllHomeFeedMedia]);

  const reportVisibility = useCallback(
    (postId: string, ratio: number) => {
      if (ratio <= 0.05) {
        ratiosRef.current.delete(postId);
        if (manualOverrideRef.current === postId) {
          manualOverrideRef.current = null;
        }
      } else {
        ratiosRef.current.set(postId, ratio);
      }
      recomputeWinner();
    },
    [recomputeWinner]
  );

  const unregisterCard = useCallback(
    (postId: string) => {
      ratiosRef.current.delete(postId);
      if (manualOverrideRef.current === postId) {
        manualOverrideRef.current = null;
      }
      recomputeWinner();
    },
    [recomputeWinner]
  );

  const requestManualPlay = useCallback((postId: string) => {
    manualOverrideRef.current = postId;
    setActivePostId(postId);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sc_feed_muted', String(next));
      } catch {}
      return next;
    });
  }, []);

  return (
    <FeedPlaybackContext.Provider
      value={{
        activePostId,
        isSuspended,
        hasOverlayOpen,
        isMuted,
        toggleMute,
        setSuspended: setIsSuspended,
        setHasOverlayOpen,
        reportVisibility,
        unregisterCard,
        requestManualPlay,
      }}
    >
      {children}
    </FeedPlaybackContext.Provider>
  );
};

export const useFeedPlayback = () => useContext(FeedPlaybackContext);
