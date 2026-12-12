import { describe, it, expect } from 'vitest';
import { seededId } from '../src/puzzles/seeded';

describe('seededId', () => {
  it('keeps the existing id formats', () => {
    const n = seededId('nanpure');
    expect(n.make('light', 123)).toBe('nanpure-light-123');
    expect(n.parse('nanpure-dark-98765')).toEqual({ roast: 'dark', seed: 98765 });
    expect(n.parse('nanpure-hard-1')).toBeNull();
    expect(n.parse('masked-m-light-1')).toBeNull();
    expect(n.no(98765)).toBe('No.8765');
    expect(n.no(7)).toBe('No.0007');
  });
  it('round-trips masked ids and wraps seeds to unsigned', () => {
    const m = seededId('masked-m');
    expect(m.make('medium', 42)).toBe('masked-m-medium-42');
    expect(m.parse(m.make('medium', 42))).toEqual({ roast: 'medium', seed: 42 });
    expect(m.make('dark', -1)).toBe('masked-m-dark-4294967295');
  });
});
