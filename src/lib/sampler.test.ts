import { createRequire } from 'node:module';
import { createCipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { levelTrim, parseSound, pickZone, rateFor, velocityGain, type SoundZone } from './sampler';
import { wantedSounds } from './sounds';

const zone = (root: number, lo: number, hi: number, velLo: number, velHi: number): SoundZone =>
  ({ root, lo, hi, velLo, velHi, peakDb: 0, offset: 0, length: 1 });

describe('pickZone', () => {
  const zones = [
    zone(48, 0, 50, 1, 70), zone(52, 51, 127, 1, 70),
    zone(48, 0, 50, 71, 127), zone(52, 51, 127, 71, 127),
  ];
  it('takes the recording whose keys and loudness hold the note', () => {
    expect(pickZone(zones, 49, 0.3)).toBe(0);
    expect(pickZone(zones, 60, 0.3)).toBe(1);
    expect(pickZone(zones, 49, 0.9)).toBe(2);
    expect(pickZone(zones, 60, 0.9)).toBe(3);
  });
  it('never leaves a key dead when the ranges have a gap', () => {
    const gappy = [zone(40, 38, 42, 1, 127), zone(60, 58, 62, 1, 127)];
    expect(pickZone(gappy, 45, 0.5)).toBe(0);
    expect(pickZone(gappy, 56, 0.5)).toBe(1);
    expect(pickZone(gappy, 120, 0.5)).toBe(1);
  });
  it('prefers the right loudness over the nearest pitch', () => {
    const zones2 = [zone(60, 60, 60, 1, 40), zone(72, 72, 72, 41, 127)];
    expect(pickZone(zones2, 60, 1)).toBe(1);
  });
  it('has nothing to give for a sound with no recordings', () => {
    expect(pickZone([], 60, 0.5)).toBe(-1);
  });
});

describe('playing a recording at another pitch', () => {
  it('doubles the speed for an octave up and holds it at the root', () => {
    expect(rateFor(60, 60)).toBe(1);
    expect(rateFor(72, 60)).toBeCloseTo(2, 10);
    expect(rateFor(57, 60)).toBeCloseTo(2 ** (-3 / 12), 10);
  });
  it('gets louder with velocity, and far more so on a piano than a pad', () => {
    expect(velocityGain(1, 'piano')).toBeCloseTo(1, 6);
    expect(velocityGain(0.2, 'piano')).toBeLessThan(velocityGain(0.8, 'piano'));
    expect(velocityGain(0.1, 'pad') / velocityGain(1, 'pad')).toBeGreaterThan(velocityGain(0.1, 'piano') / velocityGain(1, 'piano'));
  });
  it('keeps a soft touch audible and a hard one clearly louder, on every kind of sound', () => {
    const db = (kind: 'piano' | 'ep' | 'pad' | 'strings') => 20 * Math.log10(velocityGain(1, kind) / velocityGain(0.4, kind));
    for (const kind of ['piano', 'ep', 'pad', 'strings'] as const) {
      expect(db(kind)).toBeGreaterThan(6);
      expect(db(kind)).toBeLessThan(16);
    }
  });
  it('brings a quiet recording and a loud one to the same peak', () => {
    const peak = (peakDb: number) => 10 ** (peakDb / 20) * levelTrim(peakDb);
    expect(peak(-23.4)).toBeCloseTo(1, 6);
    expect(peak(-6.1)).toBeCloseTo(1, 6);
    expect(levelTrim(-80)).toBeCloseTo(10 ** (30 / 20), 6);
  });
});

const pack = (manifest: unknown, audio: Uint8Array[]): ArrayBuffer => {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  const out = new Uint8Array(4 + json.length + audio.reduce((n, a) => n + a.length, 0));
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  let at = 4 + json.length;
  audio.forEach(a => { out.set(a, at); at += a.length; });
  return out.buffer;
};

describe('parseSound', () => {
  const manifest = {
    id: 'x', name: 'X', kind: 'piano', type: 'decaying',
    zones: [{ ...zone(60, 0, 127, 1, 127), offset: 0, length: 3 }, { ...zone(72, 0, 127, 1, 127), offset: 3, length: 2 }],
  };
  it('hands back each recording by its place in the file', () => {
    const { audio } = parseSound(pack(manifest, [new Uint8Array([1, 2, 3]), new Uint8Array([9, 8])]));
    expect([...new Uint8Array(audio[0])]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(audio[1])]).toEqual([9, 8]);
  });
  it('refuses a file cut short or with nothing in it', () => {
    expect(() => parseSound(pack(manifest, [new Uint8Array([1, 2, 3])]))).toThrow();
    expect(() => parseSound(new ArrayBuffer(2))).toThrow();
    expect(() => parseSound(pack({ ...manifest, zones: [] }, []))).toThrow();
  });
});

describe('wantedSounds', () => {
  it('plays the built-in piano alone, however a layer is set', () => {
    expect(wantedSounds('classic', 'strings')).toEqual([]);
  });
  it('layers a second sound, but never a sound over itself', () => {
    expect(wantedSounds('grand', 'none')).toEqual(['grand']);
    expect(wantedSounds('grand', 'pad')).toEqual(['grand', 'pad']);
    expect(wantedSounds('grand', 'grand')).toEqual(['grand']);
  });
});

/* The seal lives in the desktop shell, as CommonJS. */
const shell = createRequire(import.meta.url)('../../electron/sounds.cjs') as {
  unseal: (sealed: Buffer, key: Buffer) => Buffer; MAGIC: Buffer;
};

describe('the seal on a sound file', () => {
  const key = randomBytes(32);
  const seal = (plain: Buffer) => {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([shell.MAGIC, nonce, cipher.getAuthTag(), body]);
  };
  it('opens with the right key', () => {
    expect(shell.unseal(seal(Buffer.from('a sound')), key).toString()).toBe('a sound');
  });
  it('does not open with another key, or once altered', () => {
    const sealed = seal(Buffer.from('a sound'));
    expect(() => shell.unseal(sealed, randomBytes(32))).toThrow();
    sealed[sealed.length - 1] ^= 1;
    expect(() => shell.unseal(sealed, key)).toThrow();
    expect(() => shell.unseal(Buffer.from('not a sound file at all, just some text here'), key)).toThrow();
  });
});
