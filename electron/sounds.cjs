/**
 * The built-in sounds: sealed sample sets made by scripts/build-sounds.mjs.
 *
 * A sound is one file, sounds/<id>.mtsound: a magic word, a nonce, a tag, and
 * then the manifest and every sample under AES-256-GCM. The key is not in the
 * source; it arrives in electron/soundKey.json when the app is built. A build
 * without it, or without the files, simply has no sampled sounds and plays the
 * built-in piano, which needs neither.
 */

const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const MAGIC = Buffer.from('MTSOUND1');

/** Every sound the app knows how to offer, in the order it lists them. */
const SOUNDS = [
  { id: 'grand', name: 'Concert Grand', kind: 'piano' },
  { id: 'imperial', name: 'Imperial Grand', kind: 'piano' },
  { id: 'ep', name: 'Electric Piano', kind: 'ep' },
  { id: 'pad', name: 'Velvet Pad', kind: 'pad' },
  { id: 'strings', name: 'Strings', kind: 'strings' },
];

function loadKey() {
  try {
    const key = Buffer.from(require('./soundKey.json').key, 'hex');
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

/** Undo the seal. Throws if the file is not one of ours or has been altered. */
function unseal(sealed, key) {
  if (sealed.length < MAGIC.length + 28 || !sealed.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Not a MusicTutor sound.');
  }
  const nonce = sealed.subarray(8, 20);
  const tag = sealed.subarray(20, 36);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(sealed.subarray(36)), decipher.final()]);
}

class SoundShelf {
  constructor(folder, key = loadKey()) {
    this.folder = folder;
    this.key = key;
  }

  /** The sounds that are actually here to be played. */
  async list() {
    if (!this.key) return [];
    const found = [];
    for (const sound of SOUNDS) {
      try {
        await fs.access(path.join(this.folder, `${sound.id}.mtsound`));
        found.push(sound);
      } catch { /* not shipped in this build */ }
    }
    return found;
  }

  /** One sound, unsealed: a manifest length, the manifest, then the samples. */
  async load(id) {
    // Only ever a name from the list, never a path from the page.
    const sound = SOUNDS.find(entry => entry.id === id);
    if (!sound || !this.key) return null;
    const sealed = await fs.readFile(path.join(this.folder, `${sound.id}.mtsound`));
    const plain = unseal(sealed, this.key);
    return plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength);
  }
}

module.exports = { SoundShelf, SOUNDS, unseal, MAGIC };
