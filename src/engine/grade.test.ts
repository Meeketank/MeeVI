import { describe, expect, it } from 'vitest';
import { gradeTables, NO_GRADE, isGrade } from './grade';
describe('grade', () => {
  it('neutral grade is identity', () => { const [r] = gradeTables(NO_GRADE); for (let i = 0; i < 256; i += 15) expect(Math.abs(r[i] - i)).toBeLessThanOrEqual(1); expect(isGrade(NO_GRADE)).toBe(false); });
  it('gain on red brightens red only', () => { const [r, g] = gradeTables({ gain: [0.5, 0, 0] }); expect(r[100]).toBeGreaterThan(100); expect(g[100]).toBe(100); });
});
