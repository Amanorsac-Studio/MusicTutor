import { describe, expect, it } from 'vitest';
import { LEAD_IN, WINDOW_SAMPLES, WINDOW_STEP, markMelody, notesAt, notesBetween, tidyNotes, usedRange, windowAudio, type RollNote } from './transcribe';

const note = (start: number, end: number, midi: number, velocity = 0.6): RollNote =>
  ({ start, end, midi, velocity, melody: false });

describe('tidyNotes', () => {
  it('keeps real notes', () => {
    expect(tidyNotes([{ start: 0, end: 0.5, midi: 60, velocity: 0.5 }])).toHaveLength(1);
  });

  it('drops blips too short to be a played note', () => {
    expect(tidyNotes([{ start: 0, end: 0.03, midi: 60, velocity: 0.8 }])).toHaveLength(0);
  });

  it('drops faint ghosts', () => {
    expect(tidyNotes([{ start: 0, end: 0.5, midi: 72, velocity: 0.05 }])).toHaveLength(0);
  });

  it('drops anything off the piano', () => {
    expect(tidyNotes([
      { start: 0, end: 0.5, midi: 10, velocity: 0.8 },
      { start: 0, end: 0.5, midi: 120, velocity: 0.8 },
    ])).toHaveLength(0);
  });

  it('sorts by time, which everything downstream relies on', () => {
    const tidy = tidyNotes([
      { start: 2, end: 2.5, midi: 60, velocity: 0.5 },
      { start: 1, end: 1.5, midi: 64, velocity: 0.5 },
    ]);
    expect(tidy.map(n => n.start)).toEqual([1, 2]);
  });

  it('rounds a bent pitch to the key it belongs on', () => {
    expect(tidyNotes([{ start: 0, end: 0.5, midi: 60.4, velocity: 0.5 }])[0].midi).toBe(60);
  });
});

describe('joinFragments', () => {
  it('joins the stub of an attack to the note it belongs to', () => {
    const joined = tidyNotes([
      { start: 1, end: 1.06, midi: 36, velocity: 0.4 },
      { start: 1.07, end: 1.5, midi: 36, velocity: 0.7 },
    ]);
    expect(joined).toHaveLength(1);
    expect(joined[0]).toMatchObject({ start: 1, end: 1.5, velocity: 0.7 });
  });

  it('leaves the same key played twice as two notes', () => {
    expect(tidyNotes([
      { start: 1, end: 1.45, midi: 36, velocity: 0.6 },
      { start: 1.46, end: 1.9, midi: 36, velocity: 0.6 },
    ])).toHaveLength(2);
  });

  it('never joins across different keys', () => {
    expect(tidyNotes([
      { start: 1, end: 1.1, midi: 36, velocity: 0.6 },
      { start: 1.1, end: 1.5, midi: 37, velocity: 0.6 },
    ])).toHaveLength(2);
  });
});

describe('dropGhosts', () => {
  it('drops a faint octave struck with a loud note', () => {
    const kept = tidyNotes([
      { start: 1, end: 2, midi: 48, velocity: 0.9 },
      { start: 1.01, end: 1.4, midi: 60, velocity: 0.2 },
    ]);
    expect(kept.map(n => n.midi)).toEqual([48]);
  });

  it('keeps an octave that was really played', () => {
    expect(tidyNotes([
      { start: 1, end: 2, midi: 48, velocity: 0.8 },
      { start: 1, end: 2, midi: 60, velocity: 0.7 },
    ])).toHaveLength(2);
  });

  it('keeps a quiet note that is not an overtone of anything', () => {
    expect(tidyNotes([
      { start: 1, end: 2, midi: 48, velocity: 0.9 },
      { start: 1, end: 2, midi: 63, velocity: 0.2 },
    ])).toHaveLength(2);
  });

  it('keeps a quiet octave that arrives later, as a tune would', () => {
    expect(tidyNotes([
      { start: 1, end: 3, midi: 48, velocity: 0.9 },
      { start: 1.5, end: 2, midi: 60, velocity: 0.2 },
    ])).toHaveLength(2);
  });
});

describe('markMelody', () => {
  it('marks the top note of a chord as the tune', () => {
    const marked = markMelody([note(0, 1, 60), note(0, 1, 64), note(0, 1, 72)]);
    expect(marked.find(n => n.midi === 72)?.melody).toBe(true);
    expect(marked.find(n => n.midi === 64)?.melody).toBe(false);
    expect(marked.find(n => n.midi === 60)?.melody).toBe(false);
  });

  it('follows a tune moving over a held chord', () => {
    const marked = markMelody([
      note(0, 4, 48), note(0, 4, 55),
      note(0, 1, 72), note(1, 2, 74), note(2, 3, 76),
    ]);
    expect(marked.filter(n => n.melody).map(n => n.midi)).toEqual([72, 74, 76]);
  });

  it('does not call a bass line the melody, even when nothing is above it', () => {
    expect(markMelody([note(0, 1, 40)])[0].melody).toBe(false);
  });

  it('lets a lower note be the tune once the higher one has ended', () => {
    const marked = markMelody([note(0, 1, 76), note(1.5, 2.5, 67)]);
    expect(marked.every(n => n.melody)).toBe(true);
  });
});

describe('notesAt', () => {
  const notes = [note(0, 1, 60), note(0.5, 2, 64), note(3, 4, 67)];

  it('finds what is sounding at a moment', () => {
    expect(notesAt(notes, 0.75).map(n => n.midi)).toEqual([60, 64]);
  });

  it('lets go of a note the moment it ends', () => {
    expect(notesAt(notes, 1).map(n => n.midi)).toEqual([64]);
  });

  it('finds nothing in a gap', () => {
    expect(notesAt(notes, 2.5)).toEqual([]);
  });
});

describe('notesBetween', () => {
  const notes = [note(0, 1, 60), note(2, 3, 64), note(5, 6, 67)];

  it('returns the notes on screen', () => {
    expect(notesBetween(notes, 1.5, 4).map(n => n.midi)).toEqual([64]);
  });

  it('includes a note that started before the window but is still sounding', () => {
    expect(notesBetween(notes, 0.5, 1.5).map(n => n.midi)).toEqual([60]);
  });
});

describe('usedRange', () => {
  it('covers the notes with a little room', () => {
    const range = usedRange([note(0, 1, 40), note(0, 1, 80)]);
    expect(range.low).toBeLessThanOrEqual(40);
    expect(range.high).toBeGreaterThanOrEqual(80);
  });

  it('opens a narrow tune out to at least two octaves', () => {
    const range = usedRange([note(0, 1, 60), note(1, 2, 62)]);
    expect(range.high - range.low).toBeGreaterThanOrEqual(24);
  });

  it('stays on the piano', () => {
    const range = usedRange([note(0, 1, 21), note(0, 1, 108)]);
    expect(range.low).toBeGreaterThanOrEqual(21);
    expect(range.high).toBeLessThanOrEqual(108);
  });

  it('gives a sensible middle range when there is nothing yet', () => {
    expect(usedRange([])).toEqual({ low: 48, high: 84 });
  });
});

describe('windowAudio', () => {
  // What the network's own library produces: silence first, then a window every step, padded at the end.
  const reference = (audio: Float32Array) => {
    const signal = new Float32Array(LEAD_IN + audio.length); signal.set(audio, LEAD_IN);
    const out: number[][] = [];
    let start = 0;
    for (; start + WINDOW_SAMPLES <= signal.length; start += WINDOW_STEP) out.push([...signal.subarray(start, start + WINDOW_SAMPLES)]);
    for (; start < signal.length; start += WINDOW_STEP) {
      const row = new Array(WINDOW_SAMPLES).fill(0);
      signal.subarray(start).forEach((v, i) => { row[i] = v; });
      out.push(row);
    }
    return out;
  };
  it.each([1, 5000, 40004, 40005, 100000, 608580, 642628])('matches the library window for window at %i samples', length => {
    const audio = Float32Array.from({ length }, (_, i) => ((i * 7919) % 2001) / 1000 - 1);
    const { data, count } = windowAudio(audio);
    const want = reference(audio);
    expect(count).toBe(want.length);
    for (let n = 0; n < count; n += 1) {
      const row = data.subarray(n * WINDOW_SAMPLES, (n + 1) * WINDOW_SAMPLES);
      for (const i of [0, 1, LEAD_IN - 1, LEAD_IN, 20000, WINDOW_SAMPLES - 2, WINDOW_SAMPLES - 1]) expect(row[i]).toBeCloseTo(want[n][i], 6);
    }
  });
  it('makes seventeen windows of a song the graphics card could not join', () => {
    expect(windowAudio(new Float32Array(608580)).count).toBe(17);
  });
});
