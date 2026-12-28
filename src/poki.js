// Poki's SDK: loaded only when the game runs on Poki (or with ?poki in the address, to try it). Anywhere else, such as our own
// Render site, it is never fetched, so Poki does not mistake that site for someone hosting their game, and every call quietly does nothing.
const ON_POKI = /(^|\.)poki(-gdn)?\.(com|io|dev)$/.test(location.hostname) || new URLSearchParams(location.search).has('poki');
const sdk = () => window.PokiSDK;
let on = false;
const booted = !ON_POKI ? Promise.resolve() : new Promise((done) => {
  const s = document.createElement('script'); s.src = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js';
  s.onload = () => { try { Promise.resolve(sdk()?.init?.()).catch(() => {}).then(done); } catch { done(); } };
  s.onerror = () => done(); // an ad blocker: the game runs the same
  document.head.append(s);
});
export const poki = {
  loaded() { booted.then(() => { try { sdk()?.gameLoadingFinished?.(); } catch {} }); }, // the title screen is ready to play
  start() { if (on) return; on = true; try { sdk()?.gameplayStart?.(); } catch {} }, // driving
  stop() { if (!on) return; on = false; try { sdk()?.gameplayStop?.(); } catch {} }, // back on the menu
  async pause(mute) { // an ad before a solo drive: Poki decides whether one actually shows; the game is quiet while it does
    await booted; const s = sdk(); if (!s?.commercialBreak) return; this.stop(); try { await s.commercialBreak(() => mute(true)); } catch {} mute(false);
  },
};
