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
  Mic,
  Square,
  Trash2,
} from 'lucide-react';
import { startAudioRecording, stopAudioRecording, cancelAudioRecording } from '../../utils/audioUtils';

export type CreateCameraMode = 'post' | 'story' | 'reel';

interface InstagramCreateCameraProps {
  isOpen: boolean;
  initialMode?: CreateCameraMode;
  onClose: () => void;
  onComplete: (
    mode: CreateCameraMode,
    files: File[],
    options?: { audioFile?: File; audioTitle?: string }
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
  const [isStarting, setIsStarting] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [captured, setCaptured] = useState<{
    file: File;
    mediaType: 'image' | 'video';
    previewUrl: string;
  } | null>(null);

  const [reelAudioFile, setReelAudioFile] = useState<File | null>(null);
  const [reelAudioTitle, setReelAudioTitle] = useState<string>('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [audioSheetOpen, setAudioSheetOpen] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCamInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const stopCameraStream = () => {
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
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
  };

  const attachStreamToVideo = async (stream: MediaStream) => {
    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => {});
    }
    setIsStarting(false);
    setCameraError(null);
  };

  const startCamera = async (
    targetFacing: 'user' | 'environment',
    needAudio: boolean
  ) => {
    stopCameraStream();
    setIsStarting(true);
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setIsStarting(false);
      setCameraError('সরাসরি ব্রাউজার ক্যামেরা চালু হয়নি। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।');
      return;
    }

    const attempts: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: needAudio,
      },
      {
        video: { facingMode: { ideal: targetFacing } },
        audio: false,
      },
      {
        video: true,
        audio: false,
      },
    ];

    let lastErr: any = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        await attachStreamToVideo(stream);
        return;
      } catch (err: any) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          break;
        }
      }
    }

    setIsStarting(false);
    const name = lastErr?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      setCameraError('ক্যামেরার অনুমতি বন্ধ রয়েছে। অনুমতি দিয়ে আবার চেষ্টা করুন অথবা নিচের ডিভাইস ক্যামেরা / গ্যালারি ব্যবহার করুন।');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      setCameraError('কোনো লাইভ ক্যামেরা পাওয়া যায়নি। পাশের গ্যালারি বা ডিভাইস ক্যামেরা থেকে ছবি/ভিডিও দিন।');
    } else {
      setCameraError('ক্যামেরা চালু করা যায়নি। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      if (isRecordingVoice) {
        cancelAudioRecording();
        setIsRecordingVoice(false);
      }
      if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setReelAudioFile(null);
      setReelAudioTitle('');
      setAudioSheetOpen(false);
      setCameraError(null);
      return;
    }

    setActiveMode(initialMode);
    const defaultCap = initialMode === 'reel' ? 'video' : 'photo';
    setSubCaptureType(defaultCap);
    startCamera(facingMode, defaultCap === 'video');

    return () => {
      stopCameraStream();
    };
  }, [isOpen, initialMode]);

  const effectiveCaptureType: 'photo' | 'video' =
    activeMode === 'reel' ? 'video' : subCaptureType;

  const handleModeSwitch = (nextMode: CreateCameraMode) => {
    if (isRecording || nextMode === activeMode) return;
    setActiveMode(nextMode);
    const nextCap: 'photo' | 'video' = nextMode === 'reel' ? 'video' : subCaptureType;
    if (nextMode === 'reel') {
      setSubCaptureType('video');
    }
    if (!captured) {
      startCamera(facingMode, nextCap === 'video');
    }
  };

  const handleToggleSubCaptureType = (nextType: 'photo' | 'video') => {
    if (isRecording || activeMode === 'reel' || nextType === subCaptureType) return;
    setSubCaptureType(nextType);
    startCamera(facingMode, nextType === 'video');
  };

  const handleFlipCamera = () => {
    if (isRecording) return;
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next, effectiveCaptureType === 'video');
  };

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 140);

    const rawW = video.videoWidth || 1080;
    const rawH = video.videoHeight || 1920;
    const scale = Math.min(1, 1920 / Math.max(rawW, rawH));
    const w = Math.max(2, Math.round(rawW * scale));
    const h = Math.max(2, Math.round(rawH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `sc_photo_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        stopCameraStream();
        setCaptured({ file, mediaType: 'image', previewUrl });
      },
      'image/jpeg',
      0.88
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
    setIsRecording(false);
  };

  const handleToggleVideoRecording = () => {
    if (isRecording) {
      stopRecordingClean();
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      nativeCamInputRef.current?.click();
      return;
    }

    try {
      const mime = getSupportedRecorderMime();
      chunksRef.current = [];
      const recorder = mime
        ? new MediaRecorder(streamRef.current, { mimeType: mime })
        : new MediaRecorder(streamRef.current);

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
          const file = new File([blob], `sc_reel_${Date.now()}.${ext}`, { type: finalMime });
          const previewUrl = URL.createObjectURL(file);
          stopCameraStream();
          setCaptured({ file, mediaType: 'video', previewUrl });
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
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
      nativeCamInputRef.current?.click();
    }
  };

  const handleRetake = () => {
    if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
    setCaptured(null);
    startCamera(facingMode, effectiveCaptureType === 'video');
  };

  const handleConfirmCaptured = () => {
    if (!captured) return;
    const targetMode: CreateCameraMode =
      captured.mediaType === 'image' && activeMode === 'reel' ? 'post' : activeMode;
    const files = [captured.file];
    const audioOpt =
      targetMode === 'reel' && reelAudioFile
        ? { audioFile: reelAudioFile, audioTitle: reelAudioTitle || 'Original Audio' }
        : undefined;
    URL.revokeObjectURL(captured.previewUrl);
    setCaptured(null);
    onClose();
    onComplete(targetMode, files, audioOpt);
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
    const audioOpt =
      resolvedMode === 'reel' && reelAudioFile
        ? { audioFile: reelAudioFile, audioTitle: reelAudioTitle || 'Original Audio' }
        : undefined;
    onClose();
    onComplete(resolvedMode, files, audioOpt);
  };

  const handleAudioFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReelAudioFile(file);
    setReelAudioTitle(file.name.replace(/\.[^/.]+$/, '') || 'Custom Sound');
    setAudioSheetOpen(false);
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
        const ext = mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : 'webm';
        const f = new File([blob], `camera_sound_${Date.now()}.${ext}`, { type: mime });
        setReelAudioFile(f);
        setReelAudioTitle('Recorded Sound');
        setAudioSheetOpen(false);
      }
      setVoiceSec(0);
    } else {
      setVoiceSec(0);
      setIsRecordingVoice(true);
      await startAudioRecording();
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSec((s) => s + 1);
      }, 1000);
    }
  };

  if (!isOpen) return null;

  const limitSec = activeMode === 'reel' ? maxReelSec : 60;
  const recordProgress = Math.min(100, (recordingSec / limitSec) * 100);
  const formatTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[120] bg-black text-white flex flex-col max-w-[430px] mx-auto overflow-hidden select-none">
      {/* Hidden Gallery, Native Device Camera, & Audio Pickers */}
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
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
        className="hidden"
        onChange={handleAudioFilePicked}
      />

      {isRecording && (
        <div className="absolute top-0 inset-x-0 h-1 bg-white/25 z-30">
          <div
            className="h-full bg-rose-500 transition-all duration-300"
            style={{ width: `${recordProgress}%` }}
          />
        </div>
      )}

      {/* Fullscreen Camera / Preview Viewport */}
      <div className="relative flex-1 bg-neutral-950 overflow-hidden flex items-center justify-center">
        {captured ? (
          captured.mediaType === 'video' ? (
            <video
              src={captured.previewUrl}
              autoPlay
              loop
              playsInline
              controls
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <img
              src={captured.previewUrl}
              alt="Captured preview"
              className="w-full h-full object-contain bg-black"
            />
          )
        ) : cameraError ? (
          <div className="px-6 text-center space-y-4 z-10 pb-24">
            <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white">
              <Camera size={28} />
            </div>
            <p className="text-xs text-neutral-200 leading-relaxed max-w-xs mx-auto">
              {cameraError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startCamera(facingMode, effectiveCaptureType === 'video')}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 border border-white/20 text-white text-xs font-bold inline-flex items-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>পুনরায় চেষ্টা</span>
              </button>
              <button
                type="button"
                onClick={() => nativeCamInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-white text-black text-xs font-extrabold inline-flex items-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <Camera size={14} />
                <span>ডিভাইস ক্যামেরা</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-neutral-900 border border-white/25 text-white text-xs font-bold inline-flex items-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <ImageIcon size={14} />
                <span>গ্যালারি</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />
            {isStarting && (
              <div className="absolute inset-0 bg-black/65 flex items-center justify-center">
                <span className="text-xs font-semibold text-white/85">ক্যামেরা চালু হচ্ছে...</span>
              </div>
            )}
            {shutterFlash && (
              <div className="absolute inset-0 bg-white/85 pointer-events-none z-30 transition-opacity duration-150" />
            )}
          </>
        )}

        {/* Top Overlay Controls */}
        <div className="absolute top-0 inset-x-0 p-3.5 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent z-20">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/65 active:scale-90 transition-transform cursor-pointer"
            aria-label="Close camera"
          >
            <X size={22} />
          </button>

          {isRecording ? (
            <div className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold tabular-nums flex items-center space-x-1.5 shadow-md">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              <span>
                {formatTime(recordingSec)} / {formatTime(limitSec)}
              </span>
            </div>
          ) : activeMode === 'reel' && reelAudioFile ? (
            <button
              type="button"
              onClick={() => setAudioSheetOpen(true)}
              className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/25 text-white text-xs font-semibold flex items-center space-x-1.5 max-w-[190px] cursor-pointer"
            >
              <Music size={13} className="shrink-0" />
              <span className="truncate">{reelAudioTitle || 'Sound Added'}</span>
            </button>
          ) : (
            <span className="text-xs font-bold tracking-wide text-white/90 uppercase">
              {captured
                ? 'প্রিভিউ'
                : activeMode === 'reel'
                ? 'Reels'
                : activeMode === 'story'
                ? 'Story'
                : 'New Post'}
            </span>
          )}

          {!captured ? (
            <button
              type="button"
              disabled={isRecording || Boolean(cameraError)}
              onClick={handleFlipCamera}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/65 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
              aria-label="Switch camera"
              title="ক্যামেরা পরিবর্তন (Front / Rear)"
            >
              <RefreshCw size={19} />
            </button>
          ) : (
            <div className="w-11" />
          )}
        </div>

        {/* Left Vertical Instagram Reels Sidebar Tools */}
        {!captured && activeMode === 'reel' && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center space-y-3.5">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => setAudioSheetOpen(true)}
              className="flex flex-col items-center space-y-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
              title="সাউন্ড যোগ করুন"
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border ${
                  reelAudioFile
                    ? 'bg-white text-black border-white'
                    : 'bg-black/50 text-white border-white/25'
                }`}
              >
                <Music size={18} />
              </div>
              <span className="text-[10px] font-semibold">Audio</span>
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={() =>
                setMaxReelSec((prev) => (prev === 15 ? 30 : prev === 30 ? 60 : 15))
              }
              className="flex flex-col items-center space-y-1 text-white drop-shadow cursor-pointer disabled:opacity-40"
              title="রিলস সময়সীমা"
            >
              <div className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/25 flex items-center justify-center text-xs font-extrabold tabular-nums">
                {maxReelSec}s
              </div>
              <span className="text-[10px] font-semibold">Length</span>
            </button>
          </div>
        )}

        {/* Bottom Instagram Scrim & Controls */}
        <div className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent pt-8 pb-4 px-4 space-y-3.5">
          {captured ? (
            <div className="flex items-center space-x-3 pb-2">
              <button
                type="button"
                onClick={handleRetake}
                className="flex-1 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw size={15} />
                <span>পুনরায় নিন</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmCaptured}
                className="flex-1 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold flex items-center justify-center space-x-1.5 cursor-pointer"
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
              {/* Photo / Video quick toggle when in Post or Story mode */}
              {activeMode !== 'reel' && !cameraError && (
                <div className="flex items-center justify-center space-x-2">
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => handleToggleSubCaptureType('photo')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors flex items-center space-x-1 cursor-pointer ${
                      subCaptureType === 'photo'
                        ? 'bg-white text-black'
                        : 'bg-black/45 text-neutral-300 border border-white/15'
                    }`}
                  >
                    <Camera size={12} />
                    <span>ছবি</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => handleToggleSubCaptureType('video')}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors flex items-center space-x-1 cursor-pointer ${
                      subCaptureType === 'video'
                        ? 'bg-rose-500 text-white'
                        : 'bg-black/45 text-neutral-300 border border-white/15'
                    }`}
                  >
                    <Video size={12} />
                    <span>ভিডিও</span>
                  </button>
                </div>
              )}

              {/* Instagram Shutter Row: Side Gallery + Center Shutter + Flip/Native Camera */}
              <div className="flex items-center justify-between px-2">
                {/* Left: Side Gallery Upload Option (exact Instagram bottom-left rounded square) */}
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center space-y-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
                  aria-label="Upload from Gallery"
                  title="গ্যালারি থেকে আপলোড করুন"
                >
                  <div className="w-11 h-11 rounded-xl border-2 border-white/85 bg-neutral-900/90 flex items-center justify-center shadow-lg">
                    <ImageIcon size={20} className="text-white" />
                  </div>
                  <span className="text-[10px] font-semibold text-neutral-200">গ্যালারি</span>
                </button>

                {/* Center: Instagram Shutter Button or Native Camera Trigger */}
                {!cameraError ? (
                  effectiveCaptureType === 'photo' ? (
                    <button
                      type="button"
                      disabled={isStarting}
                      onPointerDown={() => {
                        if (isStarting || isRecording) return;
                        holdTriggeredRef.current = false;
                        if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
                        holdTimerRef.current = window.setTimeout(() => {
                          holdTriggeredRef.current = true;
                          handleToggleVideoRecording();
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
                      className={`w-[74px] h-[74px] rounded-full border-[4px] p-1 flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer ${
                        isRecording ? 'border-rose-500 scale-105' : 'border-white'
                      }`}
                      aria-label="Tap for photo, hold for video"
                      title="ছবি তুলতে ট্যাপ করুন, ভিডিও করতে চেপে ধরুন"
                    >
                      <span
                        className={`w-full h-full rounded-full transition-colors ${
                          isRecording ? 'bg-rose-500' : 'bg-white'
                        }`}
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isStarting}
                      onClick={handleToggleVideoRecording}
                      className={`w-[74px] h-[74px] rounded-full border-[4px] p-1 flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer ${
                        isRecording ? 'border-rose-500 scale-105' : 'border-white'
                      }`}
                      aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
                    >
                      {isRecording ? (
                        <span className="w-7 h-7 rounded-md bg-rose-500" />
                      ) : (
                        <span className="w-full h-full rounded-full bg-gradient-to-tr from-rose-500 via-pink-500 to-amber-400" />
                      )}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => nativeCamInputRef.current?.click()}
                    className="w-[74px] h-[74px] rounded-full border-[4px] border-white bg-white/15 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    aria-label="Open device camera"
                  >
                    <Camera size={26} className="text-white" />
                  </button>
                )}

                {/* Right: Camera Flip or Retry */}
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={
                    cameraError
                      ? () => startCamera(facingMode, effectiveCaptureType === 'video')
                      : handleFlipCamera
                  }
                  className="flex flex-col items-center space-y-1 disabled:opacity-40 active:scale-90 transition-transform cursor-pointer"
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

              {/* Instagram Bottom Mode Switcher: POST · STORY · REEL · LIVE */}
              <div className="flex items-center justify-center space-x-5 pt-1 border-t border-white/10">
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
                  className="py-1.5 px-2 text-xs tracking-wider font-semibold text-neutral-400 hover:text-white flex items-center space-x-1 cursor-pointer"
                >
                  <Radio size={12} className="text-rose-500" />
                  <span>LIVE</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inline Audio Track Picker Sheet for Reels Camera */}
      {audioSheetOpen && (
        <div className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-end justify-center max-w-[430px] mx-auto">
          <div className="w-full bg-neutral-950 border-t border-neutral-800 rounded-t-3xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Sparkles size={15} className="text-white" />
                <h3 className="text-sm font-bold">Reels সাউন্ড / অডিও</h3>
              </div>
              <button
                type="button"
                onClick={() => setAudioSheetOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-400"
              >
                <X size={18} />
              </button>
            </div>

            {reelAudioFile && (
              <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between text-xs">
                <span className="truncate font-semibold">{reelAudioTitle}</span>
                <button
                  type="button"
                  onClick={() => {
                    setReelAudioFile(null);
                    setReelAudioTitle('');
                  }}
                  className="text-rose-400 flex items-center space-x-1 font-bold"
                >
                  <Trash2 size={13} />
                  <span>মুছুন</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="py-3 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Music size={14} />
                <span>অডিও ফাইল বাছুন</span>
              </button>
              <button
                type="button"
                onClick={handleToggleVoiceAudio}
                className={`py-3 px-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer ${
                  isRecordingVoice
                    ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
                    : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-white'
                }`}
              >
                {isRecordingVoice ? <Square size={13} className="fill-white" /> : <Mic size={14} />}
                <span>
                  {isRecordingVoice ? `থামান (0:${String(voiceSec).padStart(2, '0')})` : 'ভয়েস রেকর্ড'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
