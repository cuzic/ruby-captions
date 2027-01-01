import {describe, expect, it} from 'vitest';
import {rows} from '../lib/player';

describe('rows: a line for a watch in up to three', () => {
  it('cuts at spaces', () => expect(rows("So please excuse me if my English isn't good.", 3)).toEqual(['So please', 'excuse me if my', "English isn't good."]));
  it('one row', () => expect(rows('Ah.', 1)).toEqual(['Ah.']));
  it('by characters without spaces', () => expect(rows('今日はとても良い天気ですね', 2)).toEqual(['今日はとても', '良い天気ですね']));
});
