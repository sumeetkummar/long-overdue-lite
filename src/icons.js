// Small pictures for the buttons under the menu and in the lobby: the three vehicles from the side, and a road with no, some or a lot of traffic.
const box = (body) => `<svg viewBox="0 0 44 22" aria-hidden="true" fill="currentColor">${body}</svg>`;
const wheels = (a, b, r) => `<circle cx="${a}" cy="17.5" r="${r}"/><circle cx="${b}" cy="17.5" r="${r}"/>`;
const small = (x, y = 0) => `<path d="M${x} ${12.5 + y}v-2.6l2.2-.7 1.7-2.7h4l2 2.7 2.1.7v2.6z"/><circle cx="${x + 3}" cy="${12.6 + y}" r="1.5"/><circle cx="${x + 9}" cy="${12.6 + y}" r="1.5"/>`;
const road = '<path d="M2 16.2h40M2 20.5h8M18 20.5h8M34 20.5h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>';
export const RIDES = {
  truck: box(`<path fill-rule="evenodd" d="M4 16V4.5h22.5l4 5.2 8.5 1.3V16zM7 6.5v3.7h6.5V6.5zM15.5 6.5v3.7h6.5V6.5zM24 6.5v3.7h4l-2.6-3.7z"/><path d="M8 1.5h13v2H8z"/>${wheels(11.5, 31.5, 4)}<path d="M2 7h1.5v6H2z"/>`), // tall, square, a rack on the roof and the spare wheel behind
  chikoo: box(`<path fill-rule="evenodd" d="M9 16V9.5L11.5 5h12.5l4.5 5 5.5 1.2V16zM12.5 7l-1.3 3.2h6.3V7zM19.5 7v3.2h6L22.8 7z"/>${wheels(14.5, 29, 3.6)}`), // short
  jamun: box(`<path fill-rule="evenodd" d="M2 16v-4.5l6.5-1L14 6h10.5l6 4.7 9.5 1.3 1.5 1.5V16zM15 7.7l-3.6 3h7.1v-3zM20.3 7.7v3h7l-3.7-3z"/>${wheels(10.5, 33, 3.5)}`), // long and low
};
export const FLOW = { off: box(road), some: box(small(16) + road), busy: box(small(1.5) + small(16) + small(30.5) + road) };
