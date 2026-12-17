/**
 * What MusicTutor does without a licence key.
 *
 * Nearly everything works. A recording or a stream runs for a minute and
 * carries the MusicTutor mark, three songs can be separated, and one sound
 * plays at a time. The two limits kept here are the ones this process carries
 * out itself; the window keeps the others.
 */

const FREE_SECONDS = 60;
const FREE_SONGS = 3;

/** The songs separated for free, by fingerprint, so opening one again never counts twice. */
class FreeSongs {
  /** @param store { read() → text, write(text) }, sealed by the caller */
  constructor(store) {
    this.store = store;
    let saved = [];
    try { saved = JSON.parse(store.read()); } catch { /* none yet */ }
    this.ids = Array.isArray(saved) ? saved.filter(id => /^[0-9a-f]{20}$/.test(id)) : [];
  }

  get left() { return Math.max(0, FREE_SONGS - this.ids.length); }

  allows(id) { return this.left > 0 || this.ids.includes(id); }

  /** Only once a song has really been separated: a failure or a cancel costs nothing. */
  count(id) {
    if (this.ids.includes(id)) return;
    this.ids.push(id);
    try { this.store.write(JSON.stringify(this.ids)); } catch { /* remembered for this run */ }
  }
}

/** Ends test streams after their minute. A key entered meanwhile lets the stream run on. */
class TestStreams {
  constructor({ isLicensed, onEnd, seconds = FREE_SECONDS }) {
    Object.assign(this, { isLicensed, onEnd, seconds });
    this.timers = new Map();
  }

  started(output, streamer) {
    this.stopped(output);
    if (this.isLicensed()) return;
    this.timers.set(output, setTimeout(() => {
      this.timers.delete(output);
      if (this.isLicensed()) return;
      streamer.stop();
      this.onEnd(output);
    }, this.seconds * 1000));
  }

  /** One output, or with none named, all of them. */
  stopped(output) {
    for (const [name, timer] of [...this.timers]) {
      if (output && name !== output) continue;
      clearTimeout(timer);
      this.timers.delete(name);
    }
  }
}

module.exports = { FreeSongs, TestStreams, FREE_SECONDS, FREE_SONGS };
