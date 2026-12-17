import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

// The licence lives in the desktop shell as CommonJS. These run it against a
// stand-in server with a signing key made here, never the studio's.
const { LicenseClient, verifyProof, STUDIO_KEY, SERVER } = createRequire(import.meta.url)('../../electron/license.cjs');

const KEY = 'MUSI-610E-6070-3493';
const DAY = 86400000;
const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = pair.publicKey.export({ format: 'jwk' });
const testKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]);

const sign = (claims: object) => {
  const body = Buffer.from(JSON.stringify(claims));
  return `${body.toString('base64url')}.${crypto.sign('sha256', body, { key: pair.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};

let folder = '';
let clock = 0;
let calls: Array<{ url: string; body: any }> = [];
let answer: (body: any, url: string) => { status: number; json: unknown } | Promise<{ status: number; json: unknown }>;

const vault = {
  encrypt: (text: string) => Buffer.from(`sealed:${Buffer.from(text).toString('hex')}`),
  decrypt: (sealed: Buffer) => {
    const text = sealed.toString();
    if (!text.startsWith('sealed:')) throw new Error('not ours');
    return Buffer.from(text.slice(7), 'hex').toString();
  },
};

const claimsFor = (body: any, extra: object = {}) => ({
  deviceKey: body.deviceKey, licenseKey: body.licenseKey,
  issuedAt: clock, expiresAt: clock + 2 * DAY, graceUntil: clock + 30 * DAY, ...extra,
});
const grant = (body: any) => ({ status: 200, json: { proof: sign(claimsFor(body)) } });
const offline = () => { throw new Error('no network'); };

const open = () => {
  const client = new LicenseClient({
    folder, vault, label: 'STUDIO-PC', studioKey: testKey, now: () => clock,
    request: async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      const { status, json } = await answer(body, url);
      return { ok: status >= 200 && status < 300, status, json: async () => json };
    },
  });
  client.load();
  return client;
};
const has = (name: string) => fs.existsSync(path.join(folder, name));

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'licence-'));
  clock = Date.parse('2026-12-17T12:00:00Z');
  calls = [];
  answer = grant;
});

describe('licence', () => {
  it('carries the studio key and the live server', () => {
    expect(SERVER).toBe('https://amanorsac.studio');
    expect(crypto.createHash('sha256').update(STUDIO_KEY).digest('hex')).toBe(crypto.createHash('sha256').update(Buffer.from(
      '04cda57d1cc8a6e271d54849ce55d50377566690fdb69545a41a92c477dacb000d2c060ba83fbd9b7085afffc042d4007e5b96fe68ffec9111f6210079fc435952', 'hex')).digest('hex'));
  });

  it('is the free version on a new computer, with a device id that is kept', () => {
    const client = open();
    expect(client.status()).toMatchObject({ state: 'free', hasKey: false });
    expect(client.deviceId.length).toBeGreaterThanOrEqual(16);
    expect(open().deviceId).toBe(client.deviceId);
  });

  it('opens with a key typed in lower case with spaces round it, and stores it sealed', async () => {
    const client = open();
    expect(await client.activate(`  ${KEY.toLowerCase()} `)).toMatchObject({ state: 'licensed' });
    expect(calls[0]).toMatchObject({
      url: 'https://amanorsac.studio/licenses/activate',
      body: { licenseKey: KEY, deviceKey: client.deviceId, deviceLabel: 'STUDIO-PC' },
    });
    expect(fs.readFileSync(path.join(folder, 'license-key.dat'), 'utf8')).not.toContain(KEY);
    expect(JSON.stringify(client.status())).not.toContain(KEY);
  });

  it('opens again offline for thirty days, and not after', async () => {
    await open().activate(KEY);
    answer = offline;
    clock += 29 * DAY;
    expect(open().status()).toMatchObject({ state: 'licensed', connectBy: expect.any(Number) });
    clock += 2 * DAY;
    const late = open();
    expect(late.status()).toMatchObject({ state: 'free', hasKey: true });
    expect(has('license-proof.dat')).toBe(false);
    answer = grant;
    expect(await late.heartbeat()).toMatchObject({ state: 'licensed' });
  });

  it('goes back to free when the thirty days run out while it is open', async () => {
    const client = open();
    await client.activate(KEY);
    clock += 31 * DAY;
    client.checkClock();
    expect(client.status()).toMatchObject({ state: 'free', hasKey: true, message: expect.stringContaining('internet') });
  });

  it('does not open with the clock turned back past the proof', async () => {
    await open().activate(KEY);
    clock -= 3 * DAY;
    expect(open().status().state).toBe('free');
  });

  it('does not believe a 200 without a genuine proof', async () => {
    const forged = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const bad: Array<(body: any) => unknown> = [
      () => ({}),
      () => ({ proof: 'abc.def' }),
      body => {
        const bytes = Buffer.from(JSON.stringify(claimsFor(body)));
        return { proof: `${bytes.toString('base64url')}.${crypto.sign('sha256', bytes, { key: forged.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}` };
      },
      body => ({ proof: sign(claimsFor(body, { deviceKey: 'another-computer-entirely' })) }),
      body => ({ proof: sign(claimsFor(body, { licenseKey: 'MUSI-0000-0000-0000' })) }),
    ];
    for (const make of bad) {
      answer = body => ({ status: 200, json: make(body) });
      const client = open();
      expect(await client.activate(KEY)).toMatchObject({ state: 'free', message: expect.stringContaining('could not be verified') });
      expect(has('license-key.dat') || has('license-proof.dat')).toBe(false);
    }
  });

  it('refuses a signature in the wrong form, and a proof altered after signing', () => {
    const body = Buffer.from(JSON.stringify(claimsFor({ deviceKey: 'd', licenseKey: KEY })));
    const der = crypto.sign('sha256', body, pair.privateKey).toString('base64url');
    expect(verifyProof(`${body.toString('base64url')}.${der}`, testKey)).toBeNull();
    const good = sign(claimsFor({ deviceKey: 'd', licenseKey: KEY }));
    expect(verifyProof(good, testKey)).not.toBeNull();
    const altered = Buffer.from(body.toString().replace('"d"', '"e"')).toString('base64url');
    expect(verifyProof(`${altered}.${good.split('.')[1]}`, testKey)).toBeNull();
    expect(verifyProof(good)).toBeNull();
  });

  it('never sends another app’s key, or something that is not a key', async () => {
    const client = open();
    expect((await client.activate('SECO-610E-6070-3493')).message).toContain('different Amanorsac app');
    expect((await client.activate('hello')).message).toContain('does not look like');
    expect(calls).toHaveLength(0);
  });

  it('says why a key was refused, and stores nothing', async () => {
    const client = open();
    answer = () => ({ status: 404, json: { error: 'no_such_license' } });
    expect((await client.activate(KEY)).message).toContain('not recognised');
    answer = () => ({ status: 409, json: { error: 'device_limit_reached', devices: [{ device_name: 'STUDIO-PC' }, { device_name: 'LAPTOP' }] } });
    expect((await client.activate(KEY)).message).toContain('STUDIO-PC and LAPTOP');
    answer = () => ({ status: 418, json: { error: 'a_word_from_the_future' } });
    expect((await client.activate(KEY)).message).not.toMatch(/418|future/);
    answer = offline;
    expect((await client.activate(KEY)).message).toContain('internet');
    expect(has('license-key.dat')).toBe(false);
  });

  it('keeps a good licence through every failed heartbeat', async () => {
    const client = open();
    await client.activate(KEY);
    for (const bad of [offline, () => ({ status: 502, json: {} }), () => ({ status: 404, json: { error: 'no_such_license' } }), () => ({ status: 200, json: { proof: 'x.y' } })]) {
      answer = bad;
      expect((await client.heartbeat()).state).toBe('licensed');
      expect(has('license-proof.dat')).toBe(true);
    }
  });

  it('counts a trial down, ends it when the server says so, and reopens once bought', async () => {
    answer = body => ({ status: 200, json: { proof: sign(claimsFor(body, { licenseEndsAt: clock + 4.5 * DAY, graceUntil: clock + 4.5 * DAY, licenseKind: 'trial' })) } });
    const client = open();
    expect(await client.activate(KEY)).toMatchObject({ state: 'licensed', term: { kind: 'trial', daysLeft: 5 } });
    answer = () => ({ status: 403, json: { error: 'license_expired', trial: true, message: 'Your trial ended.' } });
    expect(await client.heartbeat()).toMatchObject({ state: 'free', ended: true, message: 'Your trial ended.' });
    const asked = calls.length;
    await client.heartbeat();
    expect(calls).toHaveLength(asked);
    answer = grant;
    expect((await client.activate('')).state).toBe('licensed');
  });

  it('gives the seat back, and keeps the licence when that did not go through', async () => {
    const client = open();
    await client.activate(KEY);
    answer = offline;
    expect(await client.deactivate()).toMatchObject({ ok: false, status: { state: 'licensed' } });
    answer = () => ({ status: 200, json: { ok: true } });
    expect(await client.deactivate()).toMatchObject({ ok: true, status: { state: 'free', hasKey: false } });
    expect(has('license-key.dat') || has('license-proof.dat')).toBe(false);
  });

  it('is not brought back by a heartbeat that was under way when it was deactivated', async () => {
    const client = open();
    await client.activate(KEY);
    answer = async (body, url) => {
      await new Promise(resolve => setTimeout(resolve, 5));
      return url.endsWith('deactivate') ? { status: 200, json: { ok: true } } : grant(body);
    };
    const beat = client.heartbeat();
    const gone = client.deactivate();
    const after = client.heartbeat();
    await Promise.all([beat, gone, after]);
    expect(client.status()).toMatchObject({ state: 'free', hasKey: false });
  });

  it('quietly asks again when the stored files came from another computer', async () => {
    await open().activate(KEY);
    fs.writeFileSync(path.join(folder, 'license-key.dat'), 'somebody else');
    fs.writeFileSync(path.join(folder, 'license-proof.dat'), 'somebody else');
    expect(open().status()).toMatchObject({ state: 'free', hasKey: false, message: '' });
    expect(has('license-key.dat')).toBe(false);
  });
});
