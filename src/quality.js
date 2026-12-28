// Graphics quality and frame rate, picked in Settings and kept in this browser.
// Low is the light mode built for phones; Medium, High and Ultra share the full picture and differ in how much of it.
// `?quality=low|medium|high|ultra` overrides the saved choice.
const q = new URLSearchParams(location.search), TOUCH = q.has('touch') ? q.get('touch') !== '0' : !!globalThis.matchMedia?.('(pointer: coarse)').matches; // ahead.js loads this in a worker, where there is no matchMedia
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// top, least: the most and fewest pixels per screen pixel (times the screen's own density, capped by dpr for Medium and High)
// shadow, far: shadow map size and how far shadows reach; ao: ambient occlusion; lawn: grass density and how far it grows
// trees, near: where trees and small things stop being drawn; reach: the same for the map's own props (houses, stalls)
export const TIERS = {
  low: { name: 'Low', top: 1, least: 1, shadow: 1024, far: 110, ao: false, lawn: [.4, 50], trees: 80, near: [65, 160], reach: .7 },
  medium: { name: 'Med', top: 1, least: .7, shadow: 1024, far: 150, ao: false, lawn: [.6, 66], trees: 100, near: [90, 210], reach: .85 },
  high: { name: 'High', top: 1.5, least: .75, shadow: 2048, far: 190, ao: true, lawn: [1, 84], trees: 120, near: [110, 260], reach: 1 },
  ultra: { name: 'Ultra', top: 2, least: 1, shadow: 4096, far: 260, ao: true, lawn: [1.35, 112], trees: 170, near: [150, 340], reach: 1.4, supersample: 1.5 },
};
const asked = q.get('quality'), saved = get('washboard-quality');
export let QUALITY = asked in TIERS ? asked : saved in TIERS ? saved : TOUCH ? 'low' : 'high';
export const LITE = QUALITY === 'low';
export const tier = () => TIERS[QUALITY];
export function setQuality(id) { if (!(id in TIERS)) return false; QUALITY = id; put('washboard-quality', id); return (id === 'low') !== LITE; } // true when it needs a fresh start

// frame rate caps; only those the screen can show are offered. Ultra extreme takes the brakes off
export const RATES = [['saver', 30, 'Battery saver'], ['balanced', 60, 'Balanced'], ['high', 90, 'High'], ['ultra', 120, 'Ultra'], ['extreme', 144, 'Extreme'], ['max', Infinity, 'Ultra extreme']];
export function measureHz(ms = 450) { // the screen's refresh rate, from the gaps between animation frames. Measure while nothing heavy runs
  return new Promise((done) => { const gaps = []; let last = 0, start = 0; const tick = (t) => { if (last) gaps.push(t - last); last = t; start ||= t; if (t - start < ms || gaps.length < 8) requestAnimationFrame(tick); else { gaps.sort((a, b) => a - b); const gap = gaps[Math.floor(gaps.length * .3)]; done(snap(1000 / Math.max(gap, 1))); } }; requestAnimationFrame(tick); });
}
const snap = (hz) => [30, 48, 50, 60, 75, 90, 100, 120, 144, 165, 175, 180, 200, 240, 280, 300, 360].reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a); // screens come in a few common rates
export function rates(hz) { // which caps make sense here: those the screen can reach, and uncapped once it is faster than all of them
  const list = RATES.filter(([, fps]) => fps !== Infinity && fps <= hz * 1.04);
  if (hz > 150) list.push(RATES.at(-1)); return list.map(([id, fps, name]) => ({ id, fps: fps === Infinity ? hz : fps, name, text: `${name} ${fps === Infinity ? hz : fps}` }));
}
export function savedRate(list) { const s = get('washboard-fps'), def = TOUCH ? 'balanced' : list.at(-1).id; return list.find((r) => r.id === s) || list.find((r) => r.id === def) || list.at(-1); }
export const saveRate = (id) => put('washboard-fps', id);
