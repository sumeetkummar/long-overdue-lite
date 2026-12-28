// The journey: roads open one by one, older players keep what they had, and the team drives for whoever is furthest behind.
import { Journey, KEY, ROUTE, count, nextOf, stepOf, team } from '../src/journey.js';
let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const box = (o = {}) => ({ o, get: (k) => o[k] ?? null, set: (k, v) => { o[k] = v; } }), ALL = ['valley', 'gata', 'rohtang', 'mumbai', 'mumbai2', 'mumbai3', 'mumbai4', 'mumbai5', 'home1', 'home2'], LIVE = ALL.slice(0, 3), open = (j) => ROUTE.slice(0, j.of).filter((id) => j.open(id)).join();

const s = box(), a = new Journey(s, { maps: ALL }); check('someone new: only The Valley', open(a) === 'valley' && a.next === 'valley' && a.of === 5);
check('a road that is not open does not count', !a.finish('rohtang') && !a.done); check('finishing one opens the next', a.finish('valley') && open(a) === 'valley,gata' && !a.finish('valley'));
a.finish('gata'); a.finish('rohtang'); check('up to the trip', open(a) === 'valley,gata,rohtang,mumbai' && !a.open('home2')); a.reach('mumbai3', 3); a.reach('mumbai2', 2);
const b = new Journey(s, { maps: ALL }); check('kept, with the leg reached', b.done === 7 && b.from('mumbai') === 'mumbai3' && b.card().leg === 3); b.finish('mumbai5'); check('the end of the trip opens the last road, and the trip starts over', open(b) === ROUTE.join() && b.from('mumbai') === 'mumbai'); b.reach('home2', 2); check('the way home has two legs', b.from('home1') === 'home2'); b.finish('home2'); check('all done', b.next === null && count(b.card()) === 5);
b.helped(); check('Guide stamps are kept', new Journey(s, { maps: ALL }).guide === 1);

const old = new Journey(box({ 'washboard-lap': '1' }), { maps: LIVE, driven: { rohtang: 6000, gata: 900 } }); check('an older player keeps every road open', open(old) === 'valley,gata,rohtang'); check('with stamps only for the roads really driven', old.has('valley') && old.has('rohtang') && !old.has('gata') && old.next === 'gata' && old.of === 3);
const later = new Journey(old.store, { maps: ALL }); check('a road that comes later is not lost to them', later.of === 5 && later.open('mumbai') && !later.open('home1'));
check('a broken record starts again', open(new Journey(box({ [KEY]: '{oops' }), { maps: LIVE })) === 'valley'); check('no store at all', open(new Journey({ get: () => null, set() {} }, { maps: LIVE })) === 'valley'); check('?tutor=0 opens everything', open(new Journey(box(), { maps: ALL, free: true })) === ROUTE.join());

const p = (done, more = {}, of = 3) => ({ card: { done, of, leg: 1 }, ...more }); let t = team([p(7), p(7), p(3), p(0)]); check('the one without The Valley comes first', t.id === 'valley' && t.need.length === 1);
t = team([p(7), p(1), p(0, { skip: true })]); check('unless they said to go ahead', t.id === 'gata'); t = team([p(7), p(7)]); check('nobody behind: any road', t.i === -1 && !t.id && !t.need.length); check('an older game without stamps holds nobody back', team([p(7), { card: { lvl: 3 } }, { card: null }]).i === -1);
t = team([p(7, {}, 5), { card: { done: 7, of: 5, leg: 4 } }, { card: { done: 7, of: 5, leg: 2 } }]); check('on a trip, from the leg furthest behind', t.start === 'mumbai'); check('legs belong to their road', stepOf('mumbai4') === 3 && stepOf('home2') === 4 && nextOf({ done: 1, of: 1 }) === -1);
console.log(fail ? `${fail} failed` : 'journey ok'); process.exit(fail ? 1 : 0);
