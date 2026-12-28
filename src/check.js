// The speed check: open the game with ?check=1 on a slow phone. It drives nowhere, draws the same spot with one thing left out at a time,
// and shows what each costs, so nobody has to guess what to make lighter. Loaded only when asked for.
const CSS = 'position:fixed;inset:0;z-index:9999;display:grid;place-content:center;text-align:center;background:#17120eee;color:#f6ead2;font:600 17px/1.35 "Barlow Condensed",system-ui,sans-serif;padding:12px';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function check({ g, scene, post, info, sized }) {
  const box = document.createElement('div'); box.id = 'check'; box.style.cssText = CSS; document.body.append(box);
  const say = (big, small = '') => { box.innerHTML = `<div style="font-size:30px">${big}</div><div>${small}</div>`; };
  say('Speed check', 'Hold the phone sideways, then tap. It takes about half a minute');
  return new Promise((done) => { box.onclick = async () => { box.onclick = null; try { done(await run()); } catch (e) { say('The check stopped', String(e.message).replace(/</g, '')); done(null); } }; });

  async function run() {
    const r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits until the graphics chip is really done
    say('Checking', 'Starting the drive'); g.start('solo'); await wait(7000);
    // as played: the real loop, for three seconds
    say('Checking', 'As you play it'); const gaps = []; await new Promise((ok) => { let last = 0, from = 0; const tick = (t) => { if (last) gaps.push(t - last); from ||= last = t; last = t; if (t - from < 3000) requestAnimationFrame(tick); else ok(); }; requestAnimationFrame(tick); });
    const screen = 1000 * gaps.length / gaps.reduce((a, b) => a + b, 0), live = g.fps(), out = { live: 1000 / live.ms, screen, calls: live.calls, rows: [] };
    window.__hold = true; const { render } = r, passes = post.render;
    const parts = [
      ['Everything', () => {}, () => {}],
      ['Half the sharpness', () => sized(.5), () => sized(1)],
      ['No shadow drawing', () => { r.shadowMap.autoUpdate = false; }, () => { r.shadowMap.autoUpdate = true; }],
      ['No glow or sun rays', () => { post.render = (s, c) => { r.setRenderTarget(post.scene); r.clear(); r.render(s, c); post.pass(post.mOut, null); }; }, () => { post.render = passes; }],
      ['No houses, trees, signs', () => { scene.remove(g.things); }, () => { scene.add(g.things); }],
      ['No ground or road', () => { scene.remove(g.ground); }, () => { scene.add(g.ground); }],
      ['No grass', () => { scene.remove(g.lawn); }, () => { scene.add(g.lawn); }],
      ['Nothing drawn', () => { r.render = () => {}; }, () => { r.render = render; }],
      ['Everything again', () => {}, () => {}], // slower than the first time: the phone is getting warm
    ];
    for (const at of [g.MAP.start, g.MAP.start + 800]) {
      g.car.reset(at); g.snap(); for (let i = 0; i < 30; i++) { g.frame(1 / 60); if (i % 5 === 4) await wait(0); }
      for (const [i, [name, off, on]] of parts.entries()) {
        say('Checking', name); off(); let all = 0, own = 0;
        try { for (let k = 0; k < 8; k++) g.frame(1 / 60); finish(); await wait(30); for (let b = 0; b < 4; b++) { finish(); const a = performance.now(); for (let k = 0; k < 10; k++) { const c = performance.now(); g.frame(1 / 60); own += performance.now() - c; } finish(); all += performance.now() - a; await wait(10); } } finally { on(); }
        const row = out.rows[i] ||= { name, ms: 0, own: 0 }; row.ms += all / 80; row.own += own / 80; // the mean of both spots
      }
    }
    const base = out.rows[0].ms, f = (x) => x.toFixed(1);
    box.style.overflow = 'auto'; box.innerHTML = `<div style="font-size:24px">Send a screenshot of this</div><div>${f(out.live)} fps in play, screen ${Math.round(screen)}, ${info()}, ${out.calls} objects</div><table style="margin:6px auto;border-spacing:16px 1px;text-align:right">${out.rows.map((o, i) => `<tr><td style="text-align:left">${o.name}</td><td>${f(o.ms)} ms</td><td style="color:#f0a860">${i ? `${o.ms <= base ? 'saves' : 'adds'} ${f(Math.abs(base - o.ms))}` : `${f(o.own)} own`}</td></tr>`).join('')}</table><div>60 fps needs less than 16.7 ms</div>`;
    window.__hold = false; return out;
  }
}
