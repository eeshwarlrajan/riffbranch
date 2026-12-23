import type { DemoAudioPreset } from '../types/song';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < length; i++) {
    // Deterministic PRNG for consistent waveform shape across reloads
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 1073741823.5) - 1;
  }
  return buffer;
}

function schedulePluck(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  gainPeak: number,
  warmCutoff = 2200,
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startTime);
  osc2.frequency.setValueAtTime(freq * 1.0025, startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(warmCutoff, startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(420, warmCutoff * 0.28), startTime + duration);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.04);
  osc2.stop(startTime + duration + 0.04);
}

function scheduleKeysChord(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  midiNotes: number[],
  startTime: number,
  duration: number,
  gainPeak: number,
  softness = 1400,
) {
  midiNotes.forEach((midi, idx) => {
    const freq = midiToFreq(midi);
    const strum = idx * 0.018;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime + strum);
    overtone.frequency.setValueAtTime(freq * 2, startTime + strum);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.16, startTime + strum);
    overGain.gain.exponentialRampToValueAtTime(0.01, startTime + strum + duration * 0.5);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(softness, startTime + strum);
    filter.frequency.exponentialRampToValueAtTime(480, startTime + strum + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime + strum);
    env.gain.linearRampToValueAtTime(gainPeak / Math.sqrt(midiNotes.length), startTime + strum + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + strum + duration);

    osc.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(env);
    env.connect(dest);

    osc.start(startTime + strum);
    overtone.start(startTime + strum);
    osc.stop(startTime + strum + duration + 0.06);
    overtone.stop(startTime + strum + duration + 0.06);
  });
}

function scheduleBass(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  midi: number,
  startTime: number,
  duration: number,
  gainPeak: number,
) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(midiToFreq(midi), startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(320, startTime);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.02);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

function scheduleKick(ctx: OfflineAudioContext, dest: AudioNode, startTime: number, gainPeak = 0.34) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(118, startTime);
  osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

  osc.connect(env);
  env.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + 0.25);
}

function scheduleSnare(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startTime: number,
  gainPeak = 0.16,
  rimshot = false,
) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(rimshot ? 1900 : 1450, startTime);
  filter.Q.setValueAtTime(rimshot ? 2.4 : 0.9, startTime);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + (rimshot ? 0.08 : 0.16));

  source.connect(filter);
  filter.connect(env);
  env.connect(dest);
  source.start(startTime);
  source.stop(startTime + 0.2);
}

function scheduleHat(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startTime: number,
  gainPeak = 0.045,
) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(5800, startTime);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

  source.connect(filter);
  filter.connect(env);
  env.connect(dest);
  source.start(startTime);
  source.stop(startTime + 0.08);
}

/**
 * Generates a real stereo AudioBuffer for each pre-loaded demo version so the
 * waveform displays actual RMS peaks and plays immediately out of the box.
 */
export async function renderDemoPresetBuffer(preset: DemoAudioPreset): Promise<AudioBuffer> {
  const sampleRate = 22050;
  const durationSec = 16;
  const ctx = new OfflineAudioContext(2, sampleRate * durationSec, sampleRate);
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.75, 0);

  // Subtle fade in/out for seamless looping
  master.gain.setValueAtTime(0.01, 0);
  master.gain.linearRampToValueAtTime(0.75, 0.06);
  master.gain.setValueAtTime(0.75, durationSec - 0.12);
  master.gain.linearRampToValueAtTime(0.01, durationSec);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, 0);
  comp.ratio.setValueAtTime(3.2, 0);
  master.connect(comp);
  comp.connect(ctx.destination);

  const noise = createNoiseBuffer(ctx, 0.25);

  if (preset.startsWith('glass-harbor')) {
    const bpm = 132;
    const beat = 60 / bpm;
    // Fmaj9 - Dm11 - Bbmaj7 - C6add9 (FACGCE airy open voicings)
    const chords = [
      [53, 60, 64, 67, 72],
      [50, 57, 60, 65, 67],
      [46, 53, 57, 62, 65],
      [48, 55, 60, 64, 69],
    ];
    const bassRoots = [41, 38, 34, 36];
    const barDuration = beat * 4;
    const bars = Math.ceil(durationSec / barDuration);

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * barDuration;
      if (barStart >= durationSec) break;
      const chordIdx = bar % chords.length;
      const chord = chords[chordIdx];
      const root = bassRoots[chordIdx];

      if (preset === 'glass-harbor-acoustic') {
        // Gentle fingerpicked open-tuning arpeggio with no drums
        const pattern = [0, 2, 1, 3, 4, 2, 3, 1];
        pattern.forEach((noteIdx, step) => {
          const t = barStart + step * (beat * 0.5);
          if (t < durationSec - 0.1) {
            schedulePluck(ctx, master, midiToFreq(chord[noteIdx]), t, 1.35, 0.2, 1750);
          }
        });
        scheduleBass(ctx, master, root + 12, barStart, barDuration * 0.9, 0.16);
      } else {
        // Alt-rock shimmering arpeggio
        const pattern = [0, 3, 2, 4, 1, 3, 4, 2];
        pattern.forEach((noteIdx, step) => {
          const t = barStart + step * (beat * 0.5);
          if (t < durationSec - 0.1) {
            const accent = step % 4 === 0 ? 0.2 : 0.14;
            schedulePluck(ctx, master, midiToFreq(chord[noteIdx]), t, 0.95, accent, 2600);
          }
        });
        scheduleKeysChord(ctx, master, chord.slice(1, 4), barStart, barDuration * 0.85, 0.11, 1300);

        if (preset === 'glass-harbor-halftime') {
          // Spacious half-time drum pocket
          scheduleKick(ctx, master, barStart, 0.36);
          scheduleKick(ctx, master, barStart + beat * 1.5, 0.22);
          scheduleSnare(ctx, master, noise, barStart + beat * 2, 0.2, false);
          for (let h = 0; h < 4; h++) {
            scheduleHat(ctx, master, noise, barStart + h * beat, 0.04);
          }
          scheduleBass(ctx, master, root, barStart, barDuration * 0.92, 0.26);
        } else {
          // Driving main alt-rock pocket
          scheduleKick(ctx, master, barStart, 0.32);
          scheduleKick(ctx, master, barStart + beat * 2, 0.25);
          scheduleKick(ctx, master, barStart + beat * 2.5, 0.18);
          scheduleSnare(ctx, master, noise, barStart + beat * 1, 0.15, false);
          scheduleSnare(ctx, master, noise, barStart + beat * 3, 0.17, false);
          for (let h = 0; h < 8; h++) {
            scheduleHat(ctx, master, noise, barStart + h * (beat * 0.5), h % 2 === 0 ? 0.05 : 0.03);
          }
          scheduleBass(ctx, master, root, barStart, beat * 1.9, 0.24);
          scheduleBass(ctx, master, root, barStart + beat * 2, beat * 1.9, 0.2);
        }
      }
    }
  } else {
    // Velvet Pocket — Neo-Soul at 88 BPM
    const bpm = 88;
    const beat = 60 / bpm;
    // Dm9 - G13 - Cmaj9 - A7alt
    const chords =
      preset === 'velvet-pocket-bridge'
        ? [
            [52, 55, 62, 67, 71], // Em11
            [57, 61, 67, 71, 74], // A13
            [50, 57, 60, 64, 69], // Dm9
            [55, 59, 65, 69, 72], // G13
          ]
        : [
            [50, 57, 60, 64, 69], // Dm9
            [55, 59, 65, 69, 72], // G13
            [48, 55, 59, 62, 67], // Cmaj9
            [45, 55, 58, 61, 65], // A7alt
          ];
    const bassRoots = preset === 'velvet-pocket-bridge' ? [40, 33, 38, 31] : [38, 31, 36, 33];
    const barDuration = beat * 4;
    const bars = Math.ceil(durationSec / barDuration);

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * barDuration;
      if (barStart >= durationSec) break;
      const chordIdx = bar % chords.length;
      const chord = chords[chordIdx];
      const root = bassRoots[chordIdx];
      const swing = 0.032;

      scheduleKeysChord(ctx, master, chord, barStart, beat * 2.6, 0.22, preset === 'velvet-pocket-keys' ? 1150 : 1450);
      scheduleKeysChord(
        ctx,
        master,
        chord.slice(1),
        barStart + beat * 2.5 + swing,
        beat * 1.4,
        0.13,
        1250,
      );

      if (preset !== 'velvet-pocket-keys') {
        scheduleBass(ctx, master, root, barStart, beat * 1.6, 0.28);
        scheduleBass(ctx, master, root + 7, barStart + beat * 1.75, beat * 0.45, 0.16);
        scheduleBass(ctx, master, root, barStart + beat * 2.5 + swing, beat * 1.3, 0.24);

        // Laid-back dusty rimshot neo-soul groove
        scheduleKick(ctx, master, barStart, 0.34);
        scheduleKick(ctx, master, barStart + beat * 2.5 + swing, 0.25);
        scheduleSnare(ctx, master, noise, barStart + beat * 1 + 0.022, 0.16, true);
        scheduleSnare(ctx, master, noise, barStart + beat * 3 + 0.022, 0.16, true);

        const hatSubdivisions = preset === 'velvet-pocket-bridge' ? 16 : 8;
        const stepDur = barDuration / hatSubdivisions;
        for (let h = 0; h < hatSubdivisions; h++) {
          const offset = h % 2 === 1 ? swing * 0.55 : 0;
          const t = barStart + h * stepDur + offset;
          if (t < durationSec - 0.05) {
            scheduleHat(ctx, master, noise, t, h % 2 === 0 ? 0.042 : 0.025);
          }
        }
      }
    }
  }

  return ctx.startRendering();
}

export function extractWaveformPeaks(buffer: AudioBuffer, barCount = 128): number[] {
  const channelA = buffer.getChannelData(0);
  const channelB = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : channelA;
  const totalSamples = channelA.length;
  const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let sumSq = 0;
    const stride = Math.max(1, Math.floor((end - start) / 256));
    let count = 0;
    for (let s = start; s < end; s += stride) {
      const sample = 0.5 * (Math.abs(channelA[s]) + Math.abs(channelB[s]));
      sumSq += sample * sample;
      count++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    peaks.push(rms);
    if (rms > maxPeak) maxPeak = rms;
  }

  // Normalize nicely so waveforms read cleanly with realistic dynamic range
  return peaks.map((val) => {
    const norm = Math.pow(val / maxPeak, 0.78);
    return Math.max(0.08, Math.min(1, norm));
  });
}
