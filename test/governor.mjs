// The resolution governor against pretend phones: ms(scale) is how long a frame takes.
import { Governor } from '../src/governor.js';
let bad = 0; const run = (name, ms, ok) => { const g = new Governor({ top: 2, least: 1.1, limit: 25, step: .85, check: true }); let n = 0; for (let i = 0; i < 3000; i++) if (g.frame(ms(g.scale))) n++; const pass = ok(g.scale); if (!pass) bad++; console.log(pass ? 'PASS' : 'FAIL', name, '|', `scale ${g.scale.toFixed(2)} after ${n} changes`); };
run('fast phone stays sharp', () => 16.7, (s) => s === 2);
run('held at 30 fps by a battery saver: back to sharp', () => 33.3, (s) => s === 2);
run('slow processor: back to sharp', (s) => 34 + s, (s) => s === 2);
run('slow graphics: lower, but only as far as needed', (s) => 5 + 9 * s * s, (s) => s < 1.6 && s > 1.1);
run('very slow graphics: stops at the floor', (s) => 10 + 25 * s * s, (s) => s === 1.1);
if (bad) process.exit(1); console.log('governor ok');
