// Poki's SDK, when the page runs on Poki (index.html loads it). Anywhere else every call quietly does nothing.
const sdk = () => window.PokiSDK;
let on = false, booted = Promise.resolve();
try { booted = sdk()?.init?.().catch(() => {}) || booted; } catch { /* no SDK, or blocked by an ad blocker: the game runs the same */ }
export const poki = {
  loaded() { booted.then(() => { try { sdk()?.gameLoadingFinished?.(); } catch {} }); }, // the title screen is ready to play
  start() { if (on) return; on = true; try { sdk()?.gameplayStart?.(); } catch {} }, // driving
  stop() { if (!on) return; on = false; try { sdk()?.gameplayStop?.(); } catch {} }, // back on the menu, or between legs
  async pause(mute) { // an ad between drives: Poki decides whether one actually shows; the game is quiet while it does
    const s = sdk(); if (!s?.commercialBreak) return; this.stop(); try { await booted; await s.commercialBreak(() => mute(true)); } catch {} mute(false);
  },
};
