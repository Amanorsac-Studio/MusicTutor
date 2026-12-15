/**
 * Sampled sounds: recorded notes, played back at the pitch asked for.
 *
 * A sound is a set of recordings a few semitones apart, in up to a few
 * loudnesses. A note is played from the nearest recording, sped up or slowed
 * down by the difference. Sounds that sustain, strings and pads, loop a
 * section of the recording for as long as the key is held.
 *
 * Two sounds can be played at once, one over the other. That is all "dual"
 * is: every note starts a voice in each.
 */

export type SoundKind = 'piano' | 'ep' | 'pad' | 'strings';

export type SoundZone = {
  /** The note the recording was made at. */
  root: number;
  /** The keys it is used for. */
  lo: number;
  hi: number;
  /** The velocities it is used for, 1 to 127. */
  velLo: number;
  velHi: number;
  peakDb: number;
  /** Where its audio sits in the sound's file. */
  offset: number;
  length: number;
  /** Loop start and end in seconds, for a sound that sustains. */
  loop?: [number, number];
};

export type SoundManifest = {
  id: string;
  name: string;
  kind: SoundKind;
  type: 'decaying' | 'sustaining';
  zones: SoundZone[];
};

/** A sound ready to play: its manifest, and a decoded buffer for every zone. */
export type LoadedSound = {
  manifest: SoundManifest;
  buffers: AudioBuffer[];
};

/** Split an unsealed sound into its manifest and the audio of each zone. */
export function parseSound(data: ArrayBuffer): { manifest: SoundManifest; audio: ArrayBuffer[] } {
  if (data.byteLength < 4) throw new Error('Sound file is empty.');
  const length = new DataView(data).getUint32(0, true);
  if (length <= 0 || 4 + length > data.byteLength) throw new Error('Sound file is damaged.');
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as SoundManifest;
  if (!manifest || !Array.isArray(manifest.zones) || !manifest.zones.length) throw new Error('Sound file has no notes.');
  const base = 4 + length;
  const audio = manifest.zones.map(zone => {
    const from = base + zone.offset;
    const to = from + zone.length;
    if (zone.offset < 0 || zone.length <= 0 || to > data.byteLength) throw new Error('Sound file is damaged.');
    return data.slice(from, to);
  });
  return { manifest, audio };
}

/** Decode every zone. A few at a time, so a big sound does not stall the page. */
export async function decodeSound(ctx: BaseAudioContext, data: ArrayBuffer): Promise<LoadedSound> {
  const { manifest, audio } = parseSound(data);
  const buffers: AudioBuffer[] = new Array(audio.length);
  let next = 0;
  const worker = async () => {
    while (next < audio.length) {
      const index = next;
      next += 1;
      buffers[index] = await ctx.decodeAudioData(audio[index]);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { manifest, buffers };
}

/**
 * The recording to use for a note.
 *
 * Among the zones whose velocity range holds the velocity, the one whose keys
 * hold the note; failing that, the nearest by pitch, so a sound never has a
 * dead key. Returns the index into the manifest's zones, or -1 for none.
 */
export function pickZone(zones: SoundZone[], note: number, velocity: number): number {
  const vel = Math.max(1, Math.min(127, Math.round(velocity * 127)));
  let best = -1;
  let bestScore = Infinity;
  zones.forEach((zone, index) => {
    const outsideKeys = note < zone.lo ? zone.lo - note : note > zone.hi ? note - zone.hi : 0;
    const outsideVel = vel < zone.velLo ? zone.velLo - vel : vel > zone.velHi ? vel - zone.velHi : 0;
    // Being in the wrong loudness layer is far worse than a wide transposition.
    const score = outsideVel * 1000 + outsideKeys * 10 + Math.abs(note - zone.root);
    if (score < bestScore) { bestScore = score; best = index; }
  });
  return best;
}

/** How much faster or slower to play a recording to reach a note. */
export const rateFor = (note: number, root: number): number => 2 ** ((note - root) / 12);

/**
 * How loud a velocity is.
 *
 * Every recording is first brought to the same peak (levelTrim), so this curve
 * is the whole of the dynamics and the layers only change the tone. A soft
 * touch on a piano is about 11 dB under a hard one and never vanishes; pads
 * and strings follow the touch a little less, but clearly.
 */
export function velocityGain(velocity: number, kind: SoundKind): number {
  const v = Math.max(0, Math.min(1, velocity));
  if (kind === 'pad' || kind === 'strings') return 0.2 + 0.8 * v ** 1.3;
  return 0.05 + 0.95 * v ** 1.6;
}

/**
 * The gain that brings a recording to full scale, from its own peak.
 *
 * The soft layers of a library are recorded far quieter than the hard ones,
 * some by more than twenty decibels. Left alone that stacks on top of the
 * velocity curve and a gentle note all but disappears. The lift is capped so a
 * near-silent recording is not turned into noise.
 */
export const levelTrim = (peakDb: number): number => 10 ** (Math.max(-6, Math.min(30, -peakDb)) / 20);

/** How each kind of sound starts and stops, in seconds. */
export const ENVELOPES: Record<SoundKind, { attack: number; release: number }> = {
  piano: { attack: 0.002, release: 0.14 },
  ep: { attack: 0.002, release: 0.1 },
  pad: { attack: 0.22, release: 0.9 },
  strings: { attack: 0.07, release: 0.38 },
};

type SampleVoice = { source: AudioBufferSourceNode; gain: GainNode; kind: SoundKind; started: number };

/** The most notes sounding at once, across both layers. Beyond it the oldest goes. */
export const MAX_VOICES = 64;

export class Sampler {
  private layers: Array<{ sound: LoadedSound; level: number }> = [];
  private voices = new Map<number, SampleVoice[]>();
  private count = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly outputs: AudioNode[],
  ) {}

  /** The sounds to play, first the main one and then any layered over it. */
  setLayers(layers: Array<{ sound: LoadedSound; level: number }>): void {
    const ids = (list: typeof layers) => list.map(layer => layer.sound.manifest.id).join(',');
    const next = layers.filter(layer => layer.level > 0);
    // A new balance applies from the next note; a new sound ends the old one's notes.
    if (ids(next) !== ids(this.layers)) this.allOff(0.05);
    this.layers = next;
  }

  get active(): boolean {
    return this.layers.length > 0;
  }

  get sounding(): number[] {
    return [...this.voices.keys()];
  }

  has(note: number): boolean {
    return this.voices.has(note);
  }

  noteOn(note: number, velocity: number): void {
    // Playing a note that is already sounding re-strikes it.
    this.release(note, 0.03);
    const now = this.ctx.currentTime;
    const started: SampleVoice[] = [];

    this.layers.forEach(({ sound, level }) => {
      const { manifest, buffers } = sound;
      const index = pickZone(manifest.zones, note, velocity);
      const buffer = buffers[index];
      if (index < 0 || !buffer) return;
      const zone = manifest.zones[index];
      const envelope = ENVELOPES[manifest.kind] ?? ENVELOPES.piano;

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rateFor(note, zone.root);
      if (zone.loop && zone.loop[1] > zone.loop[0] && zone.loop[1] <= buffer.duration) {
        source.loop = true;
        source.loopStart = zone.loop[0];
        source.loopEnd = zone.loop[1];
      }

      const gain = this.ctx.createGain();
      // Bring each recording to the same peak, then apply the touch.
      const peak = 0.85 * level * levelTrim(zone.peakDb) * velocityGain(velocity, manifest.kind);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(peak, now + envelope.attack);

      source.connect(gain);
      this.outputs.forEach(output => gain.connect(output));
      const voice: SampleVoice = { source, gain, kind: manifest.kind, started: now };
      source.onended = () => {
        try { gain.disconnect(); } catch { /* already gone */ }
        this.forget(note, voice);
      };
      source.start(now);
      started.push(voice);
    });

    if (!started.length) return;
    this.voices.set(note, started);
    this.count += started.length;
    this.trim();
  }

  /** Let a note go, each layer at its own pace unless a time is given. */
  release(note: number, seconds?: number): void {
    const voices = this.voices.get(note);
    if (!voices) return;
    this.voices.delete(note);
    this.count -= voices.length;
    voices.forEach(voice => this.fade(voice, seconds ?? ENVELOPES[voice.kind].release));
  }

  allOff(seconds = 0.08): void {
    [...this.voices.keys()].forEach(note => this.release(note, seconds));
  }

  private fade(voice: SampleVoice, seconds: number): void {
    const now = this.ctx.currentTime;
    const param = voice.gain.gain;
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      // A time constant a quarter of the release: inaudible by the end of it.
      param.setTargetAtTime(0, now, Math.max(0.005, seconds / 4));
      voice.source.stop(now + seconds + 0.05);
    } catch { /* already finished */ }
  }

  /** A voice that ended by itself: a piano note rung out. */
  private forget(note: number, voice: SampleVoice): void {
    const voices = this.voices.get(note);
    if (!voices) return;
    const at = voices.indexOf(voice);
    if (at < 0) return;
    voices.splice(at, 1);
    this.count -= 1;
    if (!voices.length) this.voices.delete(note);
  }

  private trim(): void {
    while (this.count > MAX_VOICES) {
      let oldest: number | null = null;
      let oldestAt = Infinity;
      this.voices.forEach((voices, note) => {
        if (voices[0] && voices[0].started < oldestAt) { oldestAt = voices[0].started; oldest = note; }
      });
      if (oldest === null) return;
      this.release(oldest, 0.05);
    }
  }
}
