// The track: a closed loop of segments. Each segment knows its curve (how hard
// the road bends), its elevation, its colour band, and the roadside sprites
// standing beside it. The road is built once, from sections, and never changes:
// the same seed gives the same Duskline loop every visit.
//
// Sections are (enter, hold, leave, curve, climb): the curve and the climb ease
// in over `enter` segments, hold for `hold`, ease out over `leave`. The loop's
// memory hook is its shape: a long main straight, a sweeping right-hander, a
// climbing S, a downhill hairpin, and a final straight back to the gantry.

import { ROAD } from './config.js';

const SEG = ROAD.segmentLength;
const RUMBLE = ROAD.rumbleLength;

function easeInOut(a, b, t) {
  return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5);
}

function easeIn(a, b, t) {
  return a + (b - a) * t * t;
}

const SPRITE_KINDS = ['pine', 'pine', 'pine', 'cactus', 'billboard', 'rock'];

export function buildTrack(random) {
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
  }

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { x: 0, y: lastY(), z: n * SEG }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: y, z: (n + 1) * SEG }, camera: {}, screen: {} },
      sprites: [],
      cars: [],
      color: Math.floor(n / RUMBLE) % 2 === 0 ? 'light' : 'dark',
      fog: 0,
      clip: 0,
      looped: false,
    });
  }

  function addRoad(enter, hold, leave, curve, climb) {
    const startY = lastY();
    const endY = startY + climb * SEG;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n += 1) {
      addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n += 1) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n += 1) {
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  }

  // The Duskline loop, in order from the start gantry.
  addRoad(25, 60, 25, 0, 0);      // main straight — the start/finish straight
  addRoad(30, 50, 30, 2, 0);      // sweeping right-hander
  addRoad(25, 40, 25, -3, 18);    // climbing left S, first half
  addRoad(25, 40, 25, 3, 14);     // climbing right S, second half
  addRoad(30, 45, 30, -2, -32);   // downhill left sweeper
  addRoad(20, 25, 20, 6, 0);      // the hairpin — brake early or kiss the curb
  addRoad(30, 55, 30, -4, 0);     // fast left kink out of the hairpin
  addRoad(25, 60, 25, 0, 0);      // final straight, back to the gantry

  // The start gantry stands on the first segment; the finish line is painted
  // on the road there, so the line means something in every screenshot.
  segments[0].sprites.push({ kind: 'gantry', offset: 0 });

  // Roadside decoration: dusk pines, cacti, rocks and a few billboards, kept
  // off the road and off the start straight so the line stays clean.
  for (let n = 12; n < segments.length; n += 1) {
    if (random() > 0.22) continue;
    const side = random() < 0.5 ? -1 : 1;
    const kind = SPRITE_KINDS[Math.floor(random() * SPRITE_KINDS.length)];
    const offset = side * (1.6 + random() * 1.8);
    segments[n].sprites.push({ kind, offset });
  }

  return {
    segments,
    length: segments.length * SEG,
    segmentCount: segments.length,
  };
}

/** The segment containing world position z (the track loops, so z wraps). */
export function segmentAt(track, z) {
  const n = Math.floor(z / SEG) % track.segments.length;
  return track.segments[(n + track.segments.length) % track.segments.length];
}

/** Fraction of the way through the segment at z. */
export function segmentPercent(z) {
  return (z % SEG) / SEG;
}
