// Monsoon rain: thin streaks falling in a box that moves with the camera. The graphics card moves every drop,
// so it costs one draw. How hard it rains comes from the map; under a roof it stops.
import * as THREE from 'three';

const BOX = [44, 26, 44]; // metres of rain around the camera
export class Rain {
  constructor(scene, lite = false) {
    const n = lite ? 1400 : 4200, g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    this.uni = { uT: { value: 0 }, uAt: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(1.2, .4) }, uK: { value: 0 }, uLen: { value: lite ? 1.3 : 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `attribute vec4 seed; uniform float uT, uK, uLen; uniform vec3 uAt; uniform vec2 uWind; varying float vA;
        void main() { vec3 B = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')}); float fall = 11. + 3. * seed.w; vec3 p = seed.xyz * B - vec3(.5 * B.x, 0., .5 * B.z);
          p.y = mod(p.y - uT * fall - uAt.y, B.y); p.xz = mod(p.xz + uWind * uT - uAt.xz + .5 * B.xz, B.xz) - .5 * B.xz; vec3 w = uAt + p + vec3(0., -B.y * .35, 0.);
          vec3 side = normalize(cross(vec3(uWind.x, -fall, uWind.y), cameraPosition - w)); vec3 dir = normalize(vec3(uWind.x, -fall, uWind.y)) * (.55 + .5 * seed.w) * uLen;
          w += side * position.x * .022 * (1. + length(cameraPosition - w) * .03) - dir * position.y; vA = uK * step(seed.w, uK * 1.1) * (1. - position.y * .7) * smoothstep(1., 4., length(cameraPosition - w));
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(.74, .78, .84, vA * .42); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh);
  }
  // k: how hard it is raining here, 0..1
  frame(dt, cam, k) { const u = this.uni; u.uT.value += dt; u.uAt.value.copy(cam); u.uK.value = k; this.mesh.visible = k > .01; }
  dispose() { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
