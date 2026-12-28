// The vehicles you can drive. Everything that differs between them is here, in SI units; src/vehicle.js does the driving.
// The origin of each is at hub height, halfway between the axles: x left, y up, z forward.
export const CARS = {
  truck: {
    id: 'truck', name: 'Truck', hint: 'All-wheel drive, goes anywhere', size: { L: 4.1, W: 1.96, mass: 2100 },
    r: .42, wb: 1.35, tw: .82, droop: -.21, bump: .19, // wheel radius; half the wheelbase; half the track; how far a wheel moves down and up
    mass: 1650, com: [0, .30, -.02], inertia: [2350, 2650, 820], mw: 42, iw: 2.4, kt: 190000, ct: 900, // mw, iw: one wheel; kt, ct: its tyre
    torque: 345, gears: [3.9, 2.35, 1.55, 1.12, .84], back: -3.7, final: 3.9, front: false, awd: true, low: true, lock: true, // front: which wheels pull without all-wheel drive
    force: 1, brake: 1, drive: 1, drag: .85, flat: .09, thirst: 1, pitch: 1, // force, brake, drive: how strong the stops, brakes and driveline are next to the truck's
    boxes: [[.80, .25, 1.98, .42, 0], [.66, .36, 1.0, 1.1, -.82], [.5, .12, 2.1, .15, 0]], ghost: [[1.08, .42, 2.08, .34, 0], [.66, .36, 1.0, 1.1, -.82]], // half sizes, then y and z; ghost: a friend's, wide enough to keep tyres apart
    // cams: where the bonnet camera sits (y, z), the suspension camera (x, z), and how much closer the chase camera comes; seat: how far the cockpit moves from where the truck has it
    presets: {
      comfort: { name: 'Comfort', k: 23000, bump: 1500, rebound: 2500, arb: 5000, lift: 0 },
      rally: { name: 'Rally', k: 46000, bump: 3400, rebound: 4800, arb: 15000, lift: .015 },
      crawler: { name: 'Crawler', k: 17500, bump: 1900, rebound: 3000, arb: 0, lift: .06 },
    },
    cams: { bonnet: [1.16, .70], side: [2.15, 3.15], near: 0 }, seat: [0, 0, 0], word: 'truck', color: '#c23a17',
  },
  chikoo: { // a small, tall city car
    id: 'chikoo', name: 'Mini SUV', hint: 'Small, light, sips fuel', size: { L: 3.5, W: 1.56, mass: 900 },
    r: .32, wb: 1.18, tw: .67, droop: -.20, bump: .17,
    mass: 790, com: [0, .22, .06], inertia: [840, 950, 270], mw: 21, iw: .85, kt: 130000, ct: 520,
    torque: 112, gears: [3.55, 2.05, 1.38, 1.02, .81], back: -3.4, final: 4.3, front: true, awd: false, low: false, lock: false,
    force: .48, brake: .34, drive: 1.2, drag: .62, flat: .06, thirst: .6, pitch: 1.35,
    boxes: [[.72, .18, 1.68, .29, 0], [.58, .30, 1.06, .78, -.36]], ghost: [[.86, .36, 1.76, .20, 0], [.58, .30, 1.06, .78, -.36]],
    presets: {
      comfort: { name: 'Comfort', k: 14500, bump: 850, rebound: 1350, arb: 4500, lift: .03 },
      rally: { name: 'Rally', k: 27000, bump: 1750, rebound: 2500, arb: 10000, lift: .04 },
      crawler: { name: 'Raised', k: 13000, bump: 1000, rebound: 1550, arb: 1500, lift: .08 },
    },
    cams: { bonnet: [.98, .62], side: [1.9, 2.7], near: 1.0 }, seat: [0, -.28, .05], word: 'car', color: '#2f9c95',
    rig: { hinge: [0, .60, .70], pivot: { Front: [-.74, 0, 1.77], Rear: [.74, 0, -1.77] }, lamp: [0, .29, 1.80], head: [.50, .29, 1.80], tail: [.63, .41, -1.79], smoke: [.7, .62, 1.0, .5] }, // bonnet hinge; the bolt each bumper hangs from; the headlight beam; the lamp glass on the left, the other side mirrors it; where smoke comes out
  },
  jamun: { // a late-80s family saloon: long, low, soft-edged
    id: 'jamun', name: 'Sedan', hint: 'A comfy old saloon, quick on the road', size: { L: 4.4, W: 1.66, mass: 1050 },
    r: .29, wb: 1.215, tw: .70, droop: -.19, bump: .16,
    mass: 1000, com: [0, .17, -.05], inertia: [1500, 1700, 330], mw: 19, iw: .8, kt: 140000, ct: 560,
    torque: 128, gears: [3.55, 1.90, 1.31, .97, .82], back: -3.25, final: 3.94, front: true, awd: false, low: false, lock: false,
    force: .6, brake: .43, drive: 1.15, drag: .56, flat: .06, thirst: .75, pitch: 1.15,
    boxes: [[.78, .15, 1.62, .24, -.05], [.76, .09, 2.10, .37, -.08], [.64, .23, 1.05, .81, -.40]], ghost: [[.88, .33, 2.16, .15, -.08], [.64, .23, 1.05, .81, -.40]],
    presets: {
      comfort: { name: 'Comfort', k: 17000, bump: 1000, rebound: 1600, arb: 5500, lift: .035 },
      rally: { name: 'Rally', k: 32000, bump: 2000, rebound: 2900, arb: 12000, lift: .04 },
      crawler: { name: 'Raised', k: 15000, bump: 1100, rebound: 1800, arb: 2000, lift: .07 },
    },
    cams: { bonnet: [.93, .55], side: [2.0, 2.9], near: .6 }, seat: [0, -.34, -.02], cab: 'saloon', word: 'car', color: '#b0222b',
    rig: { hinge: [0, .58, .80], pivot: { Front: [-.80, 0, 2.08], Rear: [.80, 0, -2.24] }, lamp: [0, .30, 2.08], head: [.56, .30, 2.05], tail: [.73, .48, -2.23], smoke: [.7, .5, 1.35, .6], motor: ['chikoo', [0, -.07, .25]] }, // motor: it borrows the Chikoo's engine, set lower and further forward
  },
};
export const carOf = (id) => Object.hasOwn(CARS, id) ? CARS[id] : CARS.truck;
