/**
 * Audio Recording and Playback Utility for Voice Notes & Voice Comments
 * Supports real microphone recording via MediaRecorder (no fake synthetic tones)
 * and gesture-safe HTML5 Audio + Web Audio API decode fallback playback.
 */

import { requestMicrophoneStream, stopMediaStream } from './mediaPermissions';

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  dataUrl: string;
  durationSeconds: number;
}

export interface StartRecordingOptions {
  onLevel?: (level0to100: number) => void;
  forceRetry?: boolean;
}

let activeMediaRecorder: MediaRecorder | null = null;
let activeMediaStream: MediaStream | null = null;
let activeAudioCtx: AudioContext | null = null;
let activeLevelTimer: number | null = null;
let recordedChunks: Blob[] = [];
let recordingStartTime: number = 0;
let lastMicError: string | null = null;
let lastMicDenied: boolean = false;
let lastMicIframeBlocked: boolean = false;
let peakInputLevel: number = 0;
let recordingSessionSeq: number = 0;

export const getLastMicError = (): string | null => lastMicError;
export const wasLastMicDenied = (): boolean => lastMicDenied;
export const wasLastMicIframeBlocked = (): boolean => lastMicIframeBlocked;
export const getLastRecordingPeakLevel = (): number => peakInputLevel;

function cleanupAudioGraph() {
  if (activeLevelTimer !== null) {
    window.clearInterval(activeLevelTimer);
    activeLevelTimer = null;
  }
  if (activeAudioCtx) {
    try {
      void activeAudioCtx.close();
    } catch {}
    activeAudioCtx = null;
  }
}

/**
 * Starts real microphone recording using the browser/OS permission dialog cleanly.
 * Attaches a gentle WebAudio compressor + gain stage + real-time AnalyserNode so voice notes
 * sound loud, warm, and crisp without muting or clipping.
 */
export const startAudioRecording = async (
  opts?: StartRecordingOptions
): Promise<boolean> => {
  lastMicError = null;
  lastMicDenied = false;
  lastMicIframeBlocked = false;
  peakInputLevel = 0;
  cancelAudioRecording();
  const mySeq = ++recordingSessionSeq;

  try {
    const permRes = await requestMicrophoneStream({ forceRetry: opts?.forceRetry });
    // If user cancelled or closed the UI while the browser permission dialog was open, immediately release mic
    if (mySeq !== recordingSessionSeq) {
      stopMediaStream(permRes.stream);
      return false;
    }
    if (!permRes.stream) {
      lastMicDenied = Boolean(permRes.denied);
      lastMicIframeBlocked = Boolean(permRes.iframeBlocked);
      lastMicError =
        permRes.error ||
        'মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন চালু করুন।';
      return false;
    }

    const rawStream = permRes.stream;
    activeMediaStream = rawStream;
    recordedChunks = [];
    recordingStartTime = Date.now();

    // Ensure mic track is actively enabled & unmuted
    rawStream.getAudioTracks().forEach((t) => {
      try {
        t.enabled = true;
      } catch {}
    });

    // Read-only WebAudio AnalyserNode solely for live waveform level meter;
    // MediaRecorder records rawStream directly (OS AEC/NS/AGC + backend loudnorm) so audio never drops/garbles.
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        const ctx = new AudioContextClass();
        activeAudioCtx = ctx;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(rawStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        activeLevelTimer = window.setInterval(() => {
          try {
            analyser.getByteTimeDomainData(dataArray);
            let sumSq = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / dataArray.length);
            const scaled = Math.min(100, Math.max(12, Math.round(rms * 420)));
            if (scaled > peakInputLevel) peakInputLevel = scaled;
            opts?.onLevel?.(scaled);
          } catch {}
        }, 120);
      }
    } catch {
      // Waveform meter optional; recording proceeds cleanly on rawStream
    }

    let options: MediaRecorderOptions = { audioBitsPerSecond: 128000 };
    if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 };
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/webm', audioBitsPerSecond: 128000 };
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options = { mimeType: 'audio/mp4', audioBitsPerSecond: 128000 };
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        options = { mimeType: 'audio/ogg;codecs=opus', audioBitsPerSecond: 128000 };
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        options = { mimeType: 'audio/ogg', audioBitsPerSecond: 128000 };
      }
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(rawStream, options);
    } catch {
      recorder = new MediaRecorder(rawStream);
    }
    activeMediaRecorder = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    // 250ms timeslice captures crisp continuous frames including short clips
    recorder.start(250);
    return true;
  } catch (err: any) {
    lastMicError = err?.message || 'মাইক্রোফোন চালু করা যায়নি।';
    cancelAudioRecording();
    return false;
  }
};

/**
 * Stops current audio recording, lets MediaRecorder flush its final buffer cleanly,
 * and returns the real recorded Blob & Data URL.
 */
export const stopAudioRecording = async (fallbackDuration = 1): Promise<RecordedAudioResult> => {
  if (activeMediaRecorder && activeMediaRecorder.state !== 'inactive') {
    return new Promise<RecordedAudioResult>((resolve) => {
      const recorder = activeMediaRecorder!;
      const stream = activeMediaStream;

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || recordedChunks[0]?.type || 'audio/webm';
        const blob = new Blob(recordedChunks, { type: mimeType });
        const durationSeconds = Math.max(
          1,
          Math.round((Date.now() - recordingStartTime) / 1000) || fallbackDuration
        );

        cleanupAudioGraph();
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }
        activeMediaStream = null;
        activeMediaRecorder = null;
        recordedChunks = [];

        if (blob.size <= 0) {
          resolve({
            blob: new Blob([], { type: mimeType }),
            mimeType,
            dataUrl: '',
            durationSeconds,
          });
          return;
        }

        const objectPreviewUrl = URL.createObjectURL(blob);
        try {
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = typeof reader.result === 'string' && reader.result ? reader.result : objectPreviewUrl;
            if (dataUrl !== objectPreviewUrl) {
              URL.revokeObjectURL(objectPreviewUrl);
            }
            resolve({ blob, mimeType, dataUrl, durationSeconds });
          };
          reader.onerror = () => {
            resolve({ blob, mimeType, dataUrl: objectPreviewUrl, durationSeconds });
          };
          reader.readAsDataURL(blob);
        } catch {
          resolve({ blob, mimeType, dataUrl: objectPreviewUrl, durationSeconds });
        }
      };

      try {
        if (recorder.state === 'recording' && typeof recorder.requestData === 'function') {
          recorder.requestData();
        }
        recorder.stop();
      } catch {
        cleanupAudioGraph();
        if (stream) stream.getTracks().forEach((track) => track.stop());
        activeMediaStream = null;
        activeMediaRecorder = null;
        recordedChunks = [];
        resolve({
          blob: new Blob([], { type: 'audio/webm' }),
          mimeType: 'audio/webm',
          dataUrl: '',
          durationSeconds: fallbackDuration,
        });
      }
    });
  }

  cleanupAudioGraph();
  if (activeMediaStream) {
    activeMediaStream.getTracks().forEach((track) => track.stop());
    activeMediaStream = null;
  }
  activeMediaRecorder = null;
  recordedChunks = [];
  return {
    blob: new Blob([], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    dataUrl: '',
    durationSeconds: fallbackDuration,
  };
};

/**
 * Cancels current audio recording and immediately releases microphone tracks.
 */
export const cancelAudioRecording = () => {
  recordingSessionSeq += 1;
  cleanupAudioGraph();
  try {
    if (activeMediaRecorder && activeMediaRecorder.state !== 'inactive') {
      activeMediaRecorder.stop();
    }
  } catch {}
  if (activeMediaStream) {
    stopMediaStream(activeMediaStream);
    activeMediaStream = null;
  }
  activeMediaRecorder = null;
  recordedChunks = [];
};

/**
 * Universal voice note & comment audio player singleton.
 * Calls HTMLAudioElement.play() synchronously inside user tap gesture (preserving iOS/Android autoplay permission),
 * with transparent Web Audio API decodeAudioData() fallback if HTML5 Audio cannot decode.
 */
class VoiceAudioPlayer {
  private currentAudio: HTMLAudioElement | null = null;
  private currentMsgId: string | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private playSeq = 0;

  private getAudioContext(): AudioContext | null {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return null;
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  play(
    msgId: string,
    url: string,
    onEnded: () => void,
    onError?: (errMsg?: string) => void
  ) {
    this.stop();
    const seq = ++this.playSeq;
    this.currentMsgId = msgId;

    if (!url || url.length < 4) {
      this.currentMsgId = null;
      onError?.('ভয়েস অডিও পাওয়া যায়নি।');
      return;
    }

    let settled = false;
    const finishSuccess = () => {
      if (settled || seq !== this.playSeq) return;
      settled = true;
      this.stop();
      onEnded();
    };
    const finishError = (msg?: string) => {
      if (settled || seq !== this.playSeq) return;
      settled = true;
      this.stop();
      onError?.(msg || 'ভয়েস অডিও প্লে করা যায়নি।');
    };

    const tryWebAudioDecode = async () => {
      if (settled || seq !== this.playSeq) return;
      try {
        const ctx = this.getAudioContext();
        if (!ctx) {
          finishError('অডিও প্লেয়ার সমর্থিত নয়।');
          return;
        }
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        if (settled || seq !== this.playSeq) return;
        if (arrayBuffer.byteLength < 32) throw new Error('Empty audio payload');

        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
        if (settled || seq !== this.playSeq) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(1.35, ctx.currentTime);
        source.connect(gainNode);
        gainNode.connect(ctx.destination);
        source.onended = finishSuccess;
        this.activeSources.push(source);
        source.start(0);
      } catch {
        finishError('এই ডিভাইসে অডিও ফরম্যাটটি প্লে করা যায়নি।');
      }
    };

    try {
      // Unlock WebAudio context synchronously inside tap gesture
      this.getAudioContext();

      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = 1;
      audio.muted = false;
      (audio as any).playsInline = true;
      audio.src = url;
      this.currentAudio = audio;

      let triedFallback = false;
      const triggerFallback = () => {
        if (triedFallback || settled || seq !== this.playSeq) return;
        triedFallback = true;
        if (this.currentAudio === audio) {
          try {
            audio.pause();
          } catch {}
          this.currentAudio = null;
        }
        void tryWebAudioDecode();
      };

      audio.onended = finishSuccess;
      audio.onerror = triggerFallback;

      // Call play() synchronously in the click/tap gesture!
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          triggerFallback();
        });
      }
    } catch {
      void tryWebAudioDecode();
    }
  }

  stop() {
    this.playSeq += 1;
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    if (this.activeSources.length > 0) {
      this.activeSources.forEach((s) => {
        try {
          s.onended = null;
          s.stop();
        } catch {}
      });
      this.activeSources = [];
    }
    this.currentMsgId = null;
  }

  isPlaying(msgId: string): boolean {
    return this.currentMsgId === msgId;
  }
}

export const voicePlayer = new VoiceAudioPlayer();
