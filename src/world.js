// The current map. Everything else imports from here; useMap() swaps it before the world is built.
import * as valley from './valley.js';
import * as gata from './gata.js';
import * as rohtang from './rohtang.js';
import { mumbai, mumbai2, mumbai3, mumbai4, mumbai5 } from './mumbai.js';
import { home1, home2 } from './home.js';
export * from './util.js';
export const MAPS = { valley, gata, rohtang, mumbai, mumbai2, mumbai3, mumbai4, mumbai5, home1, home2 }, WATER = 0;
export let MAP, track, sections, sectionAt, near, height, at, buildTerrain, scatter, CABIN;
export function useMap(id) { MAP = Object.hasOwn(MAPS, id) ? MAPS[id] : valley; if (MAP.map) MAP = MAP.map; ({ track, sections, sectionAt, near, height, at, buildTerrain, scatter, CABIN } = MAP); return MAP; }
// a point beside the road that counts as road: the wide roads of the trip are up to 18 m from the middle
export const hard = (n, narrow = 4.6) => !!n && (MAP.hard ? MAP.hard(n) : n.d < narrow);
useMap('valley');
