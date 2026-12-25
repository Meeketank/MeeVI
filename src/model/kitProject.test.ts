import { describe, it, expect } from 'vitest';
import { readBusiness } from './kit';
import { kitProject } from './kitProject';
import { duration } from './ops';
describe('kitProject', () => {
  it('lays one text beat per line in the business colour', () => {
    const k = readBusiness('I run a bakery in Pune'), p = kitProject(k);
    expect(p.bg).toBe(k.palette.primary); expect(p.clips.length).toBe(k.promo.length); expect(duration(p)).toBeCloseTo(k.promo.length * 2.4);
  });
});
