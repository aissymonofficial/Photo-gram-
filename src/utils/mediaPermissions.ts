/**
 * Centralized Browser Camera & Microphone Permission Manager
 *
 * Principles:
 * 1. The browser itself (origin permissions) is the ONLY source of truth.
 *    Never stores fake granted/denied booleans in localStorage, sessionStorage, or Firebase.
 * 2. Camera and Microphone permissions are queried, requested, and monitored independently.
 * 3. Never requests permissions automatically on app load, login, refresh, or navigation.
 *    `getUserMedia()` is invoked only inside an explicit user-triggered feature action.
 * 4. Preserves user-gesture activation on mobile Chrome, Safari, and Android WebViews by
 *    invoking `navigator.mediaDevices.getUserMedia()` synchronously without awaiting
 *    `navigator.permissions.query()` beforehand.
 * 5. Hardware streams are cleanly released via `stopMediaStream()` when features close.
 */

export type MediaPermissionKind = 'camera' | 'microphone';

export type MediaPermissionState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported'
  | 'unknown';

export type MediaAccessErrorKind =
  | 'denied'
  | 'revoked'
  | 'iframe-blocked'
  | 'insecure-context'
  | 'unsupported'
  | 'unavailable'
  | 'busy'
  | 'error';

export interface MediaStreamResult {
  stream: MediaStream | null;
  error?: string;
  errorKind?: MediaAccessErrorKind;
  denied?: boolean;
  iframeBlocked?: boolean;
}

export interface AttachedAudioResult {
  combinedStream: MediaStream;
  audioStream: MediaStream | null;
  hasAudio: boolean;
  micDenied: boolean;
  errorKind?: MediaAccessErrorKind;
  error?: string;
}

// Purge any legacy fake permission keys saved by earlier versions
const LEGACY_STORAGE_KEYS = [
  'sc_cam_perm_granted_v1',
  'sc_mic_perm_granted_v1',
  'sc_media_perm_denials_v1',
];

function purgeLegacyFakePermissionStorage() {
  try {
    LEGACY_STORAGE_KEYS.forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {}
      try {
        window.sessionStorage.removeItem(key);
      } catch {}
    });
  } catch {}
}

if (typeof window !== 'undefined') {
  purgeLegacyFakePermissionStorage();
}

/**
 * Checks whether the current origin is a secure context eligible for WebRTC media APIs.
 * Localhost / 127.0.0.1 are treated as secure contexts by browsers.
 */
export function isMediaSecureContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
  const host = window.location?.hostname || '';
  return (
    window.location?.protocol === 'https:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  );
}

/**
 * Returns true if the browser exposes `navigator.mediaDevices.getUserMedia`.
 */
export function isGetUserMediaSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

/**
 * Safely stops every track on one or more MediaStreams so camera/mic hardware turns off immediately.
 */
export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {}
    });
  } catch {}
}

/**
 * Stops only audio or video tracks on a stream without disturbing the other track kind.
 */
export function stopMediaTracksByKind(
  stream: MediaStream | null | undefined,
  kind: 'audio' | 'video'
): void {
  if (!stream) return;
  try {
    const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
    tracks.forEach((track) => {
      try {
        track.stop();
      } catch {}
    });
  } catch {}
}

/**
 * Watches active tracks of the given kind for unexpected termination (e.g. runtime permission
 * revocation in browser settings or camera/mic unplug). Returns a detach function that MUST be
 * called before intentional `track.stop()` so closing a camera never triggers a revoked error.
 */
export function attachTrackEndedListener(
  stream: MediaStream | null | undefined,
  kind: 'audio' | 'video',
  onUnexpectedEnd: () => void
): () => void {
  if (!stream) return () => {};
  const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
  if (tracks.length === 0) return () => {};
  let active = true;
  const handler = () => {
    if (!active) return;
    active = false;
    onUnexpectedEnd();
  };
  tracks.forEach((t) => {
    try {
      t.addEventListener('ended', handler);
    } catch {}
  });
  return () => {
    active = false;
    tracks.forEach((t) => {
      try {
        t.removeEventListener('ended', handler);
      } catch {}
    });
  };
}

/**
 * Queries the real browser permission state independently for 'camera' or 'microphone'.
 * Never reads localStorage or sessionStorage.
 * Returns:
 * - 'granted': browser currently holds a valid persistent grant
 * - 'denied': browser is currently blocking access
 * - 'prompt': browser will show the native prompt on next getUserMedia() call
 * - 'unsupported': browser lacks getUserMedia or origin is not secure HTTPS
 * - 'unknown': browser does not support navigator.permissions.query() for this kind (e.g. Safari/Firefox/older WebView)
 */
export async function queryMediaPermission(
  kind: MediaPermissionKind
): Promise<MediaPermissionState> {
  if (typeof navigator === 'undefined') return 'unsupported';
  if (!isMediaSecureContext() || !isGetUserMediaSupported()) return 'unsupported';

  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: kind as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    }
  } catch {
    // Browsers like Safari/Firefox/some Android WebViews don't support querying 'camera'/'microphone'.
    // Return 'unknown' honestly — never fabricate 'granted'.
  }

  return 'unknown';
}

/**
 * Reads both camera and microphone real browser permission states independently.
 */
export async function queryAllMediaPermissions(): Promise<{
  camera: MediaPermissionState;
  microphone: MediaPermissionState;
}> {
  const [camera, microphone] = await Promise.all([
    queryMediaPermission('camera'),
    queryMediaPermission('microphone'),
  ]);
  return { camera, microphone };
}

/**
 * Deprecated no-op kept solely for backwards compatibility if any caller references it.
 * Real permission state is never cached in sessionStorage or localStorage.
 */
export function clearPermissionDenialCache(_kind?: MediaPermissionKind) {
  purgeLegacyFakePermissionStorage();
}

/**
 * Watches real browser permission state transitions for 'camera' or 'microphone'.
 * Fires `onGranted` ONLY when the browser genuinely transitions to 'granted' (e.g. after user
 * changes site settings from Block -> Allow). Never triggers `getUserMedia()` on page load.
 */
export function subscribeMediaPermissionChange(
  kind: MediaPermissionKind,
  onGranted: () => void,
  onStateChange?: (nextState: MediaPermissionState) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let cancelled = false;
  let permStatus: PermissionStatus | null = null;
  let lastTriggerAt = 0;

  let lastKnownState: MediaPermissionState = 'unknown';
  let initialized = false;

  const emitIfChanged = (state: MediaPermissionState, prev: MediaPermissionState) => {
    if (cancelled) return;
    if (state !== prev) {
      onStateChange?.(state);
    }
    // Only fire onGranted on a genuine non-granted -> granted transition (never unknown -> granted)
    if (state === 'granted' && (prev === 'denied' || prev === 'prompt')) {
      const now = Date.now();
      if (now - lastTriggerAt < 800) return;
      lastTriggerAt = now;
      onGranted();
    }
  };

  const checkCurrentState = async () => {
    if (cancelled) return;
    const state = await queryMediaPermission(kind);
    if (cancelled) return;
    const prev = lastKnownState;
    lastKnownState = state;
    if (!initialized) {
      initialized = true;
      onStateChange?.(state);
      return;
    }
    emitIfChanged(state, prev);
  };

  if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
    navigator.permissions
      .query({ name: kind as PermissionName })
      .then((status) => {
        if (cancelled) return;
        permStatus = status;
        const initial = status.state as MediaPermissionState;
        lastKnownState = initial;
        initialized = true;
        onStateChange?.(initial);
        status.onchange = () => {
          if (cancelled) return;
          const prev = lastKnownState;
          const next = status.state as MediaPermissionState;
          lastKnownState = next;
          initialized = true;
          emitIfChanged(next, prev);
        };
      })
      .catch(() => {
        initialized = true;
      });
  } else {
    initialized = true;
  }

  const handleResume = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    void checkCurrentState();
  };

  window.addEventListener('focus', handleResume);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleResume);
  }

  return () => {
    cancelled = true;
    if (permStatus) {
      try {
        permStatus.onchange = null;
      } catch {}
    }
    window.removeEventListener('focus', handleResume);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleResume);
    }
  };
}

/**
 * Classifies a `getUserMedia` error accurately across desktop Chrome, Safari, Android Chrome, and WebView.
 */
function classifyMediaError(
  err: any,
  kind: 'camera' | 'microphone' | 'both'
): { errorKind: MediaAccessErrorKind; error: string; denied: boolean; iframeBlocked: boolean } {
  const name = err?.name || '';
  const msg = String(err?.message || '').toLowerCase();

  const labelBn =
    kind === 'camera'
      ? 'ক্যামেরা'
      : kind === 'microphone'
      ? 'মাইক্রোফোন'
      : 'ক্যামেরা ও মাইক্রোফোন';

  const isIframeBlocked =
    msg.includes('permissions policy') ||
    msg.includes('feature policy') ||
    name === 'SecurityError';

  if (isIframeBlocked) {
    return {
      errorKind: 'iframe-blocked',
      denied: true,
      iframeBlocked: true,
      error: `প্রিভিউ উইন্ডোতে ${labelBn} ব্লক করা আছে। নতুন ব্রাউজার ট্যাবে (HTTPS) ওপেন করুন অথবা ডিভাইস অপশন ব্যবহার করুন।`,
    };
  }

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    const isDismissed = msg.includes('dismissed');
    return {
      errorKind: 'denied',
      denied: true,
      iframeBlocked: false,
      error: isDismissed
        ? `${labelBn} অনুমতির ডায়ালগ বন্ধ করা হয়েছে। ব্যবহার করতে পুনরায় চেষ্টা করে Allow করুন।`
        : `${labelBn}-এর অনুমতি ব্লক করা আছে। ব্রাউজার সেটিংস (Site settings) থেকে ${labelBn} Allow করে আবার চেষ্টা করুন।`,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      errorKind: 'unavailable',
      denied: false,
      iframeBlocked: false,
      error:
        kind === 'camera'
          ? 'এই ডিভাইসে কোনো ক্যামেরা পাওয়া যায়নি। গ্যালারি থেকে ছবি বা ভিডিও নির্বাচন করুন।'
          : kind === 'microphone'
          ? 'এই ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি।'
          : 'এই ডিভাইসে ক্যামেরা বা মাইক্রোফোন পাওয়া যায়নি।',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      errorKind: 'busy',
      denied: false,
      iframeBlocked: false,
      error: `${labelBn}টি অন্য কোনো অ্যাপ ব্যবহার করছে। সেটি বন্ধ করে আবার চেষ্টা করুন।`,
    };
  }

  if (name === 'AbortError' || name === 'InvalidStateError') {
    return {
      errorKind: 'revoked',
      denied: false,
      iframeBlocked: false,
      error: `${labelBn} চালু করা সম্ভব হয়নি বা অনুমতি বাতিল হয়েছে। আবার চেষ্টা করুন।`,
    };
  }

  return {
    errorKind: 'error',
    denied: false,
    iframeBlocked: false,
    error: `${labelBn} চালু করা যায়নি। আবার চেষ্টা করুন।`,
  };
}

/**
 * Safely toggles hardware LED torch on supported rear camera tracks without failing desktop/front cameras.
 */
export async function applyStreamTorch(
  stream: MediaStream | null,
  enabled: boolean
): Promise<boolean> {
  if (!stream) return false;
  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack || typeof videoTrack.applyConstraints !== 'function') return false;
  try {
    const caps: any = typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {};
    if (!caps || !('torch' in caps)) return false;
    await videoTrack.applyConstraints({
      advanced: [{ torch: enabled } as any],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely applies hardware optical/sensor zoom on supported camera tracks, returning whether hardware zoom succeeded.
 */
export async function applyStreamZoom(
  stream: MediaStream | null,
  zoomFactor: number
): Promise<boolean> {
  if (!stream) return false;
  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack || typeof videoTrack.applyConstraints !== 'function') return false;
  try {
    const caps: any = typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {};
    if (!caps || !caps.zoom) return false;
    const minZ = typeof caps.zoom.min === 'number' ? caps.zoom.min : 1;
    const maxZ = typeof caps.zoom.max === 'number' ? caps.zoom.max : zoomFactor;
    const clamped = Math.max(minZ, Math.min(maxZ, zoomFactor));
    await videoTrack.applyConstraints({
      advanced: [{ zoom: clamped } as any],
    });
    return true;
  } catch {
    return false;
  }
}

interface PendingCameraEntry {
  facingMode: 'user' | 'environment';
  promise: Promise<MediaStreamResult>;
  settled: boolean;
  result: MediaStreamResult | null;
  claimed: boolean;
  primeTimer: number | null;
}

let activeCameraEntry: PendingCameraEntry | null = null;

function createCameraPreviewPromise(
  facingMode: 'user' | 'environment'
): Promise<MediaStreamResult> {
  if (!isMediaSecureContext()) {
    return Promise.resolve({
      stream: null,
      errorKind: 'insecure-context',
      error: 'ক্যামেরা ব্যবহারের জন্য নিরাপদ HTTPS সংযোগ প্রয়োজন।',
    });
  }
  if (!isGetUserMediaSupported()) {
    return Promise.resolve({
      stream: null,
      errorKind: 'unsupported',
      error: 'এই ব্রাউজারে সরাসরি ক্যামেরা সাপোর্ট করছে না। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।',
    });
  }

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1080 },
        height: { ideal: 1920 },
      },
      audio: false,
    },
    {
      video: { facingMode: { ideal: facingMode } },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  return (async () => {
    let lastErr: any = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        return { stream };
      } catch (err: any) {
        lastErr = err;
        if (
          err?.name === 'NotAllowedError' ||
          err?.name === 'PermissionDeniedError' ||
          err?.name === 'SecurityError' ||
          err?.name === 'NotFoundError' ||
          err?.name === 'DevicesNotFoundError' ||
          err?.name === 'NotReadableError' ||
          err?.name === 'TrackStartError'
        ) {
          break;
        }
      }
    }

    return {
      stream: null,
      ...classifyMediaError(lastErr, 'camera'),
    };
  })();
}

function clearPendingCameraEntry(entry: PendingCameraEntry, stopUnclaimedStream: boolean) {
  if (entry.primeTimer !== null) {
    window.clearTimeout(entry.primeTimer);
    entry.primeTimer = null;
  }
  if (activeCameraEntry === entry) {
    activeCameraEntry = null;
  }
  if (stopUnclaimedStream && entry.result?.stream) {
    stopMediaStream(entry.result.stream);
    entry.result = null;
  }
}

/**
 * Starts a camera preview request synchronously inside a user tap handler before React mounts
 * the camera modal, preserving transient user activation on Android WebView & iOS Safari.
 * The mounted modal adopts this exact request via `requestCameraPreviewStream()`.
 */
export function primeCameraPreviewStream(facingMode: 'user' | 'environment'): void {
  if (typeof window === 'undefined') return;
  if (!isMediaSecureContext() || !isGetUserMediaSupported()) return;
  if (activeCameraEntry && !activeCameraEntry.settled && activeCameraEntry.facingMode === facingMode) {
    return;
  }
  if (activeCameraEntry) {
    clearPendingCameraEntry(activeCameraEntry, true);
  }

  const entry: PendingCameraEntry = {
    facingMode,
    promise: Promise.resolve({ stream: null }),
    settled: false,
    result: null,
    claimed: false,
    primeTimer: null,
  };

  entry.promise = createCameraPreviewPromise(facingMode).then((res) => {
    entry.settled = true;
    entry.result = res;
    if (activeCameraEntry !== entry) {
      // Discarded before settling — release hardware immediately
      if (!entry.claimed && res.stream) {
        stopMediaStream(res.stream);
      }
    }
    return res;
  });

  // Safety net: if the caller primed a stream but never mounted a consumer, release hardware quickly
  entry.primeTimer = window.setTimeout(() => {
    if (!entry.claimed) {
      clearPendingCameraEntry(entry, true);
    }
  }, 4000);

  activeCameraEntry = entry;
}

/**
 * Releases any primed-but-unclaimed camera preview request immediately (e.g. on modal close/cancel).
 */
export function discardPrimedCameraStream(): void {
  if (activeCameraEntry && !activeCameraEntry.claimed) {
    clearPendingCameraEntry(activeCameraEntry, true);
  }
}

/**
 * Opens camera stream for live preview WITHOUT requesting microphone.
 * - Never awaits Permissions API before calling `getUserMedia()` (preserves user gesture token).
 * - If permission was already granted in the browser, the stream opens immediately with ZERO dialog.
 * - If permission is 'prompt', the real native browser permission dialog appears once.
 * - Reuses any matching primed or in-flight request so StrictMode double-mounts never trigger
 *   duplicate native permission prompts.
 */
export async function requestCameraPreviewStream(
  facingMode: 'user' | 'environment',
  options?: { forceRetry?: boolean }
): Promise<MediaStreamResult> {
  const canReuse =
    !options?.forceRetry &&
    activeCameraEntry &&
    activeCameraEntry.facingMode === facingMode &&
    (!activeCameraEntry.settled || (activeCameraEntry.result?.stream && !activeCameraEntry.claimed));

  if (canReuse && activeCameraEntry) {
    const entry = activeCameraEntry;
    if (!entry.settled) {
      // Reuse in-flight request (StrictMode remount or primed gesture handoff)
      entry.claimed = true;
      if (entry.primeTimer !== null) {
        window.clearTimeout(entry.primeTimer);
        entry.primeTimer = null;
      }
      const res = await entry.promise;
      if (activeCameraEntry === entry) {
        activeCameraEntry = null;
      }
      return res;
    }
    // Already settled with a live unclaimed stream from primeCameraPreviewStream()
    const stream = entry.result?.stream;
    const isLive = Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live'));
    entry.claimed = true;
    clearPendingCameraEntry(entry, false);
    if (isLive && stream) {
      return { stream };
    }
  } else if (activeCameraEntry && !activeCameraEntry.claimed && activeCameraEntry.facingMode !== facingMode) {
    clearPendingCameraEntry(activeCameraEntry, true);
  }

  const entry: PendingCameraEntry = {
    facingMode,
    promise: Promise.resolve({ stream: null }),
    settled: false,
    result: null,
    claimed: true,
    primeTimer: null,
  };

  activeCameraEntry = entry;
  entry.promise = createCameraPreviewPromise(facingMode).then((res) => {
    entry.settled = true;
    entry.result = res;
    if (activeCameraEntry === entry) {
      activeCameraEntry = null;
    }
    return res;
  });

  return entry.promise;
}

/**
 * Lazily requests microphone audio ONLY when the user explicitly starts video/audio recording.
 * Keeps Camera and Microphone permissions strictly independent.
 */
export async function attachAudioForVideoRecording(
  baseVideoStream: MediaStream
): Promise<AttachedAudioResult> {
  if (!isMediaSecureContext() || !isGetUserMediaSupported()) {
    return {
      combinedStream: baseVideoStream,
      audioStream: null,
      hasAudio: false,
      micDenied: false,
      errorKind: !isMediaSecureContext() ? 'insecure-context' : 'unsupported',
    };
  }

  if (baseVideoStream.getAudioTracks().some((t) => t.readyState === 'live')) {
    return {
      combinedStream: baseVideoStream,
      audioStream: null,
      hasAudio: true,
      micDenied: false,
    };
  }

  try {
    let audioStream: MediaStream;
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (innerErr: any) {
      if (
        innerErr?.name === 'NotAllowedError' ||
        innerErr?.name === 'PermissionDeniedError' ||
        innerErr?.name === 'SecurityError' ||
        innerErr?.name === 'NotFoundError' ||
        innerErr?.name === 'DevicesNotFoundError' ||
        innerErr?.name === 'NotReadableError' ||
        innerErr?.name === 'TrackStartError'
      ) {
        throw innerErr;
      }
      audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    const tracks = [...baseVideoStream.getVideoTracks(), ...audioStream.getAudioTracks()];
    return {
      combinedStream: new MediaStream(tracks),
      audioStream,
      hasAudio: audioStream.getAudioTracks().length > 0,
      micDenied: false,
    };
  } catch (err: any) {
    const classified = classifyMediaError(err, 'microphone');
    return {
      combinedStream: baseVideoStream,
      audioStream: null,
      hasAudio: false,
      micDenied: classified.denied,
      errorKind: classified.errorKind,
      error: classified.error,
    };
  }
}

/**
 * Requests microphone stream directly inside the user click/tap gesture (WITHOUT camera).
 * - If permission was already granted, returns the live stream immediately without any dialog.
 * - If permission is 'prompt', triggers the real native browser permission dialog once.
 */
export async function requestMicrophoneStream(_options?: {
  forceRetry?: boolean;
}): Promise<MediaStreamResult> {
  if (!isMediaSecureContext()) {
    return {
      stream: null,
      errorKind: 'insecure-context',
      error: 'মাইক্রোফোন ব্যবহারের জন্য নিরাপদ HTTPS সংযোগ প্রয়োজন।',
    };
  }
  if (!isGetUserMediaSupported()) {
    return {
      stream: null,
      errorKind: 'unsupported',
      error: 'এই ব্রাউজার বা ডিভাইসে মাইক্রোফোন সাপোর্ট নেই।',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: { ideal: 44100 },
      },
      video: false,
    });
    return { stream };
  } catch (err: any) {
    if (
      err?.name !== 'NotAllowedError' &&
      err?.name !== 'PermissionDeniedError' &&
      err?.name !== 'SecurityError' &&
      err?.name !== 'NotFoundError' &&
      err?.name !== 'DevicesNotFoundError' &&
      err?.name !== 'NotReadableError' &&
      err?.name !== 'TrackStartError'
    ) {
      try {
        const plainStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        return { stream: plainStream };
      } catch (plainErr: any) {
        err = plainErr;
      }
    }

    return {
      stream: null,
      ...classifyMediaError(err, 'microphone'),
    };
  }
}

/**
 * Requests stream for WebRTC audio or video calls via the single centralized manager.
 * - Audio calls request microphone ONLY (never camera).
 * - Video calls request both microphone and camera cleanly.
 */
export async function requestCallMediaStream(
  type: 'audio' | 'video',
  facingMode: 'user' | 'environment' = 'user'
): Promise<MediaStreamResult> {
  if (type === 'audio') {
    return requestMicrophoneStream();
  }

  if (!isMediaSecureContext()) {
    return {
      stream: null,
      errorKind: 'insecure-context',
      error: 'ভিডিও কলের জন্য নিরাপদ HTTPS সংযোগ প্রয়োজন।',
    };
  }
  if (!isGetUserMediaSupported()) {
    return {
      stream: null,
      errorKind: 'unsupported',
      error: 'এই ব্রাউজারে অডিও/ভিডিও কল সমর্থিত নয়।',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    });
    return { stream };
  } catch (err: any) {
    if (
      err?.name !== 'NotAllowedError' &&
      err?.name !== 'PermissionDeniedError' &&
      err?.name !== 'SecurityError' &&
      err?.name !== 'NotFoundError' &&
      err?.name !== 'DevicesNotFoundError' &&
      err?.name !== 'NotReadableError' &&
      err?.name !== 'TrackStartError'
    ) {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: { ideal: facingMode } },
        });
        return { stream: fallbackStream };
      } catch (fbErr: any) {
        err = fbErr;
      }
    }

    return {
      stream: null,
      ...classifyMediaError(err, 'both'),
    };
  }
}
