// Works out which ground the road can see. Run `npm run sight` after changing a road or the land around it.
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as W from '../src/world.js';
import { bake } from '../src/sight.js';
if (!isMainThread) { W.useMap(workerData); parentPort.postMessage(bake(W.MAP, W.buildTerrain())); } else {
  const ids = ['gata', 'rohtang'], made = await Promise.all(ids.map((id) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: id }).once('message', ok).once('error', no))));
  fs.writeFileSync(new URL('../src/sight-data.js', import.meta.url), `// Made by tools/sight.mjs; do not edit.\nexport default ${JSON.stringify(Object.fromEntries(ids.map((id, i) => [id, made[i]])))};\n`); console.log('wrote src/sight-data.js');
}
