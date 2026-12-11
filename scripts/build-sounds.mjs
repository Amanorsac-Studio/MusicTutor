/**
 * Builds MusicTutor's built-in sounds from MIREKU libraries.
 *
 *   node scripts/build-sounds.mjs
 *
 * Each library is opened with the studio's own reader (which finds the studio
 * key itself; this script never sees or stores it), thinned to a fraction of
 * its size, compressed, and sealed into sounds/<id>.mtsound.
 *
 * Thinning: a note every few semitones rather than every key, long piano tails
 * cut and faded, and sustained sounds kept to one dynamic. Decaying sounds are
 * stored as Opus; looped ones as FLAC, because a loop only closes cleanly when
 * the samples are exactly the ones the loop points were found in.
 *
 * Sealing: AES-256-GCM under electron/soundKey.json, which is made here if it
 * is missing and is never committed. It keeps the files from being lifted by
 * copying them out of the install folder; it is not, and cannot be, proof
 * against someone who takes the app apart.
 */
import { spawnSync } from 'node:child_process';
import { createCipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const READER = process.env.AOFAS_FORMAT_DIST
  || 'C:/Amanorsac Studio/products/sampler/packages/aofas-format/dist/';
const LIBRARY = process.env.MIREKU_LIBRARY || 'F:/MIREKU/MIREKU Library';
const ffmpeg = join(root, 'node_modules/ffmpeg-static/ffmpeg.exe');

/**
 * What to take from each library.
 *   spacing  semitones between the notes kept
 *   layers   which of the library's velocity layers to keep, by index
 *
 * The choices are as much about memory as download size: a decoded sample costs
 * about 380 KB a second however small its file is, and a whole sound is decoded
 * when it is chosen.
 *   tail     longest a decaying note is kept, in seconds, low to high
 */
const SOUNDS = [
  { id: 'grand', name: 'Concert Grand', kind: 'piano', file: 'Mireku Grand c7 .jmi', spacing: 4, layers: [0, 1, 2], tail: [7, 3.5] },
  { id: 'imperial', name: 'Imperial Grand', kind: 'piano', file: 'Mireku Imperial Grand.jmi', spacing: 4, layers: [0, 1, 2], tail: [7, 3.5] },
  { id: 'ep', name: 'Electric Piano', kind: 'ep', file: 'MK-20_-E_Piano_1_pop.jmi', spacing: 3, layers: [0, 2, 3], tail: [6, 3] },
  { id: 'pad', name: 'Velvet Pad', kind: 'pad', file: 'Mireku VelvetPad.jmi', spacing: 9, layers: [0] },
  { id: 'strings', name: 'Strings', kind: 'strings', file: 'Mireku Strings.jmi', spacing: 5, layers: [1] },
];

const keyFile = join(root, 'electron/soundKey.json');
if (!existsSync(keyFile)) {
  writeFileSync(keyFile, JSON.stringify({ key: randomBytes(32).toString('hex') }) + '\n');
  console.log('Made a new sound key at electron/soundKey.json. Keep a copy: sounds sealed with it need it.');
}
const key = Buffer.from(JSON.parse(readFileSync(keyFile, 'utf8')).key, 'hex');
if (key.length !== 32) throw new Error('electron/soundKey.json does not hold a 32-byte key');

const { Archive } = await import(pathToFileURL(READER + 'read.js').href);
const { makeKeyRing } = await import(pathToFileURL(READER + 'keyring.js').href);
const ring = makeKeyRing();

function encode(pcm, info, args) {
  const result = spawnSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error',
    '-f', info.codec === 'pcm_s24le' ? 's24le' : info.codec === 'pcm_f32le' ? 'f32le' : 's16le',
    '-ar', String(info.sampleRate), '-ac', String(info.channels), '-i', 'pipe:0',
    ...args, 'pipe:1',
  ], { input: pcm, maxBuffer: 1 << 30 });
  if (result.status !== 0) throw new Error(`ffmpeg: ${result.stderr?.toString() || result.error}`);
  return result.stdout;
}

/** Keep a note every `spacing` semitones, always including both ends. */
function thin(zones, spacing) {
  const sorted = [...zones].sort((a, b) => a.rootNote - b.rootNote);
  const kept = [];
  sorted.forEach((zone, index) => {
    const last = kept[kept.length - 1];
    if (!last || zone.rootNote - last.rootNote >= spacing || index === sorted.length - 1) kept.push(zone);
  });
  // The top note was forced in; drop its neighbour if the two are crowded.
  if (kept.length > 2 && kept[kept.length - 1].rootNote - kept[kept.length - 2].rootNote < Math.ceil(spacing / 2)) {
    kept.splice(kept.length - 2, 1);
  }
  return kept;
}

mkdirSync(join(root, 'sounds'), { recursive: true });
let total = 0;

for (const sound of SOUNDS) {
  const archive = Archive.open(join(LIBRARY, sound.file), ring);
  const instrument = archive.index.instrument;
  const sustaining = instrument.soundType === 'sustaining';
  const ranges = [...new Set(instrument.zones.map(z => `${z.velRangeLo}-${z.velRangeHi}`))]
    .map(text => text.split('-').map(Number))
    .sort((a, b) => a[0] - b[0]);
  const chosen = sound.layers.map(index => ranges[index]).filter(Boolean);

  const zones = [];
  const blobs = [];
  let offset = 0;
  chosen.forEach((range, layerIndex) => {
    const inLayer = instrument.zones.filter(z => z.velRangeLo === range[0] && z.velRangeHi === range[1]);
    const kept = thin(inLayer, sound.spacing);
    kept.forEach((zone, index) => {
      const take = zone.roundRobins[0];
      const stream = archive.streamForPath(take.file);
      let frames = stream.frames;
      const args = [];
      let loop = null;
      if (sustaining && take.loop) {
        // Nothing after the loop end is ever heard.
        frames = Math.min(frames, take.loop.endSample + 64);
        loop = [take.loop.startSample / stream.sampleRate, take.loop.endSample / stream.sampleRate];
        args.push('-c:a', 'flac', '-compression_level', '8', '-f', 'flac');
      } else {
        const [low, high] = sound.tail;
        const at = Math.max(0, Math.min(1, (zone.rootNote - 28) / 68));
        const seconds = Math.min(frames / stream.sampleRate, low + (high - low) * at);
        frames = Math.round(seconds * stream.sampleRate);
        const fade = Math.min(1.2, seconds * 0.25);
        args.push('-af', `afade=t=out:st=${(seconds - fade).toFixed(3)}:d=${fade.toFixed(3)}`,
          '-c:a', 'libopus', '-b:a', '96k', '-f', 'ogg');
      }
      const bytesPerFrame = stream.byteLength / stream.frames;
      const pcm = archive.read(stream.id, 0, Math.round(frames * bytesPerFrame));
      const audio = encode(pcm, stream, args);

      const below = kept[index - 1];
      const above = kept[index + 1];
      zones.push({
        root: zone.rootNote,
        // Each note covers the keys nearer to it than to its neighbours.
        lo: below ? Math.floor((below.rootNote + zone.rootNote) / 2) + 1 : 0,
        hi: above ? Math.floor((zone.rootNote + above.rootNote) / 2) : 127,
        // The layers kept share out the whole velocity range between them.
        velLo: layerIndex === 0 ? 1 : chosen[layerIndex][0],
        velHi: layerIndex === chosen.length - 1 ? 127 : chosen[layerIndex + 1][0] - 1,
        peakDb: take.peakDb ?? 0,
        offset, length: audio.length,
        ...(loop ? { loop } : {}),
      });
      blobs.push(audio);
      offset += audio.length;
    });
  });
  archive.close();

  const manifest = Buffer.from(JSON.stringify({
    id: sound.id, name: sound.name, kind: sound.kind,
    type: sustaining ? 'sustaining' : 'decaying',
    zones,
  }));
  const head = Buffer.alloc(4);
  head.writeUInt32LE(manifest.length);
  const plain = Buffer.concat([head, manifest, ...blobs]);

  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const sealed = Buffer.concat([cipher.update(plain), cipher.final()]);
  const out = Buffer.concat([Buffer.from('MTSOUND1'), nonce, cipher.getAuthTag(), sealed]);
  writeFileSync(join(root, 'sounds', `${sound.id}.mtsound`), out);
  total += out.length;
  console.log(`${sound.id.padEnd(9)} ${String(zones.length).padStart(3)} samples  ${(out.length / 1048576).toFixed(1)} MB  ${sound.name}`);
}
console.log(`total ${(total / 1048576).toFixed(1)} MB`);
