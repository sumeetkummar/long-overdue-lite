// Headlights and indicators, the same for every car you can drive.
// The beam is a spotlight with a pattern laid over it: a low beam is wide and flat with a sharp top edge that steps up on the
// kerb side (left, as in India), so it lights the road without blinding anyone; a high beam reaches far down the road.
import * as THREE from 'three';

export const BEAMS = ['Headlights off', 'Low beam', 'High beam'], SIGNALS = ['', 'Left indicator', 'Right indicator', 'Hazard lights'];
export const blinking = (car, now = performance.now() / 1000) => !!car.signal && (now - (car.signalAt || 0)) % .7 < .38; // about 85 flashes a minute

let low, high;
function pattern(far) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), h = N / 2;
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  const pool = (x, y, rx, ry, stops) => { g.save(); g.translate(x, y); g.scale(rx / ry, 1); const r = g.createRadialGradient(0, 0, 0, 0, 0, ry); for (const [t, v] of stops) r.addColorStop(t, `rgba(255,255,255,${v})`); g.fillStyle = r; g.fillRect(-N, -N, 2 * N, 2 * N); g.restore(); };
  g.save(); g.beginPath(); g.moveTo(0, h - 30); g.lineTo(h - 8, h + 2); g.lineTo(N, h + 2); g.lineTo(N, N); g.lineTo(0, N); g.closePath(); g.clip();
  g.globalCompositeOperation = 'lighter';
  pool(h, h + 14, 120, 44, [[0, .55], [.5, .32], [1, 0]]);     // the wide spread just under the edge
  pool(h - 6, h + 8, 46, 14, [[0, .6], [1, 0]]);               // the hot spot, out on the road
  pool(h, h + 70, 140, 70, [[0, .18], [1, 0]]);                // the near road: dimmer, or the ground by the bumper glares
  g.restore();
  if (far) { g.globalCompositeOperation = 'lighter'; pool(h, h - 2, 92, 40, [[0, .95], [.45, .5], [1, 0]]); pool(h, h, 150, 70, [[0, .22], [1, 0]]); }
  const out = document.createElement('canvas'); out.width = out.height = N; const o = out.getContext('2d'); o.filter = 'blur(2.5px)'; o.drawImage(c, 0, 0); // a soft edge
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.NoColorSpace; return t;
}

// one per car; add it and its target to the car's body. at: where the lamps are, between the two
export function beamLight(at) {
  low ||= pattern(false); high ||= pattern(true);
  const l = new THREE.SpotLight('#ffe8c4', 0, 60, .72, .12, 1.15); l.position.set(...at); l.target.position.set(at[0], at[1] - 1.6, at[2] + 40); l.map = low; l.home = at; return l;
}
// beam: 0 off, 1 low, 2 high. dark: how much it matters (0 by day, 1 at night). k: less for a broken lamp
export function aim(l, beam, dark, k = 1) {
  const hi = beam === 2; l.map = hi ? high : low; l.distance = hi ? 140 : 62; l.target.position.y = l.home[1] - (hi ? .5 : 1.6);
  l.intensity = beam ? dark * (hi ? 900 : 420) * k : 0;
}
export const glow = (beam, dark) => beam === 2 ? .9 + dark * 11 : beam ? .5 + dark * 7 : .04; // the lamp glass itself

// the amber lamps blink by side: x > 0 is the left of the car. Returns the switch
export function blinkers(M) {
  const on = { value: new THREE.Vector2() }, base = M.Amber.onBeforeCompile;
  M.Amber.onBeforeCompile = (s, r) => {
    base?.(s, r); s.uniforms.uBlink = on;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uBlink; varying float vBlink;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlink = position.x > .05 ? uBlink.x : position.x < -.05 ? uBlink.y : 0.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBlink;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1. + 55. * vBlink; diffuseColor.rgb *= 1. + .6 * vBlink;');
  };
  const key = M.Amber.customProgramCacheKey?.bind(M.Amber); M.Amber.customProgramCacheKey = () => (key?.() || '') + '-blink';
  return { set(car) { const b = blinking(car) ? 1 : 0, s = car.signal || 0; on.value.set(s & 1 ? b : 0, s & 2 ? b : 0); } };
}
