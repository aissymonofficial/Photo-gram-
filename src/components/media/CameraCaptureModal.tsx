import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  RefreshCw,
  X,
  Check,
  RotateCcw,
  Image as ImageIcon,
  Zap,
  ZapOff,
  Timer,
  Grid3x3,
  Sparkles,
} from 'lucide-react';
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
import { useBackHandler } from '../../utils/backStack';

export interface CapturedMediaResult {
  file: File;
  mediaType: 'image' | 'video';
  previewUrl: string;
}

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'photo' | 'video' | 'both';
  initialCaptureType?: 'photo' | 'video';
  onCapture: (result: CapturedMediaResult) => void;
  onFallbackGallery?: (files: FileList) => void;
}

type FlashMode = 'off' | 'auto' | 'on';
type TimerSeconds = 0 | 3 | 10;
type ZoomFactor = 1 | 1.5 | 2;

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

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  mode = 'both',
  initialCaptureType = 'photo',
  onCapture,
  onFallbackGallery,
}) => {
  const [captureType, setCaptureType] = useState<'photo' | 'video'>(
    mode === 'video' ? 'video' : mode === 'photo' ? 'photo' : initialCaptureType
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<MediaAccessErrorKind | null>(null);
  const [isStarting, setIsStarting] = useState(true);
  const [micMutedNotice, setMicMutedNotice] = useState(false);
  const [captured, setCaptured] = useState<CapturedMediaResult | null>(null);

  // Authentic Instagram Camera Tools
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [gridEnabled, setGridEnabled] = useState<boolean>(false);
  const [timerSec, setTimerSec] = useState<TimerSeconds>(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [zoomFactor, setZoomFactor] = useState<ZoomFactor>(1);
  const [hardwareZoomActive, setHardwareZoomActive] = useState<boolean>(false);
  const [selectedFilter, setSelectedFilter] = useState<string>('Normal');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [screenFlashActive, setScreenFlashActive] = useState<boolean>(false);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const extraAudioStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const lastViewportTapRef = useRef<number>(0);
  const cameraReqSeqRef = useRef<number>(0);
  const detachVideoEndedRef = useRef<(() => void) | null>(null);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  const galleryFallbackRef = useRef<HTMLInputElement>(null);
  const nativeCamFallbackRef = useRef<HTMLInputElement>(null);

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

  const stopStream = () => {
    cameraReqSeqRef.current += 1;
    clearCountdown();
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
    stopStream();
    const state = await queryMediaPermission('camera');
    if (!isOpenRef.current) return;
    setIsStarting(false);
    if (state === 'denied') {
      setErrorKind('denied');
      setErrorMsg('ক্যামেরার অনুমতি বাতিল করা হয়েছে। ব্রাউজার সেটিংস থেকে Allow করে আবার চেষ্টা করুন।');
    } else {
      setErrorKind('revoked');
      setErrorMsg('ক্যামেরা সংযোগ বিচ্ছিন্ন হয়েছে। পুনরায় চেষ্টা করুন।');
    }
  };

  const startCamera = async (targetFacing: 'user' | 'environment', forceRetry = false) => {
    stopStream();
    const mySeq = ++cameraReqSeqRef.current;
    setIsStarting(true);
    setErrorMsg(null);
    setErrorKind(null);

    const res = await requestCameraPreviewStream(targetFacing, { forceRetry });
    // If modal closed or another camera request started while waiting for browser prompt, release hardware immediately
    if (!isOpenRef.current || mySeq !== cameraReqSeqRef.current) {
      stopMediaStream(res.stream);
      return;
    }
    if (res.stream) {
      streamRef.current = res.stream;
      detachVideoEndedRef.current = attachTrackEndedListener(res.stream, 'video', () => {
        void handleUnexpectedVideoEnd(res.stream!, mySeq);
      });
      bindStreamToVideoEl(res.stream);
      if (videoRef.current) {
        await Promise.race([
          videoRef.current.play().catch(() => {}),
          new Promise((r) => window.setTimeout(r, 800)),
        ]);
      }
      if (!isOpenRef.current || mySeq !== cameraReqSeqRef.current) {
        stopStream();
        return;
      }
      if (targetFacing === 'environment' && flashMode === 'on') {
        void applyStreamTorch(res.stream, true);
      }
      if (zoomFactor > 1) {
        const hw = await applyStreamZoom(res.stream, zoomFactor);
        setHardwareZoomActive(hw);
      } else {
        setHardwareZoomActive(false);
      }
      setIsStarting(false);
      return;
    }

    setIsStarting(false);
    setErrorKind(res.errorKind || 'error');
    setErrorMsg(
      res.error || 'ক্যামেরা চালু করা যায়নি। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।'
    );
  };

  // Re-attach live stream if <video> ref mounts/updates after clearing error or captured preview
  useEffect(() => {
    if (!isOpen || captured || errorMsg || !streamRef.current || !videoRef.current) return;
    bindStreamToVideoEl(streamRef.current);
    void videoRef.current.play().catch(() => {});
  }, [isOpen, captured, errorMsg, isStarting]);

  useEffect(() => {
    if (!isOpen) {
      discardPrimedCameraStream();
      stopStream();
      if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setErrorMsg(null);
      setErrorKind(null);
      setFlashMode('off');
      setGridEnabled(false);
      setTimerSec(0);
      setZoomFactor(1);
      setHardwareZoomActive(false);
      setSelectedFilter('Normal');
      setFiltersOpen(false);
      setMicMutedNotice(false);
      return;
    }
    const initialMode: 'photo' | 'video' =
      mode === 'video'
        ? 'video'
        : mode === 'photo'
        ? 'photo'
        : initialCaptureType === 'video'
        ? 'video'
        : 'photo';
    setCaptureType(initialMode);
    if (!captured) {
      void startCamera(facingMode, false);
    }
    return () => {
      stopStream();
    };
  }, [isOpen, mode, initialCaptureType]);

  useEffect(() => {
    if (!isOpen || !errorMsg || (errorKind !== 'denied' && errorKind !== 'iframe-blocked' && errorKind !== 'revoked')) return;
    return subscribeMediaPermissionChange('camera', () => {
      void startCamera(facingMode, true);
    });
  }, [isOpen, errorMsg, errorKind, facingMode]);

  useBackHandler(isOpen, () => {
    if (countdownLeft !== null) {
      clearCountdown();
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
    stopStream();
    onClose();
  });

  const handleSwitchCamera = () => {
    if (isRecording || countdownLeft !== null) return;
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCamera(next, false);
  };

  const handleViewportTap = () => {
    if (captured || errorMsg || isRecording) return;
    const now = Date.now();
    if (now - lastViewportTapRef.current < 300) {
      lastViewportTapRef.current = 0;
      handleSwitchCamera();
    } else {
      lastViewportTapRef.current = now;
    }
  };

  const handleChangeCaptureType = (nextType: 'photo' | 'video') => {
    if (isRecording || countdownLeft !== null || mode !== 'both' || nextType === captureType) return;
    setCaptureType(nextType);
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

  const executePhotoSnap = async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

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
    const rawH = video.videoHeight || 1440;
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
        const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        stopStream();
        setCaptured({ file, mediaType: 'image', previewUrl });
      },
      'image/jpeg',
      0.92
    );
  };

  const stopRecordingClean = () => {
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
      nativeCamFallbackRef.current?.click();
      return;
    }

    const reqSeq = cameraReqSeqRef.current;
    try {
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
        const finalMime = recorder.mimeType || mime || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          const file = new File([blob], `recorded_${Date.now()}.${ext}`, { type: finalMime });
          const previewUrl = URL.createObjectURL(file);
          stopStream();
          setCaptured({ file, mediaType: 'video', previewUrl });
        }
      };

      recorderRef.current = recorder;
      recorder.start(300);
      setRecordingSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => {
          const next = s + 1;
          if (next >= 60) {
            stopRecordingClean();
          }
          return next;
        });
      }, 1000);
    } catch {
      nativeCamFallbackRef.current?.click();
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

  const handleToggleRecording = async () => {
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

  const handleUseCaptured = () => {
    if (!captured) return;
    onCapture(captured);
    setCaptured(null);
    onClose();
  };

  const handleFallbackFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    e.target.value = '';
    if (onFallbackGallery) {
      onFallbackGallery(files);
      onClose();
      return;
    }
    const f = files[0];
    const mediaType: 'image' | 'video' = f.type.startsWith('video/') ? 'video' : 'image';
    onCapture({
      file: f,
      mediaType,
      previewUrl: URL.createObjectURL(f),
    });
    onClose();
  };

  if (!isOpen) return null;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const recordProgress = Math.min(1, recordingSec / 60);
  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - recordProgress);

  const liveFilterClass = FILTER_CLASSES[selectedFilter] || '';
  const digitalScale = !hardwareZoomActive && zoomFactor > 1 ? zoomFactor : 1;

  return (
    <div className="fixed inset-0 z-[130] bg-black flex items-center justify-center select-none">
      <div className="w-full h-[100dvh] md:max-w-[460px] md:h-[92dvh] md:rounded-3xl md:border md:border-neutral-800 bg-black flex flex-col relative overflow-hidden text-white">
        <input
          ref={galleryFallbackRef}
          type="file"
          accept={mode === 'video' ? 'video/*' : mode === 'photo' ? 'image/*' : 'image/*,video/*'}
          multiple={Boolean(onFallbackGallery)}
          className="hidden"
          onChange={handleFallbackFiles}
        />
        <input
          ref={nativeCamFallbackRef}
          type="file"
          accept={mode === 'video' ? 'video/*' : mode === 'photo' ? 'image/*' : 'image/*,video/*'}
          capture="environment"
          className="hidden"
          onChange={handleFallbackFiles}
        />

        {/* Top Recording Progress Bar */}
        {isRecording && (
          <div className="absolute top-0 inset-x-0 h-1 bg-white/25 z-30">
            <div
              className="h-full bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] transition-all duration-300"
              style={{ width: `${Math.min(100, recordProgress * 100)}%` }}
            />
          </div>
        )}

        {/* Fullscreen Camera Viewport */}
        <div
          onClick={handleViewportTap}
          className="relative flex-1 bg-neutral-950 flex items-center justify-center overflow-hidden"
        >
          {captured && captured.previewUrl ? (
            captured.mediaType === 'video' ? (
              <video
                src={captured.previewUrl}
                controls
                autoPlay
                loop
                playsInline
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
                  errorMsg ? 'hidden' : ''
                }`}
              />

              {errorMsg ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="px-6 text-center space-y-4 z-10 pb-24 max-w-xs mx-auto"
                >
                  <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center">
                    <Camera size={28} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-white">
                      {errorKind === 'unavailable'
                        ? 'ক্যামেরা পাওয়া যায়নি'
                        : errorKind === 'busy'
                        ? 'ক্যামেরা ব্যস্ত আছে'
                        : errorKind === 'unsupported' || errorKind === 'insecure-context'
                        ? 'ক্যামেরা সমর্থিত নয়'
                        : 'ক্যামেরার অনুমতি প্রয়োজন'}
                    </h3>
                    <p className="text-xs text-neutral-300 leading-relaxed">{errorMsg}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {errorKind !== 'unavailable' && errorKind !== 'unsupported' && errorKind !== 'insecure-context' && (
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
                        onClick={() => nativeCamFallbackRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 border border-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Video size={14} />
                        <span>ডিভাইস ক্যামেরা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryFallbackRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-900 border border-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon size={14} />
                        <span>গ্যালারি</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {gridEnabled && (
                    <div className="absolute inset-0 pointer-events-none z-10">
                      <div className="absolute top-1/3 inset-x-0 h-px bg-white/30" />
                      <div className="absolute top-2/3 inset-x-0 h-px bg-white/30" />
                      <div className="absolute left-1/3 inset-y-0 w-px bg-white/30" />
                      <div className="absolute left-2/3 inset-y-0 w-px bg-white/30" />
                    </div>
                  )}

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
                      <span className="text-xs text-white/90 font-semibold">ক্যামেরা চালু হচ্ছে...</span>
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

          {/* Top Floating Instagram Camera Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 inset-x-0 px-3.5 pt-3.5 pb-6 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/25 to-transparent z-20"
          >
            <button
              type="button"
              onClick={() => {
                discardPrimedCameraStream();
                stopStream();
                onClose();
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/40 backdrop-blur-md text-white hover:bg-black/65 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              aria-label="Close Camera"
            >
              <X size={22} />
            </button>

            {isRecording ? (
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold tabular-nums shadow-md">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>{formatTimer(recordingSec)} / 01:00</span>
                </div>
                {micMutedNotice && (
                  <span className="px-2 py-0.5 rounded-full bg-black/75 text-[10px] text-neutral-300 border border-white/15">
                    অডিও ছাড়া রেকর্ড হচ্ছে
                  </span>
                )}
              </div>
            ) : !captured && !errorMsg ? (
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
            ) : (
              <span className="text-xs font-bold text-white/90 tracking-wide uppercase">
                {captured ? 'Preview' : captureType === 'video' ? 'Video' : 'Photo'}
              </span>
            )}

            {!captured && !errorMsg ? (
              <button
                type="button"
                onClick={handleSwitchCamera}
                disabled={isRecording}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/40 backdrop-blur-md text-white hover:bg-black/65 disabled:opacity-40 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                title="ক্যামেরা পরিবর্তন (Front / Rear)"
              >
                <RefreshCw size={18} />
              </button>
            ) : (
              <div className="w-11" />
            )}
          </div>

          {/* Left Vertical Instagram Tool Rail */}
          {!captured && !errorMsg && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3 top-[46%] -translate-y-1/2 z-20 flex flex-col items-center gap-3.5"
            >
              {captureType === 'photo' && (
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
              )}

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
            </div>
          )}

          {/* Bottom Scrim & Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-0 inset-x-0 z-20 px-4 pt-8 pb-5 bg-gradient-to-t from-black via-black/85 to-transparent space-y-3"
          >
            {!captured && filtersOpen && captureType === 'photo' && !errorMsg && (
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
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="flex-1 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={16} />
                  <span>পুনরায় নিন</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseCaptured}
                  className="flex-1 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check size={16} />
                  <span>ব্যবহার করুন</span>
                </button>
              </div>
            ) : (
              <>
                {/* Zoom 1x / 1.5x / 2x Selector */}
                {!errorMsg && (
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
                  </div>
                )}

                {/* Main Shutter Row: Gallery | Signature Shutter | Flip */}
                <div className="flex items-center justify-between px-3">
                  <button
                    type="button"
                    onClick={() => galleryFallbackRef.current?.click()}
                    disabled={isRecording}
                    className="flex flex-col items-center gap-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                    title="গ্যালারি"
                  >
                    <div className="w-11 h-11 rounded-xl border-2 border-white/85 bg-neutral-900/90 flex items-center justify-center shadow-lg">
                      <ImageIcon size={20} className="text-white" />
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-200">গ্যালারি</span>
                  </button>

                  {!errorMsg ? (
                    <div className="relative w-[78px] h-[78px] flex items-center justify-center">
                      {isRecording && (
                        <svg
                          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                          viewBox="0 0 78 78"
                        >
                          <defs>
                            <linearGradient id="igModalShutterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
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
                            stroke="url(#igModalShutterGrad)"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringDashOffset}
                            style={{ transition: 'stroke-dashoffset 0.3s linear' }}
                          />
                        </svg>
                      )}

                      {captureType === 'photo' ? (
                        <button
                          type="button"
                          onPointerDown={() => {
                            if (mode !== 'both' || isStarting || isRecording || countdownLeft !== null) return;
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
                          disabled={isStarting}
                          className={`w-[72px] h-[72px] rounded-full border-[4px] p-1.5 flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer ${
                            isRecording ? 'border-transparent scale-105' : 'border-white'
                          }`}
                          aria-label="Capture Photo"
                          title={mode === 'both' ? 'ছবি তুলতে ট্যাপ, ভিডিও করতে চেপে ধরুন' : 'ছবি তুলুন'}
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
                          onClick={handleToggleRecording}
                          disabled={isStarting}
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
                      onClick={() => nativeCamFallbackRef.current?.click()}
                      className="w-[72px] h-[72px] rounded-full border-[4px] border-white bg-white/15 flex items-center justify-center active:scale-95 cursor-pointer"
                      aria-label="Open Device Camera"
                    >
                      <Camera size={26} className="text-white" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={errorMsg ? () => void startCamera(facingMode, true) : handleSwitchCamera}
                    disabled={isRecording}
                    className="flex flex-col items-center gap-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                    title="ক্যামেরা ফ্লিপ"
                  >
                    <div className="w-11 h-11 rounded-full bg-neutral-900/90 border border-white/25 flex items-center justify-center">
                      <RefreshCw size={18} className="text-white" />
                    </div>
                    <span className="text-[10px] font-semibold text-neutral-200">
                      {errorMsg ? 'রিলোড' : 'ফ্লিপ'}
                    </span>
                  </button>
                </div>

                {/* Instagram Bottom Mode Strip when both Photo & Video are supported */}
                {mode === 'both' && !errorMsg && (
                  <div className="flex items-center justify-center gap-6 pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => handleChangeCaptureType('photo')}
                      disabled={isRecording}
                      className={`py-1.5 px-2 text-xs tracking-wider transition-all cursor-pointer ${
                        captureType === 'photo'
                          ? 'text-white font-extrabold border-b-2 border-white'
                          : 'text-neutral-400 font-semibold hover:text-neutral-200'
                      }`}
                    >
                      PHOTO
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeCaptureType('video')}
                      disabled={isRecording}
                      className={`py-1.5 px-2 text-xs tracking-wider transition-all cursor-pointer ${
                        captureType === 'video'
                          ? 'text-white font-extrabold border-b-2 border-white'
                          : 'text-neutral-400 font-semibold hover:text-neutral-200'
                      }`}
                    >
                      VIDEO
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
