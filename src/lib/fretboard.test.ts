import { describe, expect, it } from 'vitest';
import { BASS_TUNINGS, likelyPosition, noteDegree, positionsFor } from './fretboard';
import { fretAt, fretCentre, neckGeometry } from './drawFretboard';

const four = BASS_TUNINGS.four;
const five = BASS_TUNINGS.five;

describe('positionsFor', () => {
  it('finds an open string', () => {
    expect(positionsFor(28, four)).toEqual([{ string: 0, fret: 0 }]);
  });

  it('finds every place the same pitch can be played', () => {
    // A1: open A string, or fifth fret of the E string.
    expect(positionsFor(33, four)).toEqual([
      { string: 0, fret: 5 },
      { string: 1, fret: 0 },
    ]);
  });

  it('adds the low B string on a five-string', () => {
    expect(positionsFor(33, five)).toContainEqual({ string: 0, fret: 10 });
  });

  it('returns nothing for a note below the instrument', () => {
    expect(positionsFor(20, four)).toEqual([]);
  });

  it('returns nothing for a note above the frets drawn', () => {
    expect(positionsFor(43 + 13, four)).toEqual([]);
  });
});

describe('likelyPosition', () => {
  it('prefers the lowest fret when there is nothing to go on', () => {
    expect(likelyPosition(positionsFor(33, four), null)).toEqual({ string: 1, fret: 0 });
  });

  it('prefers the position nearest the hand once a note has been played', () => {
    // The hand is at the seventh fret of the E string, so the A is more likely
    // the fifth fret beside it than the open string a long reach away.
    const previous = { string: 0, fret: 7 };
    expect(likelyPosition(positionsFor(33, four), previous)).toEqual({ string: 0, fret: 5 });
  });

  it('says nothing when the note is not on the neck', () => {
    expect(likelyPosition([], null)).toBeNull();
  });
});

describe('noteDegree', () => {
  it('calls the key note the 1', () => {
    expect(noteDegree(36, 0)).toBe('1');
  });

  it('names the fifth and the flat seventh of a bass line', () => {
    expect(noteDegree(43, 0)).toBe('5');
    expect(noteDegree(46, 0)).toBe('♭7');
  });

  it('follows the key', () => {
    // E in the key of A is the 5; in the key of E it is the 1.
    expect(noteDegree(28, 9)).toBe('5');
    expect(noteDegree(28, 4)).toBe('1');
  });

  it('is the same in every octave', () => {
    expect(noteDegree(28, 0)).toBe(noteDegree(40, 0));
  });
});

describe('a longer neck', () => {
  it('finds positions above the twelfth fret once they are shown', () => {
    // G3 is past the twelfth fret of the G string, so it is off a short neck.
    expect(positionsFor(43 + 14, four)).toEqual([]);
    expect(positionsFor(43 + 14, four, 24)).toContainEqual({ string: 3, fret: 14 });
  });

  it('offers more places for the same note as the neck grows', () => {
    expect(positionsFor(45, four, 24).length).toBeGreaterThan(positionsFor(45, four, 12).length);
  });
});

describe('fretAt', () => {
  const box = { width: 1400, height: 336 };
  const options = { strings: 4, frets: 12, showReadout: false };
  const g = neckGeometry(box, 4, false);
  const yOf = (string: number) => g.neckBottom - (g.neckHeight * (string + 0.5)) / 4;
  const xOf = (fret: number) => g.neckLeft + g.neckWidth * fretCentre(fret, 12);

  it('finds every fret of every string where the drawing puts it', () => {
    for (let string = 0; string < 4; string += 1) {
      for (let fret = 1; fret <= 12; fret += 1) {
        expect(fretAt(box, options, xOf(fret), yOf(string))).toEqual({ string, fret });
      }
    }
  });
  it('reads the space behind the nut as the open string', () => {
    expect(fretAt(box, options, g.neckLeft - g.openRoom * 0.4, yOf(2))).toEqual({ string: 2, fret: 0 });
  });
  it('is nothing off the neck', () => {
    expect(fretAt(box, options, xOf(5), g.neckTop - 5)).toBeNull();
    expect(fretAt(box, options, g.neckRight + 5, yOf(0))).toBeNull();
    expect(fretAt({ width: 0, height: 0 }, options, 0, 0)).toBeNull();
  });
});
