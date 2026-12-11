/**
 * Choosing the sound the keys play.
 *
 * The desktop shell holds the sounds and hands them over unsealed; this
 * decodes them and gives them to the audio engine. Only the sounds in use are
 * kept decoded, as each is tens of megabytes of memory.
 */

import { audioEngine } from './audioEngine';
import { decodeSound, type LoadedSound } from './sampler';

export type SoundInfo = { id: string; name: string; kind: string };

/** The built-in synthesised piano, which is always there. */
export const CLASSIC: SoundInfo = { id: 'classic', name: 'Classic piano (built in)', kind: 'piano' };

let shelf: Promise<SoundInfo[]> | null = null;

/** The sampled sounds this build carries. Empty in a browser or a build without them. */
export function listSounds(): Promise<SoundInfo[]> {
  shelf ??= (async () => {
    try {
      return (await window.pianoTutorDesktop?.listSounds?.()) ?? [];
    } catch {
      return [];
    }
  })();
  return shelf;
}

const decoded = new Map<string, Promise<LoadedSound | null>>();

function load(id: string): Promise<LoadedSound | null> {
  let pending = decoded.get(id);
  if (!pending) {
    pending = (async () => {
      const data = await window.pianoTutorDesktop?.loadSound?.(id);
      if (!data) return null;
      // Decoded off to one side, so choosing a sound at start-up does not need
      // the audio graph, which is only built on the first click or key press.
      return decodeSound(new OfflineAudioContext(2, 1, 48000), data);
    })().catch(() => null);
    decoded.set(id, pending);
  }
  return pending;
}

/** The layers the engine should play for a choice of sound, layer and mix. */
export function wantedSounds(sound: string, layer: string): string[] {
  const ids = sound === CLASSIC.id ? [] : [sound];
  // The built-in piano cannot be layered: it is a different kind of voice.
  if (ids.length && layer !== 'none' && layer !== sound && layer !== CLASSIC.id) ids.push(layer);
  return ids;
}

let latest = 0;

/**
 * Make the engine play this choice. Resolves to what was actually applied:
 * 'classic' when the sound asked for is not in this build.
 */
export async function applySounds(sound: string, layer: string, mix: number): Promise<string> {
  latest += 1;
  const mine = latest;
  const ids = wantedSounds(sound, layer);
  // Let go of sounds no longer wanted before decoding new ones.
  [...decoded.keys()].forEach(id => { if (!ids.includes(id)) decoded.delete(id); });

  const loaded = await Promise.all(ids.map(load));
  // A later choice was made while this one was decoding.
  if (mine !== latest) return sound;
  ids.forEach((id, index) => { if (!loaded[index]) decoded.delete(id); });

  const main = loaded[0];
  if (!main) {
    audioEngine.setSounds([]);
    return CLASSIC.id;
  }
  const layers = [{ sound: main, level: 1 }];
  if (loaded[1]) layers.push({ sound: loaded[1], level: Math.max(0, Math.min(1, mix)) });
  audioEngine.setSounds(layers);
  return main.manifest.id;
}
