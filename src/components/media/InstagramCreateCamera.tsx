import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  RefreshCw,
  Image as ImageIcon,
  Music,
  Check,
  RotateCcw,
  Radio,
  Sparkles,
  Camera,
  Video,
  Zap,
  ZapOff,
  Timer,
  Grid3x3,
} from 'lucide-react';
import {
  startAudioRecording,
  stopAudioRecording,
  cancelAudioRecording,
  getLastMicError,
} from '../../utils/audioUtils';
import {
  requestCameraPreviewStream,
  attachAudioForVideoRecording,
  attachTrackEndedListener,
  discardPrimedCameraStream,
  queryMediaPermission,
  applyStreamTorch,
  applyStreamZoom,
  subscribeMediaPermissionChange,
  stopMediaStream,
  MediaAccessErrorKind,
} from '../../utils/mediaPermissions';
import { FILTER_PRESETS, FILTER_CLASSES, FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { getSavedAudioTracks, SavedAudioTrack } from '../../utils/reelActions';
import { TikTokSoundPicker } from '../create/TikTokSoundPicker';
import { useBackHandler } from '../../utils/backStack';

export type CreateCameraMode = 'post' | 'story' | 'reel';
type FlashMode = 'off' | 'auto' | 'on';
type TimerSeconds = 0 | 3 | 10;
type ZoomFactor = 1 | 1.5 | 2;

interface InstagramCreateCameraProps {
  isOpen: boolean;
  initialMode?: CreateCameraMode;
  initialAudio?: { file?: File | null; url?: string; title?: string } | null;
  onConsumeInitialAudio?: () => void;
  onClose: () => void;
  onComplete: (
    mode: CreateCameraMode,
    files: File[],
    options?: { audioFile?: File; audioUrl?: string; audioTitle?: string; filter?: string }
  ) => void;
  onGoLive: () => void;
}

function getSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {}
  }
  return '';
}

export const InstagramCreateCamera: React.FC<InstagramCreateCameraProps> = ({
  isOpen,
  initialMode = 'post',
  initialAudio,
  onConsumeInitialAudio,
  onClose,
  onComplete,
  onGoLive,
}) => {
  const [activeMode, setActiveMode] = useState<CreateCameraMode>(initialMode);
  const [subCaptureType, setSubCaptureType] = useState<'photo' | 'video'>(
    initialMode === 'reel' ? 'video' : 'photo'
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [maxReelSec, setMaxReelSec] = useState<15 | 30 | 60>(30);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraErrorKind, setCameraErrorKind] = useState<MediaAccessErrorKind | null>(null);
  const [micMutedNotice, setMicMutedNotice] = useState(false);

  // Authentic Instagram camera tools
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [gridEnabled, setGridEnabled] = useState<boolean>(false);
  const [timerSec, setTimerSec] = useState<TimerSeconds>(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [zoomFactor, setZoomFactor] = useState<ZoomFactor>(1);
  const [hardwareZoomActive, setHardwareZoomActive] = useState<boolean>(false);
  const [screenFlashActive, setScreenFlashActive] = useState<boolean>(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [captured, setCaptured] = useState<{
    file: File;
    mediaType: 'image' | 'video';
    previewUrl: string;
  } | null>(null);

  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const [reelAudioFile, setReelAudioFile] = useState<File | null>(null);
  const [reelAudioUrl, setReelAudioUrl] = useState<string>('');
  const [reelAudioTitle, setReelAudioTitle] = useState<string>('');
  const [savedAudioTracks, setSavedAudioTracks] = useState<SavedAudioTrack[]>(() =>
    getSavedAudioTracks()
  );
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioSheetOpen, setAudioSheetOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const bgSoundAudioRef = useRef<HTMLAudioElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const extraAudioStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const lastViewportTapRef = useRef<number>(0);
  const cameraReqSeqRef = useRef<number>(0);
  const detachVideoEndedRef = useRef<(() => void) | null>(null);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCamInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const [reelAudioFileObjUrl, setReelAudioFileObjUrl] = useState<string>('');

  useEffect(() => {
    if (!reelAudioFile) {
      setReelAudioFileObjUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(reelAudioFile);
    setReelAudioFileObjUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [reelAudioFile]);

  const previewAudioSrc = reelAudioFileObjUrl || reelAudioUrl || '';

  const pauseBgSound = (reset = false) => {
    const a = bgSoundAudioRef.current;
    if (!a) return;
    try {
      a.pause();
      if (reset) a.currentTime = 0;
    } catch {}
  };

  const clearCountdown = () => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (!recorderRef.current && extraAudioStreamRef.current) {
      stopMediaStream(extraAudioStreamRef.current);
      extraAudioStreamRef.current = null;
    }
    setCountdownLeft(null);
  };

  const stopCameraStream = () => {
    cameraReqSeqRef.current += 1;
    clearCountdown();
    pauseBgSound(true);
    if (detachVideoEndedRef.current) {
      detachVideoEndedRef.current();
      detachVideoEndedRef.current = null;
    }
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdTriggeredRef.current = false;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    if (extraAudioStreamRef.current) {
      stopMediaStream(extraAudioStreamRef.current);
      extraAudioStreamRef.current = null;
    }
    if (streamRef.current) {
      void applyStreamTorch(streamRef.current, false);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
  };

  const bindStreamToVideoEl = (stream: MediaStream) => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  };

  const handleUnexpectedVideoEnd = async (endedStream: MediaStream, reqSeq: number) => {
    if (!isOpenRef.current || reqSeq !== cameraReqSeqRef.current || streamRef.current !== endedStream) {
      return;
    }
    stopCameraStream();
    const state = await queryMediaPermission('camera');
    if (!isOpenRef.current) return;
    setIsStarting(false);
    if (state === 'denied') {
      setCameraErrorKind('denied');
      setCameraError('ক্যামেরার অনুমতি বাতিল করা হয়েছে। ব্রাউজার সেটিংস থেকে Allow করে আবার চেষ্টা করুন।');
    } else {
      setCameraErrorKind('revoked');
      setCameraError('ক্যামেরা সংযোগ বিচ্ছিন্ন হয়েছে। পুনরায় চেষ্টা করুন।');
    }
  };

  const attachStreamToVideo = async (
    stream: MediaStream,
    targetFacing: 'user' | 'environment',
    reqSeq: number
  ) => {
    if (!isOpenRef.current || reqSeq !== cameraReqSeqRef.current) {
      stopMediaStream(stream);
      return;
    }
    streamRef.current = stream;
    detachVideoEndedRef.current = attachTrackEndedListener(stream, 'video', () => {
      void handleUnexpectedVideoEnd(stream, reqSeq);
    });
    bindStreamToVideoEl(stream);
    if (videoRef.current) {
      await Promise.race([
        videoRef.current.play().catch(() => {}),
        new Promise((r) => window.setTimeout(r, 800)),
      ]);
    }
    if (!isOpenRef.current || reqSeq !== cameraReqSeqRef.current) {
      stopCameraStream();
      return;
    }
    if (targetFacing === 'environment' && flashMode === 'on') {
      void applyStreamTorch(stream, true);
    }
    if (zoomFactor > 1) {
      const hw = await applyStreamZoom(stream, zoomFactor);
      setHardwareZoomActive(hw);
    } else {
      setHardwareZoomActive(false);
    }
    setIsStarting(false);
    setCameraError(null);
    setCameraErrorKind(null);
  };

  const startCamera = async (targetFacing: 'user' | 'environment', forceRetry = false) => {
    stopCameraStream();
    const mySeq = ++cameraReqSeqRef.current;
    setIsStarting(true);
    setCameraError(null);
    setCameraErrorKind(null);

    const res = await requestCameraPreviewStream(targetFacing, { forceRetry });
    if (!isOpenRef.current || mySeq !== cameraReqSeqRef.current) {
      stopMediaStream(res.stream);
      return;
    }
    if (res.stream) {
      await attachStreamToVideo(res.stream, targetFacing, mySeq);
      return;
    }
    setIsStarting(false);
    setCameraErrorKind(res.errorKind || 'error');
    setCameraError(
      res.error || 'ক্যামেরা চালু করা যায়নি। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।'
    );
  };

  // Re-attach live stream if <video> ref mounts/updates after clearing error or captured preview
  useEffect(() => {
    if (!isOpen || captured || cameraError || !streamRef.current || !videoRef.current) return;
    bindStreamToVideoEl(streamRef.current);
    void videoRef.current.play().catch(() => {});
  }, [isOpen, captured, cameraError, isStarting]);

  useEffect(() => {
    if (!isOpen) {
      discardPrimedCameraStream();
      stopCameraStream();
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      // Unconditionally cancel so even an in-flight mic permission prompt releases hardware on close
      cancelAudioRecording();
      setIsRecordingVoice(false);
      if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setFacingMode('environment');
      setSelectedFilter('Normal');
      setFiltersOpen(false);
      setFlashMode('off');
      setGridEnabled(false);
      setTimerSec(0);
      setZoomFactor(1);
      setHardwareZoomActive(false);
      setReelAudioFile(null);
      setReelAudioUrl('');
      setReelAudioTitle('');
      setVoiceError(null);
      setAudioSheetOpen(false);
      setCameraError(null);
      setCameraErrorKind(null);
      setIsStarting(false);
      setMicMutedNotice(false);
      return;
    }

    setSavedAudioTracks(getSavedAudioTracks());

    setActiveMode(initialMode);
    const defaultCap = initialMode === 'reel' ? 'video' : 'photo';
    setSubCaptureType(defaultCap);

    if (initialAudio && (initialAudio.file || initialAudio.url)) {
      setReelAudioFile(initialAudio.file || null);
      setReelAudioUrl(initialAudio.url || '');
      setReelAudioTitle(initialAudio.title || 'Original Sound');
      onConsumeInitialAudio?.();
    }

    // Ask camera permission on demand when opening Camera (once granted, browser remembers cleanly)
    void startCamera('environment', false);

    return () => {
      stopCameraStream();
    };
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || !initialAudio) return;
    if (initialAudio.file || initialAudio.url) {
      setReelAudioFile(initialAudio.file || null);
      setReelAudioUrl(initialAudio.url || '');
      setReelAudioTitle(initialAudio.title || 'Original Sound');
      onConsumeInitialAudio?.();
    }
  }, [isOpen, initialAudio]);

  useEffect(() => {
    if (!isOpen || !cameraError || (cameraErrorKind !== 'denied' && cameraErrorKind !== 'iframe-blocked' && cameraErrorKind !== 'revoked')) return;
    return subscribeMediaPermissionChange('camera', () => {
      void startCamera(facingMode, true);
    });
  }, [isOpen, cameraError, cameraErrorKind, facingMode]);

  useBackHandler(isOpen, () => {
    if (countdownLeft !== null) {
      clearCountdown();
      return;
    }
    if (audioSheetOpen) {
      setAudioSheetOpen(false);
      return;
    }
    if (captured) {
      if (captured.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setMicMutedNotice(false);
      void startCamera(facingMode, false);
      return;
    }
    discardPrimedCameraStream();
    stopCameraStream();
    onClose();
  });

  const effectiveCaptureType: 'photo' | 'video' =
    activeMode === 'reel' ? 'video' : subCaptureType;

  const handleModeSwitch = (nextMode: CreateCameraMode) => {
    if (isRecording || countdownLeft !== null || nextMode === activeMode) return;
    setActiveMode(nextMode);
    if (nextMode === 'reel') {
      setSubCaptureType('video');
    }
    if (!captured && !streamRef.current) {
      void startCamera(facingMode, false);
    }
  };

  const handleToggleSubCaptureType = (nextType: 'photo' | 'video') => {
    if (isRecording || countdownLeft !== null || activeMode === 'reel' || nextType === subCaptureType) {
      return;
    }
    setSubCaptureType(nextType);
  };

  const handleCycleFlash = () => {
    if (isRecording) return;
    const next: FlashMode = flashMode === 'off' ? 'auto' : flashMode === 'auto' ? 'on' : 'off';
    setFlashMode(next);
    if (facingMode === 'environment' && streamRef.current) {
      void applyStreamTorch(streamRef.current, next === 'on');
    }
  };

  const handleCycleTimer = () => {
    if (isRecording || countdownLeft !== null) return;
    setTimerSec((prev) => (prev === 0 ? 3 : prev === 3 ? 10 : 0));
  };

  const handleSelectZoom = async (z: ZoomFactor) => {
    setZoomFactor(z);
    if (streamRef.current) {
      const hw = await applyStreamZoom(streamRef.current, z);
      setHardwareZoomActive(hw);
    }
  };

  const handleFlipCamera = () => {
    if (isRecording || countdownLeft !== null) return;
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCamera(next, false);
  };

  const handleViewportTap = () => {
    if (captured || cameraError || isRecording) return;
    const now = Date.now();
    if (now - lastViewportTapRef.current < 300) {
      lastViewportTapRef.current = 0;
      handleFlipCamera();
    } else {
      lastViewportTapRef.current = now;
    }
  };

  const executePhotoSnap = async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    // Front screen-flash or rear auto flash pulse
    const needsAutoFlash = flashMode === 'on' || flashMode === 'auto';
    if (facingMode === 'user' && needsAutoFlash) {
      setScreenFlashActive(true);
      await new Promise((r) => window.setTimeout(r, 220));
    } else if (facingMode === 'environment' && flashMode === 'auto') {
      await applyStreamTorch(streamRef.current, true);
      await new Promise((r) => window.setTimeout(r, 140));
    }

    setShutterFlash(true);
    window.setTimeout(() => {
      setShutterFlash(false);
      setScreenFlashActive(false);
    }, 150);

    const rawW = video.videoWidth || 1080;
    const rawH = video.videoHeight || 1920;

    // Crop source rect if digital zoom is active (and not already handled optically)
    const effectiveDigitalZoom = !hardwareZoomActive ? zoomFactor : 1;
    const srcW = Math.round(rawW / effectiveDigitalZoom);
    const srcH = Math.round(rawH / effectiveDigitalZoom);
    const srcX = Math.round((rawW - srcW) / 2);
    const srcY = Math.round((rawH - srcH) / 2);

    const scale = Math.min(1, 1920 / Math.max(srcW, srcH));
    const outW = Math.max(2, Math.round(srcW * scale));
    const outH = Math.max(2, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssFilter = FILTER_CANVAS_CSS[selectedFilter];
    if (cssFilter && cssFilter !== 'none') {
      try {
        ctx.filter = cssFilter;
      } catch {}
    }

    if (facingMode === 'user') {
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

    if (facingMode === 'environment' && flashMode === 'auto') {
      void applyStreamTorch(streamRef.current, false);
    }

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `sc_photo_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        stopCameraStream();
        setCaptured({ file, mediaType: 'image', previewUrl });
      },
      'image/jpeg',
      0.9
    );
  };

  const stopRecordingClean = () => {
    pauseBgSound(true);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    if (extraAudioStreamRef.current) {
      extraAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      extraAudioStreamRef.current = null;
    }
    setIsRecording(false);
  };

  const executeVideoRecordingStart = async (preAcquired?: {
    combinedStream: MediaStream;
    audioStream: MediaStream | null;
    micDenied: boolean;
  }) => {
    if (isRecording) {
      stopRecordingClean();
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      nativeCamInputRef.current?.click();
      return;
    }

    const reqSeq = cameraReqSeqRef.current;
    try {
      // Request microphone ONLY right here when recording video (asks once, browser remembers grant)
      const { combinedStream, audioStream, micDenied } =
        preAcquired || (await attachAudioForVideoRecording(streamRef.current));
      if (!isOpenRef.current || reqSeq !== cameraReqSeqRef.current || !streamRef.current) {
        stopMediaStream(audioStream);
        return;
      }
      if (audioStream) {
        extraAudioStreamRef.current = audioStream;
      }
      setMicMutedNotice(micDenied);

      const mime = getSupportedRecorderMime();
      chunksRef.current = [];
      const recorder = mime
        ? new MediaRecorder(combinedStream, { mimeType: mime })
        : new MediaRecorder(combinedStream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        pauseBgSound(true);
        const finalMime = recorder.mimeType || mime || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          const file = new File([blob], `sc_reel_${Date.now()}.${ext}`, { type: finalMime });
          const previewUrl = URL.createObjectURL(file);
          stopCameraStream();
          setCaptured({ file, mediaType: 'video', previewUrl });
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      if (previewAudioSrc && bgSoundAudioRef.current) {
        try {
          bgSoundAudioRef.current.currentTime = 0;
          bgSoundAudioRef.current.muted = false;
          void bgSoundAudioRef.current.play().catch(() => {});
        } catch {}
      }
      setRecordingSec(0);
      setIsRecording(true);
      const limitSec = activeMode === 'reel' ? maxReelSec : 60;
      timerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => {
          const next = prev + 1;
          if (next >= limitSec) {
            stopRecordingClean();
          }
          return next;
        });
      }, 1000);
    } catch {
      pauseBgSound(true);
      nativeCamInputRef.current?.click();
    }
  };

  const runWithOptionalTimer = (action: () => void) => {
    if (countdownLeft !== null) {
      clearCountdown();
      return;
    }
    if (timerSec === 0) {
      action();
      return;
    }
    let left: number = timerSec;
    setCountdownLeft(left);
    countdownTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearCountdown();
        action();
      } else {
        setCountdownLeft(left);
      }
    }, 1000);
  };

  const handleTakePhoto = () => {
    runWithOptionalTimer(() => {
      void executePhotoSnap();
    });
  };

  const handleToggleVideoRecording = async () => {
    if (isRecording) {
      stopRecordingClean();
      return;
    }
    if (timerSec > 0 && streamRef.current) {
      const reqSeq = cameraReqSeqRef.current;
      const preAudio = await attachAudioForVideoRecording(streamRef.current);
      if (!isOpenRef.current || reqSeq !== cameraReqSeqRef.current || !streamRef.current) {
        stopMediaStream(preAudio.audioStream);
        return;
      }
      if (preAudio.audioStream) {
        extraAudioStreamRef.current = preAudio.audioStream;
      }
      runWithOptionalTimer(() => {
        void executeVideoRecordingStart(preAudio);
      });
      return;
    }
    runWithOptionalTimer(() => {
      void executeVideoRecordingStart();
    });
  };

  const handleRetake = () => {
    if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
    setCaptured(null);
    setMicMutedNotice(false);
    void startCamera(facingMode, false);
  };

  const handleConfirmCaptured = () => {
    if (!captured) return;
    const targetMode: CreateCameraMode =
      captured.mediaType === 'image' && activeMode === 'reel' ? 'post' : activeMode;
    const files = [captured.file];
    const hasAudio = Boolean(reelAudioFile || reelAudioUrl);
    const opt: { audioFile?: File; audioUrl?: string; audioTitle?: string; filter?: string } = {
      ...(selectedFilter !== 'Normal' ? { filter: selectedFilter } : {}),
      ...(hasAudio
        ? {
            ...(reelAudioFile ? { audioFile: reelAudioFile } : {}),
            ...(reelAudioUrl ? { audioUrl: reelAudioUrl } : {}),
            audioTitle: reelAudioTitle || 'Original Audio',
          }
        : {}),
    };
    URL.revokeObjectURL(captured.previewUrl);
    setCaptured(null);
    onClose();
    onComplete(targetMode, files, opt);
  };

  const handleCameraAudioPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const titleVal = f.name.replace(/\.[^/.]+$/, '') || 'Custom Sound';
    setReelAudioFile(f);
    setReelAudioUrl('');
    setReelAudioTitle(titleVal);
    setVoiceError(null);
    setAudioSheetOpen(false);
  };

  const handleGalleryPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files: File[] = Array.from(fileList);
    e.target.value = '';
    stopCameraStream();
    const firstIsImage = files[0]?.type.startsWith('image/');
    const resolvedMode: CreateCameraMode =
      activeMode === 'reel' && firstIsImage ? 'post' : activeMode;
    const hasAudio = Boolean(reelAudioFile || reelAudioUrl);
    const opt: { audioFile?: File; audioUrl?: string; audioTitle?: string; filter?: string } = {
      ...(selectedFilter !== 'Normal' ? { filter: selectedFilter } : {}),
      ...(hasAudio
        ? {
            ...(reelAudioFile ? { audioFile: reelAudioFile } : {}),
            ...(reelAudioUrl ? { audioUrl: reelAudioUrl } : {}),
            audioTitle: reelAudioTitle || 'Original Audio',
          }
        : {}),
    };
    onClose();
    onComplete(resolvedMode, files, opt);
  };

  const handleToggleVoiceAudio = async () => {
    if (isRecordingVoice) {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      setIsRecordingVoice(false);
      const res = await stopAudioRecording(voiceSec);
      let blob = res.blob;
      if ((!blob || blob.size === 0) && res.dataUrl) {
        try {
          blob = await (await fetch(res.dataUrl)).blob();
        } catch {}
      }
      if (blob && blob.size > 0) {
        const mime = (res.mimeType || blob.type || 'audio/webm').split(';')[0].trim();
        const ext = mime.includes('wav')
          ? 'wav'
          : mime.includes('ogg')
          ? 'ogg'
          : mime.includes('mp4') || mime.includes('m4a')
          ? 'm4a'
          : 'webm';
        const f = new File([blob], `camera_sound_${Date.now()}.${ext}`, { type: mime });
        setReelAudioFile(f);
        setReelAudioUrl('');
        setReelAudioTitle('Recorded Sound');
        setAudioSheetOpen(false);
      }
      setVoiceSec(0);
    } else {
      setVoiceError(null);
      pauseBgSound(false);
      const started = await startAudioRecording({ forceRetry: true });
      if (!started) {
        setVoiceError(
          getLastMicError() || 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার পারমিশন Allow করে আবার চেষ্টা করুন।'
        );
        return;
      }
      setVoiceSec(0);
      setIsRecordingVoice(true);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSec((s) => s + 1);
      }, 1000);
    }
  };

  if (!isOpen) return null;

  const limitSec = activeMode === 'reel' ? maxReelSec : 60;
  const recordProgress = Math.min(1, recordingSec / Math.max(1, limitSec));
  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - recordProgress);

  const formatTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const liveFilterClass = FILTER_CLASSES[selectedFilter] || '';
  const digitalScale = !hardwareZoomActive && zoomFactor > 1 ? zoomFactor : 1;

  return (
    <div className="fixed inset-0 z-[120] bg-black flex items-center justify-center select-none">
      <div className="w-full h-[100dvh] md:max-w-[460px] md:h-[92dvh] md:rounded-3xl md:border md:border-neutral-800 bg-black text-white flex flex-col relative overflow-hidden">
        {/* Hidden Native Pickers */}
        <input
          ref={galleryInputRef}
          type="file"
          accept={activeMode === 'reel' ? 'video/*' : 'image/*,video/*'}
          multiple={activeMode === 'post'}
          className="hidden"
          onChange={handleGalleryPicked}
        />
        <input
          ref={nativeCamInputRef}
          type="file"
          accept={effectiveCaptureType === 'video' ? 'video/*' : 'image/*,video/*'}
          capture="environment"
          className="hidden"
          onChange={handleGalleryPicked}
        />
        <input
          ref={audioFileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
          className="hidden"
          onChange={handleCameraAudioPicked}
        />
        {previewAudioSrc ? (
          <audio ref={bgSoundAudioRef} src={previewAudioSrc} loop playsInline className="hidden" />
        ) : null}

        {/* Top Recording Progress Bar */}
        {isRecording && (
          <div className="absolute top-0 inset-x-0 h-1 bg-white/25 z-30">
            <div
              className="h-full bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] transition-all duration-300"
              style={{ width: `${Math.min(100, recordProgress * 100)}%` }}
            />
          </div>
        )}

        {/* Fullscreen Camera / Preview Viewport */}
        <div
          onClick={handleViewportTap}
          className="relative flex-1 bg-neutral-950 overflow-hidden flex items-center justify-center"
        >
          {captured && captured.previewUrl ? (
            captured.mediaType === 'video' ? (
              <video
                src={captured.previewUrl}
                autoPlay
                loop
                playsInline
                controls
                className={`w-full h-full object-contain bg-black ${liveFilterClass}`}
              />
            ) : (
              <img
                src={captured.previewUrl}
                alt="Captured preview"
                className="w-full h-full object-contain bg-black"
              />
            )
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{
                  transform: `${facingMode === 'user' ? 'scaleX(-1) ' : ''}scale(${digitalScale})`,
                }}
                className={`w-full h-full object-cover transition-transform duration-200 ${liveFilterClass} ${
                  cameraError ? 'hidden' : ''
                }`}
              />

              {cameraError ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="px-6 text-center space-y-4 z-10 pb-24 max-w-xs mx-auto"
                >
                  <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <Camera size={28} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-white">
                      {cameraErrorKind === 'unavailable'
                        ? 'ক্যামেরা পাওয়া যায়নি'
                        : cameraErrorKind === 'busy'
                        ? 'ক্যামেরা ব্যস্ত আছে'
                        : cameraErrorKind === 'unsupported' || cameraErrorKind === 'insecure-context'
                        ? 'ক্যামেরা সমর্থিত নয়'
                        : 'ক্যামেরার অনুমতি প্রয়োজন'}
                    </h3>
                    <p className="text-xs text-neutral-300 leading-relaxed">{cameraError}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {cameraErrorKind !== 'unavailable' &&
                      cameraErrorKind !== 'unsupported' &&
                      cameraErrorKind !== 'insecure-context' && (
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode, true)}
                        className="w-full py-3 rounded-xl bg-white text-black text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                      >
                        <Camera size={15} />
                        <span>পুনরায় চেষ্টা করুন</span>
                      </button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => nativeCamInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 border border-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <Video size={14} />
                        <span>ডিভাইস ক্যামেরা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 border border-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <ImageIcon size={14} />
                        <span>গ্যালারি</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* 3x3 Rule-of-Thirds Instagram Grid Overlay */}
                  {gridEnabled && (
                    <div className="absolute inset-0 pointer-events-none z-10">
                      <div className="absolute top-1/3 inset-x-0 h-px bg-white/30" />
                      <div className="absolute top-2/3 inset-x-0 h-px bg-white/30" />
                      <div className="absolute left-1/3 inset-y-0 w-px bg-white/30" />
                      <div className="absolute left-2/3 inset-y-0 w-px bg-white/30" />
                    </div>
                  )}

                  {/* Timer Countdown Overlay (3... 2... 1...) */}
                  {countdownLeft !== null && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        clearCountdown();
                      }}
                      className="absolute inset-0 z-30 bg-black/40 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3"
                    >
                      <span className="text-7xl font-black text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] tabular-nums animate-pulse">
                        {countdownLeft}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-black/70 text-[11px] font-bold text-white/90">
                        বাতিল করতে ট্যাপ করুন
                      </span>
                    </div>
                  )}

                  {isStarting && (
                    <div className="absolute inset-0 bg-black/70 flex items-center justify-center z-20">
                      <span className="text-xs font-semibold text-white/90">ক্যামেরা চালু হচ্ছে...</span>
                    </div>
                  )}

                  {screenFlashActive && (
                    <div className="absolute inset-0 bg-[#FFF8F0] pointer-events-none z-30" />
                  )}

                  {shutterFlash && (
                    <div className="absolute inset-0 bg-white/85 pointer-events-none z-30 transition-opacity duration-150" />
                  )}
                </>
              )}
            </>
          )}

          {/* Top Instagram Camera Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 inset-x-0 px-3.5 pt-3.5 pb-6 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/25 to-transparent z-20"
          >
            <button
              type="button"
              onClick={() => {
                discardPrimedCameraStream();
                stopCameraStream();
                onClose();
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/65 active:scale-90 transition-transform cursor-pointer"
              aria-label="Close camera"
            >
              <X size={22} />
            </button>

            {isRecording ? (
              <div className="flex flex-col items-center gap-1">
                <div className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold tabular-nums flex items-center gap-1.5 shadow-md">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>
                    {formatTime(recordingSec)} / {formatTime(limitSec)}
                  </span>
                </div>
                {micMutedNotice && (
                  <span className="px-2 py-0.5 rounded-full bg-black/75 text-[10px] text-neutral-300 border border-white/15">
                    অডিও ছাড়া রেকর্ড হচ্ছে
                  </span>
                )}
              </div>
            ) : !captured && !cameraError ? (
              <div className="flex items-center gap-2">
                {/* Instagram Flash Cycle (Off / Auto / On) */}
                <button
                  type="button"
                  onClick={handleCycleFlash}
                  className={`min-w-[44px] min-h-[44px] px-3 rounded-full backdrop-blur-md flex items-center justify-center gap-1 active:scale-90 transition-all cursor-pointer ${
                    flashMode !== 'off'
                      ? 'bg-amber-400 text-black font-extrabold'
                      : 'bg-black/40 text-white hover:bg-black/65'
                  }`}
                  aria-label="Toggle flash"
                  title="Flash (Off / Auto / On)"
                >
                  {flashMode === 'off' ? <ZapOff size={18} /> : <Zap size={18} className="fill-current" />}
                  {flashMode !== 'off' && (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider">
                      {flashMode}
                    </span>
                  )}
                </button>

                {(reelAudioFile || reelAudioUrl) ? (
                  <button
                    type="button"
                    onClick={() => setAudioSheetOpen(true)}
                    className="min-h-[38px] px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/25 text-white text-xs font-semibold flex items-center gap-1.5 max-w-[160px] cursor-pointer"
                  >
                    <Music size={13} className="shrink-0" />
                    <span className="truncate">{reelAudioTitle || 'Audio'}</span>
                  </button>
                ) : activeMode === 'reel' ? (
                  <button
                    type="button"
                    onClick={() => setAudioSheetOpen(true)}
                    className="min-h-[38px] px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/25 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Music size={13} className="shrink-0" />
                    <span>Add sound</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <span className="text-xs font-bold tracking-wide text-white/90 uppercase">
                {captured ? 'Preview' : activeMode.toUpperCase()}
              </span>
            )}

            {!captured && !cameraError ? (
              <button
                type="button"
                disabled={isRecording}
                onClick={handleFlipCamera}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/65 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                aria-label="Switch camera"
                title="ক্যামেরা পরিবর্তন (Double-tapও কাজ করবে)"
              >
                <RefreshCw size={18} />
              </button>
            ) : (
              <div className="w-11" />
            )}
          </div>

          {/* Left Vertical Instagram Tool Rail */}
          {!captured && !cameraError && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3 top-[46%] -translate-y-1/2 z-20 flex flex-col items-center gap-3.5"
            >
              {(activeMode === 'reel' || activeMode === 'story' || effectiveCaptureType === 'video') && (
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setAudioSheetOpen(true)}
                  className="flex flex-col items-center gap-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
                  title="সাউন্ড যোগ করুন"
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                      reelAudioFile || reelAudioUrl
                        ? 'bg-white text-black border-white'
                        : 'bg-black/45 text-white border-white/25'
                    }`}
                  >
                    <Music size={17} />
                  </div>
                  <span className="text-[10px] font-semibold">Audio</span>
                </button>
              )}

              <button
                type="button"
                disabled={isRecording}
                onClick={() => setFiltersOpen((f) => !f)}
                className="flex flex-col items-center gap-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
                title="ফিল্টার ও ইফেক্ট"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                    selectedFilter !== 'Normal' || filtersOpen
                      ? 'bg-white text-black border-white'
                      : 'bg-black/45 text-white border-white/25'
                  }`}
                >
                  <Sparkles size={17} />
                </div>
                <span className="text-[10px] font-semibold">
                  {selectedFilter !== 'Normal' ? selectedFilter : 'Effects'}
                </span>
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={handleCycleTimer}
                className="flex flex-col items-center gap-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
                title="সেল্ফ টাইমার (Off / 3s / 10s)"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                    timerSec > 0
                      ? 'bg-white text-black border-white'
                      : 'bg-black/45 text-white border-white/25'
                  }`}
                >
                  <Timer size={17} />
                </div>
                <span className="text-[10px] font-semibold">
                  {timerSec > 0 ? `${timerSec}s` : 'Timer'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setGridEnabled((g) => !g)}
                className="flex flex-col items-center gap-1 text-white drop-shadow cursor-pointer"
                title="3x3 গ্রিড লাইন"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                    gridEnabled
                      ? 'bg-white text-black border-white'
                      : 'bg-black/45 text-white border-white/25'
                  }`}
                >
                  <Grid3x3 size={17} />
                </div>
                <span className="text-[10px] font-semibold">Grid</span>
              </button>

              {activeMode === 'reel' && (
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() =>
                    setMaxReelSec((prev) => (prev === 15 ? 30 : prev === 30 ? 60 : 15))
                  }
                  className="flex flex-col items-center gap-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
                  title="রিলস সময়সীমা"
                >
                  <div className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-xs font-extrabold tabular-nums">
                    {maxReelSec}s
                  </div>
                  <span className="text-[10px] font-semibold">Length</span>
                </button>
              )}
            </div>
          )}

          {/* Bottom Instagram Scrim & Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent pt-8 pb-4 px-4 space-y-3"
          >
            {/* Scrollable Instagram Effects / Filters Strip */}
            {!captured && filtersOpen && !cameraError && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {FILTER_PRESETS.map((preset) => {
                  const active = selectedFilter === preset.name;
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setSelectedFilter(preset.name)}
                      className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <div
                        className={`w-11 h-11 rounded-full border-2 flex items-center justify-center text-[10px] font-extrabold transition-transform ${
                          preset.filterClass
                        } bg-gradient-to-tr from-neutral-800 via-neutral-600 to-neutral-300 ${
                          active ? 'border-white scale-105 shadow-lg' : 'border-white/30 opacity-85'
                        }`}
                      >
                        <span className="drop-shadow text-white">{preset.name.slice(0, 3)}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold ${
                          active ? 'text-white' : 'text-neutral-400'
                        }`}
                      >
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {captured ? (
              <div className="flex items-center gap-3 pb-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="flex-1 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={15} />
                  <span>পুনরায় নিন</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCaptured}
                  className="flex-1 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check size={15} />
                  <span>
                    {activeMode === 'reel'
                      ? 'Reel এডিটরে যান'
                      : activeMode === 'story'
                      ? 'স্টোরিতে যান'
                      : 'পরবর্তী (Next)'}
                  </span>
                </button>
              </div>
            ) : (
              <>
                {/* Zoom 1x / 1.5x / 2x & Quick Photo/Video Row */}
                {!cameraError && (
                  <div className="flex items-center justify-center gap-3">
                    <div className="flex items-center gap-1 bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-full border border-white/15">
                      {([1, 1.5, 2] as const).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => void handleSelectZoom(z)}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                            zoomFactor === z
                              ? 'bg-white text-black'
                              : 'text-neutral-300 hover:text-white'
                          }`}
                        >
                          {z}x
                        </button>
                      ))}
                    </div>

                    {activeMode !== 'reel' && (
                      <div className="flex items-center gap-1 bg-black/50 backdrop-blur-md p-0.5 rounded-full border border-white/15">
                        <button
                          type="button"
                          disabled={isRecording}
                          onClick={() => handleToggleSubCaptureType('photo')}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                            subCaptureType === 'photo'
                              ? 'bg-white text-black'
                              : 'text-neutral-300 hover:text-white'
                          }`}
                        >
                          ছবি
                        </button>
                        <button
                          type="button"
                          disabled={isRecording}
                          onClick={() => handleToggleSubCaptureType('video')}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                            subCaptureType === 'video'
                              ? 'bg-white text-black'
                              : 'text-neutral-300 hover:text-white'
                          }`}
                        >
                          ভিডিও
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Instagram Shutter Row: Gallery | Signature Progress Shutter | Flip */}
                <div className="flex items-center justify-between px-3">
                  {/* Bottom-left: Instagram Square Gallery Button */}
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex flex-col items-center gap-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                    aria-label="Upload from Gallery"
                    title="গ্যালারি থেকে আপলোড করুন"
                  >
                    <div className="w-11 h-11 rounded-xl border-2 border-white/85 bg-neutral-900/90 flex items-center justify-center shadow-lg">
                      <ImageIcon size={20} className="text-white" />
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-200">গ্যালারি</span>
                  </button>

                  {/* Center: Signature Instagram Shutter Ring with Animated SVG Progress Arc */}
                  {!cameraError ? (
                    <div className="relative w-[78px] h-[78px] flex items-center justify-center">
                      {isRecording && (
                        <svg
                          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                          viewBox="0 0 78 78"
                        >
                          <defs>
                            <linearGradient id="igShutterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#F58529" />
                              <stop offset="50%" stopColor="#DD2A7B" />
                              <stop offset="100%" stopColor="#8134AF" />
                            </linearGradient>
                          </defs>
                          <circle
                            cx="39"
                            cy="39"
                            r={ringRadius}
                            fill="none"
                            stroke="rgba(255,255,255,0.22)"
                            strokeWidth="4.5"
                          />
                          <circle
                            cx="39"
                            cy="39"
                            r={ringRadius}
                            fill="none"
                            stroke="url(#igShutterGrad)"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringDashOffset}
                            style={{ transition: 'stroke-dashoffset 0.3s linear' }}
                          />
                        </svg>
                      )}

                      {effectiveCaptureType === 'photo' ? (
                        <button
                          type="button"
                          disabled={isStarting}
                          onPointerDown={() => {
                            if (isStarting || isRecording || countdownLeft !== null) return;
                            holdTriggeredRef.current = false;
                            if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
                            holdTimerRef.current = window.setTimeout(() => {
                              holdTriggeredRef.current = true;
                              void executeVideoRecordingStart();
                            }, 320);
                          }}
                          onPointerUp={() => {
                            if (holdTimerRef.current) {
                              window.clearTimeout(holdTimerRef.current);
                              holdTimerRef.current = null;
                            }
                            if (holdTriggeredRef.current) {
                              stopRecordingClean();
                              holdTriggeredRef.current = false;
                            } else if (!isStarting && !isRecording) {
                              handleTakePhoto();
                            }
                          }}
                          onPointerLeave={() => {
                            if (holdTimerRef.current) {
                              window.clearTimeout(holdTimerRef.current);
                              holdTimerRef.current = null;
                            }
                            if (holdTriggeredRef.current) {
                              stopRecordingClean();
                              holdTriggeredRef.current = false;
                            }
                          }}
                          onPointerCancel={() => {
                            if (holdTimerRef.current) {
                              window.clearTimeout(holdTimerRef.current);
                              holdTimerRef.current = null;
                            }
                            if (holdTriggeredRef.current) {
                              stopRecordingClean();
                              holdTriggeredRef.current = false;
                            }
                          }}
                          className={`w-[72px] h-[72px] rounded-full border-[4px] p-1.5 flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer ${
                            isRecording ? 'border-transparent scale-105' : 'border-white'
                          }`}
                          aria-label="Tap for photo, hold for video"
                          title="ছবি তুলতে ট্যাপ করুন, ভিডিও করতে চেপে ধরুন"
                        >
                          <span
                            className={`w-full h-full rounded-full transition-colors ${
                              isRecording ? 'bg-rose-500 scale-75' : 'bg-white'
                            }`}
                          />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isStarting}
                          onClick={handleToggleVideoRecording}
                          className={`w-[72px] h-[72px] rounded-full border-[4px] p-1.5 flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer ${
                            isRecording ? 'border-transparent scale-105' : 'border-white'
                          }`}
                          aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
                        >
                          {isRecording ? (
                            <span className="w-7 h-7 rounded-md bg-rose-500" />
                          ) : (
                            <span className="w-full h-full rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
                          )}
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => nativeCamInputRef.current?.click()}
                      className="w-[72px] h-[72px] rounded-full border-[4px] border-white bg-white/15 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                      aria-label="Open device camera"
                    >
                      <Camera size={26} className="text-white" />
                    </button>
                  )}

                  {/* Bottom-right: Instagram Flip Camera */}
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={
                      cameraError
                        ? () => void startCamera(facingMode, true)
                        : handleFlipCamera
                    }
                    className="flex flex-col items-center gap-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                    aria-label="Flip Camera"
                  >
                    <div className="w-11 h-11 rounded-full bg-neutral-900/90 border border-white/25 flex items-center justify-center">
                      <RefreshCw size={18} className="text-white" />
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-200">
                      {cameraError ? 'রিলোড' : 'ফ্লিপ'}
                    </span>
                  </button>
                </div>

                {/* Instagram Bottom Mode Carousel: POST · STORY · REEL · LIVE */}
                <div className="flex items-center justify-center gap-5 pt-1 border-t border-white/10">
                  {(
                    [
                      { id: 'post', label: 'POST' },
                      { id: 'story', label: 'STORY' },
                      { id: 'reel', label: 'REEL' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => handleModeSwitch(m.id)}
                      className={`py-1.5 px-2 text-xs tracking-wider transition-all cursor-pointer ${
                        activeMode === m.id
                          ? 'text-white font-extrabold border-b-2 border-white'
                          : 'text-neutral-400 font-semibold hover:text-neutral-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      stopCameraStream();
                      onClose();
                      onGoLive();
                    }}
                    className="py-1.5 px-2 text-xs tracking-wider font-semibold text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Radio size={12} className="text-rose-500" />
                    <span>LIVE</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* TikTok-Style Sound Library & Voiceover Sheet for Camera */}
        {audioSheetOpen && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setAudioSheetOpen(false);
            }}
            className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full md:max-w-lg bg-neutral-950 border-t md:border border-neutral-800 rounded-t-3xl md:rounded-3xl md:mb-6 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Music size={16} className="text-rose-500" />
                  <h3 className="text-sm font-bold text-white">Sounds</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAudioSheetOpen(false)}
                  className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-400 cursor-pointer"
                  aria-label="Close sounds"
                >
                  <X size={18} />
                </button>
              </div>

              <TikTokSoundPicker
                selectedTitle={reelAudioTitle}
                hasCustomSound={Boolean(reelAudioFile || reelAudioUrl)}
                savedAudioTracks={savedAudioTracks}
                onSelectBuiltinTrack={(file, titleVal, previewUrl) => {
                  URL.revokeObjectURL(previewUrl);
                  setReelAudioFile(file);
                  setReelAudioUrl('');
                  setReelAudioTitle(titleVal);
                  setAudioSheetOpen(false);
                }}
                onSelectSavedTrack={(track) => {
                  setReelAudioFile(null);
                  setReelAudioUrl(track.url);
                  setReelAudioTitle(track.title);
                  setAudioSheetOpen(false);
                }}
                onUploadAudioClick={() => audioFileInputRef.current?.click()}
                onToggleVoiceRecord={() => void handleToggleVoiceAudio()}
                isRecordingVoice={isRecordingVoice}
                voiceSec={voiceSec}
                voiceError={voiceError}
                onClearSelectedSound={() => {
                  setReelAudioFile(null);
                  setReelAudioUrl('');
                  setReelAudioTitle('');
                }}
                onClose={() => setAudioSheetOpen(false)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
