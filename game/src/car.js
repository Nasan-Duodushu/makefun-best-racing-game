// The race itself: the player's car, the four rivals, lap counting, positions
// and the finish. No drawing and no browser in here — step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (beeps,
// smoke, sparks) without the race knowing about screens or sound.

import { RACE, ROAD, PLAYER_CAR } from './config.js';
import { segmentAt } from './track.js';

const SEG = ROAD.segmentLength;

export const EVENT_BEEP = 1;
export const EVENT_GO = 2;
export const EVENT_SKID = 4;
export const EVENT_BUMP = 8;
export const EVENT_LAP = 16;
export const EVENT_FINISH = 32;
export const EVENT_OFFROAD = 64;

function wrapDistance(a, b, length) {
  let d = a - b;
  while (d > length / 2) d -= length;
  while (d < -length / 2) d += length;
  return d;
}

export function createRace(track, rivals, random) {
  const trackLength = track.length;

  const player = {
    x: 0, z: 0, speed: 0, lap: 1,
    width: PLAYER_CAR.width, height: PLAYER_CAR.height,
    steer: 0, drifting: false, offRoad: false, bumped: 0,
  };

  const cars = rivals.map((spec, i) => ({
    spec,
    // Staggered grid slots behind the line, so the start screenshot has a field.
    z: trackLength - (i + 1) * SEG * 1.5,
    offset: -0.6 + (i % 3) * 0.6,
    targetOffset: 0,
    speed: 0,
    lap: 1,
    total: 0,
    wanderPhase: random() * Math.PI * 2,
  }));

  const state = {
    player, cars,
    countdown: RACE.countdownSeconds,
    countdownShown: RACE.countdownSeconds,
    running: false,
    finished: false,
    time: 0,
    finishTime: null,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    position: 1 + cars.length,
    total: 0,
  };

  function totalDistance(car) {
    return (car.lap - 1) * trackLength + car.z;
  }

  function reset() {
    player.x = 0;
    player.z = 0;
    player.speed = 0;
    player.lap = 1;
    player.drifting = false;
    player.offRoad = false;
    player.bumped = 0;
    cars.forEach((car, i) => {
      car.z = trackLength - (i + 1) * SEG * 1.5;
      car.offset = -0.6 + (i % 3) * 0.6;
      car.speed = 0;
      car.lap = 1;
      car.total = 0;
    });
    state.countdown = RACE.countdownSeconds;
    state.countdownShown = RACE.countdownSeconds;
    state.running = false;
    state.finished = false;
    state.time = 0;
    state.finishTime = null;
    state.lapStart = 0;
    state.lapTimes = [];
    state.bestLap = null;
    state.position = 1 + cars.length;
    state.total = 0;
  }

  function step(dt, input) {
    let events = 0;

    // --- countdown: the field holds still, lights count down, then GO. ---
    if (!state.running && !state.finished) {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      state.countdownShown = Math.max(0, Math.ceil(state.countdown));
      if (Math.ceil(state.countdown) !== before && state.countdown > 0) events |= EVENT_BEEP;
      if (state.countdown <= 0) {
        state.running = true;
        state.lapStart = 0;
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.finished) return events;

    state.time += dt;
    const speedPercent = player.speed / RACE.maxSpeed;
    const segment = segmentAt(track, player.z);
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    // --- steering, speed and the road pushing back on curves. ---
    const dx = dt * 2 * speedPercent;
    player.steer = steer;
    player.x += dx * steer * 0.62;
    player.x -= dx * speedPercent * segment.curve * RACE.centrifugal;
    player.drifting = input.drift && speedPercent > 0.45 && steer !== 0;
    if (player.drifting) {
      player.x += dx * steer * 0.65;
      events |= EVENT_SKID;
    }

    if (input.up) player.speed += RACE.accel * dt;
    else if (input.down) player.speed -= RACE.brake * dt;
    else player.speed -= RACE.decel * dt;

    player.offRoad = Math.abs(player.x) > 1;
    if (player.offRoad) {
      if (player.speed > RACE.offRoadLimit) player.speed -= RACE.offRoadDecel * dt;
      events |= EVENT_OFFROAD;
    }
    if (player.drifting) player.speed -= RACE.decel * 0.6 * dt;

    player.speed = Math.max(0, Math.min(RACE.maxSpeed, player.speed));
    player.x = Math.max(-2.2, Math.min(2.2, player.x));

    // --- lap counting: crossing the gantry starts the next lap. ---
    const prevZ = player.z;
    player.z += dt * player.speed;
    if (player.z >= trackLength) {
      player.z -= trackLength;
      player.lap += 1;
      const lapTime = state.time - state.lapStart;
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
      state.lapStart = state.time;
      events |= EVENT_LAP;
      if (player.lap > RACE.laps) {
        state.finished = true;
        state.finishTime = state.time;
        events |= EVENT_FINISH;
        player.speed = Math.min(player.speed, RACE.maxSpeed * 0.4);
      }
    }

    // --- rivals: each holds its own pace, brakes for corners, and the field
    // stays close — a rival far behind finds a little speed, one far ahead
    // loses a little, so the race is still a race on lap 3. ---
    const playerTotal = totalDistance(player);
    for (const car of cars) {
      const carSegment = segmentAt(track, car.z);
      const cornerSlow = 1 - Math.min(0.28, Math.abs(carSegment.curve) * 0.045);
      let target = RACE.maxSpeed * car.spec.pace * cornerSlow;
      const gap = playerTotal - totalDistance(car);
      if (gap > 9000) target *= 1.05;
      else if (gap < -9000) target *= 0.95;
      car.speed += (target - car.speed) * Math.min(1, dt * 0.8);
      car.z += dt * car.speed;
      if (car.z >= trackLength) {
        car.z -= trackLength;
        car.lap += 1;
      }
      car.wanderPhase += dt * 0.5;
      car.targetOffset = Math.sin(car.wanderPhase) * car.spec.wander;
      car.offset += (car.targetOffset - car.offset) * Math.min(1, dt * 1.2);
      car.total = totalDistance(car);

      // --- contact: bump the player sideways and bleed speed, never a stop. ---
      const dz = wrapDistance(car.z, player.z, trackLength);
      if (Math.abs(dz) < SEG * 0.7 && Math.abs(car.offset - player.x) < 0.42) {
        player.x += (player.x >= car.offset ? 0.06 : -0.06);
        player.speed *= 0.985;
        player.bumped = 0.3;
        events |= EVENT_BUMP;
      }
    }
    if (player.bumped > 0) player.bumped -= dt;

    // --- position: rank the whole field by distance covered. ---
    state.total = playerTotal;
    let ahead = 0;
    for (const car of cars) if (car.total > playerTotal) ahead += 1;
    state.position = ahead + 1;

    return events;
  }

  return { state, step, reset };
}
