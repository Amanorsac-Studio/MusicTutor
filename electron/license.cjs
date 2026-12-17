/**
 * The licence, as the studio's License Integration Standard fixes it.
 *
 * The buyer types the key from My Apps once. The server answers with a proof
 * signed by the studio, and only a proof whose signature checks out against
 * the public key below, for this key on this computer, makes this the full
 * version. Without one it is the free version: see freeLimits.cjs. The
 * server saying 200 is not enough and is never treated as if it were.
 *
 * Nothing here knows about Electron: the folder, the encryption, the network
 * and the clock are handed in, so all of it can be tested.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SERVER = 'https://amanorsac.studio';
const PRODUCT_PAGE = `${SERVER}/musictutor`;

/**
 * The first block of every MusicTutor key: the app id's first four letters.
 * The signed proof does not say which product it is for, so this is what keeps
 * a key bought for another of the studio's apps from opening this one.
 */
const KEY_PREFIX = 'MUSI';

/** The studio's public key: a raw P-256 point, 0x04 then X then Y. The same in every product. */
const STUDIO_KEY = Buffer.from([
  0x04, 0xcd, 0xa5, 0x7d, 0x1c, 0xc8, 0xa6, 0xe2, 0x71, 0xd5, 0x48, 0x49,
  0xce, 0x55, 0xd5, 0x03, 0x77, 0x56, 0x66, 0x90, 0xfd, 0xb6, 0x95, 0x45,
  0xa4, 0x1a, 0x92, 0xc4, 0x77, 0xda, 0xcb, 0x00, 0x0d, 0x2c, 0x06, 0x0b,
  0xa8, 0x3f, 0xbd, 0x9b, 0x70, 0x85, 0xaf, 0xff, 0xc0, 0x42, 0xd4, 0x00,
  0x7e, 0x5b, 0x96, 0xfe, 0x68, 0xff, 0xec, 0x91, 0x11, 0xf6, 0x21, 0x00,
  0x79, 0xfc, 0x43, 0x59, 0x52,
]);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How far back the clock may sit before the proof's own date. */
const CLOCK_SLACK = 48 * HOUR;
/** Say "connect soon" only when there is little time left to do it in. */
const CONNECT_NOTICE = 10 * DAY;

const UNREACHABLE = 'The licence server could not be reached. Check your internet connection and try again.';
const UNVERIFIED = 'The licence could not be verified. Please write to hello@amanorsac.studio.';

const normaliseKey = key => String(key ?? '').trim().toUpperCase();

const publicKeyFrom = raw => crypto.createPublicKey({
  format: 'jwk',
  key: {
    kty: 'EC',
    crv: 'P-256',
    x: raw.subarray(1, 33).toString('base64url'),
    y: raw.subarray(33, 65).toString('base64url'),
  },
});

/**
 * The proof's contents, or null if the studio did not sign them.
 * The signature is checked over the bytes as they arrived, before anything in
 * them is read.
 */
function verifyProof(proof, rawKey = STUDIO_KEY) {
  try {
    const text = String(proof ?? '');
    const dot = text.indexOf('.');
    if (dot < 1) return null;
    const body = Buffer.from(text.slice(0, dot), 'base64url');
    const signature = Buffer.from(text.slice(dot + 1), 'base64url');
    if (signature.length !== 64) return null;
    const genuine = crypto.verify('sha256', body, { key: publicKeyFrom(rawKey), dsaEncoding: 'ieee-p1363' }, signature);
    if (!genuine) return null;
    const claims = JSON.parse(body.toString('utf8'));
    if (![claims.issuedAt, claims.expiresAt, claims.graceUntil].every(Number.isFinite)) return null;
    return claims;
  } catch {
    return null;
  }
}

class LicenseClient {
  /**
   * @param options.folder   where the three files live
   * @param options.vault    { encrypt(text) → Buffer, decrypt(Buffer) → text }, the system key store
   * @param options.request  fetch
   * @param options.label    this computer's name, shown to the buyer in My Apps
   */
  constructor({ folder, vault, request, label, server = SERVER, studioKey = STUDIO_KEY, now = () => Date.now(), onChange = () => {} }) {
    Object.assign(this, { folder, vault, request, server, studioKey, now, onChange });
    this.label = String(label ?? '').slice(0, 120);
    this.key = '';
    this.claims = null;
    this.message = '';
    this.ended = false;
    this.checking = false;
    // One conversation with the server at a time, so a heartbeat already on
    // its way can never put back a licence that was just deactivated.
    this.queue = Promise.resolve();
  }

  file(name) { return path.join(this.folder, name); }

  readSecret(name) {
    let sealed;
    try { sealed = fs.readFileSync(this.file(name)); } catch { return ''; }
    try { return this.vault.decrypt(sealed); } catch {
      // Made on another computer or under another login. It is no use here.
      this.remove(name);
      return '';
    }
  }

  writeSecret(name, value) {
    const partial = `${this.file(name)}.part`;
    fs.mkdirSync(this.folder, { recursive: true });
    fs.writeFileSync(partial, this.vault.encrypt(value));
    fs.renameSync(partial, this.file(name));
  }

  remove(name) { try { fs.rmSync(this.file(name), { force: true }); } catch { /* not there */ } }

  /** A random name for this computer, made once. Nothing about the machine or its owner. */
  loadDeviceId() {
    try {
      const saved = fs.readFileSync(this.file('device.id'), 'utf8').trim();
      if (saved.length >= 16 && saved.length <= 128) return saved;
    } catch { /* first run */ }
    const made = crypto.randomUUID();
    try {
      fs.mkdirSync(this.folder, { recursive: true });
      fs.writeFileSync(this.file('device.id'), made);
    } catch { /* kept for this run */ }
    return made;
  }

  /** Genuine is not enough: it has to be for this computer, this key, and now. */
  covers(claims, key) {
    const now = this.now();
    return Boolean(claims)
      && claims.deviceKey === this.deviceId
      && normaliseKey(claims.licenseKey) === key
      && key.startsWith(`${KEY_PREFIX}-`)
      && now <= claims.graceUntil
      && now >= claims.issuedAt - CLOCK_SLACK;
  }

  isLicensed() { return this.covers(this.claims, this.key); }

  /** Read what is stored. A proof that still holds opens the app with no network at all. */
  load() {
    this.deviceId = this.loadDeviceId();
    this.key = normaliseKey(this.readSecret('license-key.dat'));
    const claims = verifyProof(this.readSecret('license-proof.dat'), this.studioKey);
    if (this.covers(claims, this.key)) this.claims = claims;
    else this.dropProof();
  }

  dropProof() {
    this.claims = null;
    this.remove('license-proof.dat');
  }

  forget() {
    this.dropProof();
    this.remove('license-key.dat');
    this.key = '';
    this.message = '';
    this.ended = false;
  }

  /** What the window is told. Never the key itself. */
  status() {
    const licensed = this.isLicensed();
    const base = {
      state: licensed ? 'licensed' : 'free',
      hasKey: Boolean(this.key),
      checking: this.checking,
      message: licensed ? '' : this.message,
      ended: !licensed && this.ended,
      productPage: PRODUCT_PAGE,
    };
    if (!licensed) return base;
    const { expiresAt, graceUntil, licenseEndsAt, licenseKind } = this.claims;
    if (Number.isFinite(licenseEndsAt)) {
      base.term = {
        kind: licenseKind === 'trial' ? 'trial' : 'beta',
        daysLeft: Math.max(1, Math.ceil((licenseEndsAt - this.now()) / DAY)),
      };
    } else if (this.now() > expiresAt && graceUntil - this.now() <= CONNECT_NOTICE) {
      base.connectBy = graceUntil;
    }
    return base;
  }

  changed() { this.onChange(this.status()); }

  /** Open from what is stored, then check with the server without holding anything up. */
  start() {
    this.load();
    if (this.key) void this.heartbeat();
    const hourly = setInterval(() => { void this.heartbeat(); }, HOUR);
    const watch = setInterval(() => this.checkClock(), 60 * 1000);
    hourly.unref?.();
    watch.unref?.();
  }

  /** The thirty days can run out while the app is open. */
  checkClock() {
    if (!this.claims || this.isLicensed()) return;
    if (this.now() > this.claims.graceUntil) {
      this.dropProof();
      this.message = 'MusicTutor has not been able to check its licence for a while. Connect to the internet to go back to the full version.';
    } else {
      this.message = 'The date on this computer looks wrong. Set it right and try again.';
    }
    this.changed();
  }

  heartbeat() {
    // An ended trial is over until the person asks again, having bought it.
    if (!this.key || this.ended) return Promise.resolve(this.status());
    return this.enqueue(() => (this.key ? this.contact(this.key) : undefined));
  }

  /** The key the person typed, or with nothing typed, the one already stored. */
  activate(typed) {
    const key = normaliseKey(typed) || this.key;
    return this.enqueue(async () => {
      if (!key) { this.message = 'Type your licence key.'; return; }
      if (!/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(key)) {
        this.message = `That does not look like a licence key. It should read like ${KEY_PREFIX}-XXXX-XXXX-XXXX.`;
        return;
      }
      if (!key.startsWith(`${KEY_PREFIX}-`)) {
        this.message = `That key is for a different Amanorsac app. A MusicTutor key starts with ${KEY_PREFIX}.`;
        return;
      }
      await this.contact(key);
    });
  }

  enqueue(work) {
    const turn = this.queue.then(async () => {
      this.checking = true;
      this.changed();
      try { await work(); } catch { this.message = UNREACHABLE; } finally { this.checking = false; }
      this.changed();
      return this.status();
    });
    this.queue = turn.catch(() => {});
    return turn;
  }

  async post(route, body) {
    const response = await this.request(`${this.server}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    let answer = {};
    try { answer = await response.json(); } catch { /* an error page, not an answer */ }
    return { ok: response.ok, status: response.status, answer: answer && typeof answer === 'object' ? answer : {} };
  }

  async contact(key) {
    let reply;
    try {
      reply = await this.post('/licenses/activate', { licenseKey: key, deviceKey: this.deviceId, deviceLabel: this.label });
    } catch {
      this.message = UNREACHABLE;
      return;
    }

    if (reply.ok) {
      const claims = verifyProof(reply.answer.proof, this.studioKey);
      if (!this.covers(claims, key)) { this.message = UNVERIFIED; return; }
      this.key = key;
      this.claims = claims;
      this.message = '';
      this.ended = false;
      try {
        this.writeSecret('license-key.dat', key);
        this.writeSecret('license-proof.dat', reply.answer.proof);
      } catch { /* licensed for this run; asked again next time */ }
      return;
    }

    this.refused(key, reply.answer);
  }

  /** Why not, in words. Only an ended licence takes away a proof already held. */
  refused(key, answer) {
    const said = typeof answer.message === 'string' ? answer.message.slice(0, 400) : '';
    switch (answer.error) {
      case 'license_expired':
      case 'trial_used_on_device':
        this.message = said || 'This licence has ended. Buy MusicTutor to keep using it.';
        // Only when it is our own key that ended, not another one being tried.
        if (!this.isLicensed() || key === this.key) {
          this.dropProof();
          this.ended = true;
          // Buying turns the same key into the full licence, so keep it to try again.
          this.key = key;
          try { this.writeSecret('license-key.dat', key); } catch { /* typed again next time */ }
        }
        return;
      case 'no_such_license':
        this.message = 'That key was not recognised. Check it against My Apps on amanorsac.studio.';
        return;
      case 'device_limit_reached': {
        const names = (Array.isArray(answer.devices) ? answer.devices : [])
          .map(device => String(device?.device_name ?? '').slice(0, 120)).filter(Boolean);
        this.message = `This key is already in use on ${names.length ? names.join(' and ') : 'all the computers it allows'}. `
          + 'Remove one in My Apps on amanorsac.studio, or deactivate MusicTutor on that computer.';
        return;
      }
      case 'upstream_error':
      case 'licensing_unavailable':
        this.message = said || UNREACHABLE;
        return;
      default:
        this.message = 'The licence could not be checked just now. Try again in a little while.';
    }
  }

  /** Give this computer's place back, so the key can be used on another. */
  deactivate() {
    let ok = false;
    return this.enqueue(async () => {
      const reply = await this.post('/licenses/deactivate', { licenseKey: this.key, deviceKey: this.deviceId });
      ok = reply.ok || reply.answer.error === 'no_such_license';
      if (ok) this.forget();
    }).then(status => ({ ok, status }));
  }
}

module.exports = { LicenseClient, verifyProof, normaliseKey, STUDIO_KEY, SERVER, KEY_PREFIX };
