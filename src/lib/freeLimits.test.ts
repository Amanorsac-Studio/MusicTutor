import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { FreeSongs, TestStreams } = createRequire(import.meta.url)('../../electron/freeLimits.cjs');
const song = (n: number) => String(n).repeat(20);

describe('songs separated without a key', () => {
  it('allows three, never charges twice for one, and remembers', () => {
    let saved = '';
    const store = { read: () => saved, write: (text: string) => { saved = text; } };
    const songs = new FreeSongs(store);
    [1, 2, 2, 3].forEach(n => { expect(songs.allows(song(n))).toBe(true); songs.count(song(n)); });
    const later = new FreeSongs(store);
    expect(later.left).toBe(0);
    expect(later.allows(song(4))).toBe(false);
    expect(later.allows(song(1))).toBe(true);
  });

  it('starts at three when nothing usable is stored', () => {
    expect(new FreeSongs({ read: () => '{"a":1}', write: () => {} }).left).toBe(3);
    expect(new FreeSongs({ read: () => { throw new Error('none'); }, write: () => {} }).left).toBe(3);
  });
});

describe('test streams', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const set = (licensed = false) => {
    const state = { licensed };
    const onEnd = vi.fn();
    const streamer = { stop: vi.fn() };
    return { state, onEnd, streamer, streams: new TestStreams({ isLicensed: () => state.licensed, onEnd }) };
  };

  it('end at a minute, each shape by its own clock', () => {
    const { streams, streamer, onEnd } = set();
    const second = { stop: vi.fn() };
    streams.started('primary', streamer);
    vi.advanceTimersByTime(30_000);
    streams.started('secondary', second);
    vi.advanceTimersByTime(29_000);
    expect(streamer.stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(streamer.stop).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledWith('primary');
    expect(second.stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(second.stop).toHaveBeenCalledOnce();
  });

  it('leave a licensed stream alone, and one whose key arrives while it is live', () => {
    const { state, streams, streamer } = set(true);
    streams.started('primary', streamer);
    vi.advanceTimersByTime(600_000);
    state.licensed = false;
    streams.started('primary', streamer);
    vi.advanceTimersByTime(30_000);
    state.licensed = true;
    vi.advanceTimersByTime(600_000);
    expect(streamer.stop).not.toHaveBeenCalled();
  });

  it('do not end a new stream on an old stream’s clock', () => {
    const { streams, streamer } = set();
    streams.started('primary', streamer);
    vi.advanceTimersByTime(50_000);
    streams.stopped();
    streams.started('primary', streamer);
    vi.advanceTimersByTime(50_000);
    expect(streamer.stop).not.toHaveBeenCalled();
  });
});
