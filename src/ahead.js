// Prepares the next leg of a trip in the background while you drive this one, so that the stop in between is short.
import { useMap } from './world.js';
import { tileData, grassData } from './scenery.js';
onmessage = ({ data: { id, grass } }) => {
  const map = useMap(id), terrain = map.buildTerrain(), send = [terrain.pos.buffer, terrain.idx.buffer], solid = (cells) => [...cells].map(([k, o]) => { const e = {}; for (const n in o) { if (n === 'i') continue; e[n] = Float32Array.from(o[n]); send.push(e[n].buffer); } return [k, e]; });
  postMessage({ id, terrain, props: map.scatter(), tiles: new Map(solid(tileData(terrain))), lawn: new Map(solid(grassData(grass))) }, send);
};
