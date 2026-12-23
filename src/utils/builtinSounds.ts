export type BuiltinSoundCategory = 'Trending' | 'Beat' | 'Chill' | 'Acoustic';

export interface BuiltinSoundTrack {
  id: string;
  title: string;
  artist: string;
  category: BuiltinSoundCategory;
  durationSec: number;
  bpm: number;
  gradient: string;
  seed: number;
  notes: number[];
  bassNotes: number[];
  waveType: 'warm' | 'pluck' | 'synth' | 'pad';
  drumStyle: 'trap' | 'pop' | 'lofi' | 'none';
}

export const BUILTIN_SOUND_TRACKS: BuiltinSoundTrack[] = [
  {
    id: 'midnight_neon_drift',
    title: 'Midnight Neon Drift',
    artist: 'Lo-Fi Studio',
    category: 'Trending',
    durationSec: 12,
    bpm: 108,
    gradient: 'from-rose-500 via-fuchsia-600 to-indigo-700',
    seed: 1,
    notes: [261.63, 329.63, 392.0, 493.88, 440.0, 392.0, 329.63, 293.66],
    bassNotes: [130.81, 130.81, 110.0, 110.0, 98.0, 98.0, 110.0, 123.47],
    waveType: 'synth',
    drumStyle: 'pop',
  },
  {
    id: 'dhaka_nights_groove',
    title: 'Dhaka Nights Groove',
    artist: 'Urban Beats',
    category: 'Beat',
    durationSec: 12,
    bpm: 122,
    gradient: 'from-amber-500 via-orange-600 to-rose-600',
    seed: 2,
    notes: [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63],
    bassNotes: [146.83, 146.83, 116.54, 116.54, 130.81, 130.81, 110.0, 110.0],
    waveType: 'pluck',
    drumStyle: 'trap',
  },
  {
    id: 'golden_hour_sunset',
    title: 'Golden Hour Sunset',
    artist: 'Warm Keys',
    category: 'Chill',
    durationSec: 12,
    bpm: 92,
    gradient: 'from-amber-400 via-rose-400 to-pink-600',
    seed: 3,
    notes: [220.0, 261.63, 329.63, 392.0, 349.23, 329.63, 293.66, 261.63],
    bassNotes: [110.0, 110.0, 87.31, 87.31, 130.81, 130.81, 98.0, 98.0],
    waveType: 'warm',
    drumStyle: 'lofi',
  },
  {
    id: 'bass_drop_pulse',
    title: 'Bass Drop Pulse',
    artist: 'Club Motion',
    category: 'Beat',
    durationSec: 10,
    bpm: 128,
    gradient: 'from-cyan-500 via-blue-600 to-violet-700',
    seed: 4,
    notes: [196.0, 246.94, 293.66, 392.0, 349.23, 293.66, 261.63, 246.94],
    bassNotes: [98.0, 98.0, 82.41, 82.41, 87.31, 87.31, 73.42, 73.42],
    waveType: 'synth',
    drumStyle: 'trap',
  },
  {
    id: 'acoustic_breeze',
    title: 'Acoustic Breeze',
    artist: 'Indie Strings',
    category: 'Acoustic',
    durationSec: 12,
    bpm: 98,
    gradient: 'from-emerald-500 via-teal-600 to-cyan-700',
    seed: 5,
    notes: [329.63, 392.0, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63],
    bassNotes: [164.81, 130.81, 146.83, 196.0, 164.81, 130.81, 110.0, 98.0],
    waveType: 'pluck',
    drumStyle: 'lofi',
  },
  {
    id: 'dreamy_synth_wave',
    title: 'Dreamy Synth Wave',
    artist: 'Retro Horizon',
    category: 'Trending',
    durationSec: 12,
    bpm: 114,
    gradient: 'from-violet-500 via-purple-600 to-pink-600',
    seed: 6,
    notes: [261.63, 311.13, 392.0, 466.16, 440.0, 392.0, 311.13, 293.66],
    bassNotes: [130.81, 130.81, 103.83, 103.83, 116.54, 116.54, 98.0, 98.0],
    waveType: 'warm',
    drumStyle: 'pop',
  },
  {
    id: 'cinematic_horizon',
    title: 'Cinematic Horizon',
    artist: 'Ambient Film',
    category: 'Chill',
    durationSec: 12,
    bpm: 84,
    gradient: 'from-slate-600 via-sky-700 to-indigo-900',
    seed: 7,
    notes: [246.94, 293.66, 369.99, 440.0, 392.0, 369.99, 329.63, 293.66],
    bassNotes: [123.47, 123.47, 98.0, 98.0, 110.0, 110.0, 82.41, 82.41],
    waveType: 'pad',
    drumStyle: 'none',
  },
  {
    id: 'summer_bounce_pop',
    title: 'Summer Bounce Pop',
    artist: 'Vibe Collective',
    category: 'Trending',
    durationSec: 12,
    bpm: 118,
    gradient: 'from-lime-500 via-emerald-500 to-teal-600',
    seed: 8,
    notes: [349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 349.23],
    bassNotes: [174.61, 174.61, 130.81, 130.81, 146.83, 146.83, 116.54, 116.54],
    waveType: 'pluck',
    drumStyle: 'pop',
  },
];

const cachedSoundBlobs = new Map<string, Blob>();

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeWavMono16(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function synthesizeTrackBlob(track: BuiltinSoundTrack): Blob {
  const cached = cachedSoundBlobs.get(track.id);
  if (cached) return cached;

  const sampleRate = 22050;
  const totalSamples = Math.floor(track.durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);
  const beatDur = 60 / track.bpm;
  const stepDur = beatDur / 2; // 8th-note grid

  let noiseState = (track.seed * 7919 + 1013) >>> 0;
  const nextNoise = () => {
    noiseState = (1664525 * noiseState + 1013904223) >>> 0;
    return (noiseState / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const stepPos = t / stepDur;
    const stepIdx = Math.floor(stepPos);
    const localT = (stepPos - stepIdx) * stepDur;
    const beatPos = t / beatDur;
    const beatIdx = Math.floor(beatPos);
    const beatLocalT = (beatPos - beatIdx) * beatDur;

    const noteFreq = track.notes[stepIdx % track.notes.length];
    const bassFreq = track.bassNotes[Math.floor(stepIdx / 2) % track.bassNotes.length];

    // Melody / Chord voice
    let melody = 0;
    if (track.waveType === 'pluck') {
      const env = Math.exp(-localT * 9.5) * Math.min(1, localT * 120);
      melody =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.65 +
          Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.25 +
          Math.sin(2 * Math.PI * noteFreq * 1.5 * t) * 0.15) *
        env *
        0.38;
    } else if (track.waveType === 'synth') {
      const env = Math.exp(-localT * 5.2) * Math.min(1, localT * 90);
      const tri = 2 * Math.abs(2 * ((noteFreq * t) % 1) - 1) - 1;
      melody =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.55 + tri * 0.35) * env * 0.35;
    } else if (track.waveType === 'warm') {
      const env = Math.exp(-localT * 3.6) * Math.min(1, localT * 60);
      melody =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.6 +
          Math.sin(2 * Math.PI * noteFreq * 1.25 * t) * 0.22 +
          Math.sin(2 * Math.PI * noteFreq * 1.5 * t) * 0.18) *
        env *
        0.36;
    } else {
      const env = 0.55 + 0.45 * Math.sin(2 * Math.PI * (t / 2));
      melody =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.5 +
          Math.sin(2 * Math.PI * noteFreq * 1.5 * t) * 0.25 +
          Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.1) *
        env *
        0.3;
    }

    // Warm sub / bass voice
    const bassEnv = Math.exp(-beatLocalT * 3.2) * Math.min(1, beatLocalT * 80);
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.8 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.2) *
      bassEnv *
      0.34;

    // Rhythm section (kick / snare / hi-hat)
    let drums = 0;
    if (track.drumStyle !== 'none') {
      const barBeat = beatIdx % 4;
      const isKick =
        track.drumStyle === 'trap'
          ? barBeat === 0 || (barBeat === 2 && stepIdx % 2 === 1)
          : barBeat === 0 || barBeat === 2;
      if (isKick && beatLocalT < 0.14) {
        const kickSweep = 135 * Math.exp(-beatLocalT * 28) + 42;
        drums += Math.sin(2 * Math.PI * kickSweep * beatLocalT) * Math.exp(-beatLocalT * 18) * 0.45;
      }

      const isSnare = barBeat === 1 || barBeat === 3;
      if (isSnare && beatLocalT < 0.12) {
        drums += nextNoise() * Math.exp(-beatLocalT * 26) * (track.drumStyle === 'lofi' ? 0.14 : 0.22);
      }

      const hatLevel = track.drumStyle === 'trap' ? 0.08 : 0.05;
      if (localT < 0.035) {
        drums += nextNoise() * Math.exp(-localT * 65) * hatLevel;
      }
    }

    // Fade edges slightly so <audio loop> transitions smoothly without clicks
    const fadeSamples = Math.floor(sampleRate * 0.08);
    let loopEnv = 1;
    if (i < fadeSamples) loopEnv = i / fadeSamples;
    else if (i > totalSamples - fadeSamples) loopEnv = (totalSamples - i) / fadeSamples;

    samples[i] = Math.max(-0.92, Math.min(0.92, (melody + bass + drums) * loopEnv));
  }

  const blob = encodeWavMono16(samples, sampleRate);
  cachedSoundBlobs.set(track.id, blob);
  return blob;
}

export function createBuiltinSoundSelection(track: BuiltinSoundTrack): {
  file: File;
  title: string;
  previewUrl: string;
} {
  const blob = synthesizeTrackBlob(track);
  const file = new File([blob], `${track.id}.wav`, { type: 'audio/wav' });
  const previewUrl = URL.createObjectURL(file);
  return {
    file,
    title: `${track.title} · ${track.artist}`,
    previewUrl,
  };
}

export function createBuiltinSoundPreviewUrl(track: BuiltinSoundTrack): string {
  const blob = synthesizeTrackBlob(track);
  return URL.createObjectURL(blob);
}
