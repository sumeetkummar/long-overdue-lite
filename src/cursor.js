// The hand you point with: the drawings are in style.css (--hand, --tap, --palm, --fist). Here it presses, closes into a fist as soon as you drag, and leaves when the mouse has not been touched for a while.
const REST = 5000, root = document.documentElement.classList; let x = -1, y = -1, down = null, timer = 0;
const rest = () => { if (!down) root.add('still'); }, wake = () => { root.remove('still'); clearTimeout(timer); timer = setTimeout(rest, REST); };
addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || (e.clientX === x && e.clientY === y)) return; x = e.clientX; y = e.clientY; if (down && Math.hypot(x - down.x, y - down.y) > 5) root.add('drag'); wake(); }, true); // browsers also report a move when only the page changed under the mouse: that does not count
addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = { x: e.clientX, y: e.clientY }; root.add('press'); wake(); }, true); addEventListener('wheel', wake, { capture: true, passive: true });
for (const n of ['pointerup', 'pointercancel', 'blur', 'dragend']) addEventListener(n, () => { if (!down) return; down = null; root.remove('press', 'drag'); wake(); }, true);
wake();
