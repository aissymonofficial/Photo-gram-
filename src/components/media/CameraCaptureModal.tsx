import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  RefreshCw,
  X,
  Check,
  RotateCcw,
  Image as ImageIcon,
  Square,
  Circle,
  AlertTriangle,
} from 'lucide-react';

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
  const [isStarting, setIsStarting] = useState(true);
  const [captured, setCaptured] = useState<CapturedMediaResult | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const galleryFallbackRef = useRef<HTMLInputElement>(null);
  const nativeCamFallbackRef = useRef<HTMLInputElement>(null);

  const stopStream = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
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

  const startCamera = async (targetFacing: 'user' | 'environment', targetType: 'photo' | 'video') => {
    stopStream();
    setIsStarting(true);
    setErrorMsg(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setIsStarting(false);
      setErrorMsg('সরাসরি ব্রাউজার ক্যামেরা চালু হয়নি। ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।');
      return;
    }

    const attempts: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1280 },
          height: { ideal: 1920 },
        },
        audio: targetType === 'video',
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
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setIsStarting(false);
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
      setErrorMsg('ক্যামেরার অনুমতি বন্ধ রয়েছে। অনুমতি দিয়ে আবার চেষ্টা করুন অথবা ডিভাইস ক্যামেরা / গ্যালারি ব্যবহার করুন।');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      setErrorMsg('এই ডিভাইসে কোনো ক্যামেরা পাওয়া যায়নি। গ্যালারি থেকে ফাইল নির্বাচন করুন।');
    } else {
      setErrorMsg('ক্যামেরা চালু করা যায়নি। নিচে থেকে ডিভাইস ক্যামেরা বা গ্যালারি ব্যবহার করুন।');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setErrorMsg(null);
      return;
    }
    const initialMode: 'photo' | 'video' =
      mode === 'video' ? 'video' : mode === 'photo' ? 'photo' : initialCaptureType === 'video' ? 'video' : 'photo';
    setCaptureType(initialMode);
    if (!captured) {
      startCamera(facingMode, initialMode);
    }
    return () => {
      stopStream();
    };
  }, [isOpen, mode, initialCaptureType]);

  const handleSwitchCamera = () => {
    if (isRecording) return;
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    startCamera(next, captureType);
  };

  const handleChangeCaptureType = (nextType: 'photo' | 'video') => {
    if (isRecording || mode !== 'both' || nextType === captureType) return;
    setCaptureType(nextType);
    startCamera(facingMode, nextType);
  };

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    const w = video.videoWidth || 1080;
    const h = video.videoHeight || 1440;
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
        const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        stopStream();
        setCaptured({ file, mediaType: 'image', previewUrl });
      },
      'image/jpeg',
      0.93
    );
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      nativeCamFallbackRef.current?.click();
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
      timerRef.current = setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      nativeCamFallbackRef.current?.click();
    }
  };

  const handleRetake = () => {
    if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
    setCaptured(null);
    startCamera(facingMode, captureType);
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

  return (
    <div className="fixed inset-0 z-[130] bg-black flex flex-col justify-between max-w-[430px] mx-auto overflow-hidden">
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

      {/* Top Overlay Header */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/80 to-transparent">
        <button
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="p-2 rounded-full bg-black/50 text-white hover:bg-black/70"
          aria-label="Close Camera"
        >
          <X size={20} />
        </button>

        {isRecording ? (
          <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold animate-pulse">
            <span className="w-2 h-2 rounded-full bg-white" />
            <span>REC {formatTimer(recordingSec)}</span>
          </div>
        ) : (
          <span className="text-xs font-bold text-white/90 tracking-wide">
            {captured ? 'প্রিভিউ' : captureType === 'video' ? 'ভিডিও রেকর্ড' : 'ছবি তুলুন'}
          </span>
        )}

        {!captured && !errorMsg ? (
          <button
            onClick={handleSwitchCamera}
            disabled={isRecording}
            className="p-2 rounded-full bg-black/50 text-white hover:bg-black/70 disabled:opacity-40"
            title="ক্যামেরা পরিবর্তন (Front / Rear)"
          >
            <RefreshCw size={18} />
          </button>
        ) : (
          <div className="w-9" />
        )}
      </div>

      {/* Main Viewport */}
      <div className="relative flex-1 bg-neutral-950 flex items-center justify-center overflow-hidden">
        {captured ? (
          captured.mediaType === 'video' ? (
            <video
              src={captured.previewUrl}
              controls
              autoPlay
              loop
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <img
              src={captured.previewUrl}
              alt="Captured preview"
              className="w-full h-full object-contain bg-black"
            />
          )
        ) : errorMsg ? (
          <div className="px-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-white/10 text-white flex items-center justify-center">
              <AlertTriangle size={28} />
            </div>
            <p className="text-xs text-neutral-200 leading-relaxed">{errorMsg}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => startCamera(facingMode, captureType)}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 border border-white/20 text-white text-xs font-bold inline-flex items-center space-x-1.5"
              >
                <RotateCcw size={14} />
                <span>পুনরায় চেষ্টা</span>
              </button>
              <button
                type="button"
                onClick={() => nativeCamFallbackRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-white text-black text-xs font-extrabold inline-flex items-center space-x-1.5"
              >
                <Camera size={14} />
                <span>ডিভাইস ক্যামেরা</span>
              </button>
              <button
                type="button"
                onClick={() => galleryFallbackRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-neutral-900 border border-white/25 text-white text-xs font-bold inline-flex items-center space-x-1.5"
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
              <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                <span className="text-xs text-white/80 font-semibold">ক্যামেরা চালু হচ্ছে...</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="relative z-20 px-5 py-5 bg-gradient-to-t from-black/90 via-black/75 to-transparent space-y-4">
        {captured ? (
          <div className="flex items-center justify-between space-x-3">
            <button
              onClick={handleRetake}
              className="flex-1 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center justify-center space-x-1.5"
            >
              <RotateCcw size={16} />
              <span>পুনরায় নিন</span>
            </button>
            <button
              onClick={handleUseCaptured}
              className="flex-1 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold flex items-center justify-center space-x-1.5"
            >
              <Check size={16} />
              <span>ব্যবহার করুন</span>
            </button>
          </div>
        ) : (
          <>
            {mode === 'both' && !errorMsg && (
              <div className="flex items-center justify-center space-x-4 text-xs font-bold">
                <button
                  onClick={() => handleChangeCaptureType('photo')}
                  disabled={isRecording}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    captureType === 'photo'
                      ? 'bg-white text-black'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  ছবি (Photo)
                </button>
                <button
                  onClick={() => handleChangeCaptureType('video')}
                  disabled={isRecording}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    captureType === 'video'
                      ? 'bg-rose-500 text-white'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  ভিডিও (Video)
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <button
                onClick={() => galleryFallbackRef.current?.click()}
                disabled={isRecording}
                className="p-3 rounded-xl bg-neutral-800/80 text-white hover:bg-neutral-700 disabled:opacity-40"
                title="গ্যালারি"
              >
                <ImageIcon size={20} />
              </button>

              {!errorMsg ? (
                captureType === 'photo' ? (
                  <button
                    onClick={handleTakePhoto}
                    disabled={isStarting}
                    className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/30 active:scale-95 transition-all flex items-center justify-center disabled:opacity-40"
                    aria-label="Capture Photo"
                  >
                    <Camera size={24} className="text-white" />
                  </button>
                ) : (
                  <button
                    onClick={handleToggleRecording}
                    disabled={isStarting}
                    className={`w-16 h-16 rounded-full border-4 transition-all active:scale-95 flex items-center justify-center disabled:opacity-40 ${
                      isRecording
                        ? 'border-rose-400 bg-rose-600/30'
                        : 'border-white bg-rose-600/20 hover:bg-rose-600/40'
                    }`}
                    aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
                  >
                    {isRecording ? (
                      <Square size={22} className="text-rose-500 fill-rose-500" />
                    ) : (
                      <Circle size={28} className="text-rose-500 fill-rose-500" />
                    )}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => nativeCamFallbackRef.current?.click()}
                  className="w-16 h-16 rounded-full border-4 border-white bg-white/15 flex items-center justify-center active:scale-95"
                  aria-label="Open Device Camera"
                >
                  <Camera size={24} className="text-white" />
                </button>
              )}

              <button
                onClick={errorMsg ? () => startCamera(facingMode, captureType) : handleSwitchCamera}
                disabled={isRecording}
                className="p-3 rounded-xl bg-neutral-800/80 text-white hover:bg-neutral-700 disabled:opacity-40"
                title="ক্যামেরা ফ্লিপ"
              >
                <Video size={20} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
