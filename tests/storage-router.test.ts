import { describe, expect, it } from 'vitest';
import { looksLikeSave, normalize } from '../src/store/storage';
import { parseHash } from '../src/app/router';

const solve = { puzzleId: 'deduction-001', genre: 'deduction', roast: 'light', date: '2026-12-01', hintsUsed: 0, daily: false };

describe('normalize（保存データの読み込み）', () => {
  it('壊れた解答記録は捨て、正しいものだけ残す', () => {
    const d = normalize({ version: 1, solves: [solve, null, { puzzleId: 1 }, { ...solve, genre: 'chess' }, { ...solve, date: '12/1' }] });
    expect(d.solves).toEqual([solve]);
  });
  it('知らない設定の値は初期値に戻す', () => {
    const d = normalize({ settings: { theme: 'neon', fontScale: 9, sound: true, nanpureMistakeHighlight: 'yes' } });
    expect(d.settings).toEqual({ theme: 'auto', fontScale: 1, nanpureMistakeHighlight: false, sound: true });
    expect(normalize({ settings: 'abc' }).settings.theme).toBe('auto');
  });
  it('旅と既読は文字列の配列だけ受け付ける', () => {
    expect(normalize({ journey: ['paris', 3] }).journey).toEqual([]);
    expect(normalize({ journey: ['paris'], seenCards: ['paris'] }).journey).toEqual(['paris']);
  });
  it('オブジェクトでなければ初期データ', () => {
    for (const raw of [1, 'abc', null, []]) expect(normalize(raw).solves).toEqual([]);
  });
});

describe('looksLikeSave（設定画面の読み込み）', () => {
  it('書き出したデータの形だけ受け付ける', () => {
    expect(looksLikeSave({ version: 1, solves: [] })).toBe(true);
    for (const raw of [{}, 1, 'abc', null, { solves: [] }, { version: 1 }]) expect(looksLikeSave(raw)).toBe(false);
  });
});

describe('parseHash', () => {
  it('ページを読み分ける', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/play/deduction-001')).toEqual({ name: 'play', id: 'deduction-001' });
    expect(parseHash('#/stamps')).toEqual({ name: 'home' }); // スタンプカードのページはトップにまとめた
    expect(parseHash('#/zukan')).toEqual({ name: 'zukan', view: 'top' });
    expect(parseHash('#/zukan/trip')).toEqual({ name: 'zukan', view: 'trip' });
    expect(parseHash('#/zukan/card/paris')).toEqual({ name: 'zukan', view: 'card', id: 'paris' });
  });
  it('知らないページや壊れたエスケープは notfound', () => {
    expect(parseHash('#/zukan/foo')).toEqual({ name: 'notfound' });
    expect(parseHash('#/zukan/card')).toEqual({ name: 'notfound' });
    expect(parseHash('#/play/%E0')).toEqual({ name: 'notfound' });
    expect(parseHash('#/menu')).toEqual({ name: 'notfound' });
  });
});
