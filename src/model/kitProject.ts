import type { Kit } from './kit';
import { newProject } from './ops';
import { txt } from './templates';
import type { Project } from './types';

/** A short vertical promo: one line per beat on the business colour, closing line in the accent colour. Photos are added by the owner. */
export function kitProject(k: Kit): Project {
  let p: Project = { ...newProject(`${k.name} promo`, '9:16'), bg: k.palette.primary };
  const beat = 2.4;
  k.promo.forEach((line, i) => {
    const last = i === k.promo.length - 1;
    p = txt(p, line, i * beat, beat, { size: i === 0 ? 0.1 : 0.07, color: last ? k.palette.accent : '#ffffff', bold: true, stroke: '', strokeW: 0, shadow: false, anim: 'pop' }, { animOut: { type: 'Fade', dur: 0.3 } });
  });
  return p;
}
