// The paper pages (friends, settings) come in three layouts: a wide window, a phone on its side, and upright.
// Sets data-fit and --d (the design's pixels times --d) on an element. sizes: per layout [design width, design height, least, most].
export function fit(e, sizes) {
  const w = innerWidth, h = innerHeight, f = w / h < .9 || w < 560 ? 'up' : h < 500 ? 'side' : 'desk', [a, b, lo, hi] = sizes[f];
  e.dataset.fit = f; e.style.setProperty('--d', Math.max(lo, Math.min(w / a, h / b, hi)).toFixed(3));
}
