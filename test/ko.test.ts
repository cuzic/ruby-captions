import {describe, expect, it} from 'vitest';
import {koKana} from '../lib/ko';

const kana = (w: string, small = false) => koKana(w, small).map(x => x.kana).join('');

describe('koKana', () => {
  it.each([
    ['안녕하세요', 'アンニョンハセヨ'], ['감사합니다', 'カムサハムニダ'], ['고맙습니다', 'コマプスムニダ'], ['한국어', 'ハングゴ'],
    ['학교', 'ハッキョ'], ['좋아요', 'チョアヨ'], ['맛있어요', 'マシッソヨ'], ['떡볶이', 'トッポッキ'], ['신라', 'シルラ'],
    ['국립', 'クンニプ'], ['엄마', 'オンマ'], ['사랑해', 'サランヘ'], ['괜찮아', 'クェンチャナ'], ['뭐', 'ムォ'], ['의사', 'ウィサ'],
    ['읽어', 'イルゴ'], ['앉아', 'アンジャ'], ['없어요', 'オプソヨ'], ['몰라요', 'モルラヨ'], ['있다', 'イッタ'], ['축하', 'チュカ'],
    ['같이', 'カッチ'], ['설날', 'ソルラル'], ['닭', 'タク'], ['읽고', 'イルコ'], ['화장실', 'ファジャンシル'], ['돼요', 'トェヨ'],
    ['부산', 'プサン'], ['아빠', 'アッパ'], ['김치', 'キムチ'], ['좋다', 'チョッタ'],
  ])('%s → %s', (w, k) => expect(kana(w)).toBe(k));

  it('small finals', () => {
    expect(kana('한국', true)).toBe('ハングㇰ');
    expect(kana('밥', true)).toBe('パㇷ゚');
    expect(kana('말', true)).toBe('マㇽ');
  });

  it('marks tense and aspirated onsets as said', () => {
    expect(koKana('학교').map(x => x.cls)).toEqual(['', 'kt']); // [학꾜]
    expect(koKana('입학').map(x => x.cls)).toEqual(['', 'ka']); // [이팍]
    expect(koKana('아빠').map(x => x.cls)).toEqual(['', 'kt']);
  });
});
