// Staged screenshot scenes: ?shot=start|play|corner|end (with &seed=N) puts the
// race in a fixed, repeatable state and paints it twice, then sets
// window.__shotReady. The screenshots are real renders of this game's own code.

import { RACE } from './config.js';

export function stageShot(name, race, random) {
  const s = race.state;
  const player = s.player;

  function placeRivalsAhead() {
    // Rivals strung out ahead on the road, mid-race, so the shot shows a field.
    s.cars.forEach((car, i) => {
      car.z = player.z + 1200 + i * 2600;
      car.offset = [-0.5, 0.4, -0.2, 0.55][i % 4];
      car.speed = 8000;
      car.lap = player.lap;
      car.total = (car.lap - 1) * race.track.length + car.z;
    });
  }

  if (name === 'start') {
    race.reset();
    s.countdown = 0.6;
    s.countdownShown = 1;
    return { screen: 'play', best: 0 };
  }
  if (name === 'play') {
    race.reset();
    player.lap = 2;
    player.z = 62000;
    player.speed = 9200;
    s.running = true;
    s.countdown = 0;
    s.time = 96.4;
    s.lapStart = 48.1;
    s.bestLap = 48.1;
    s.lapTimes = [48.1];
    s.total = (player.lap - 1) * race.track.length + player.z;
    placeRivalsAhead();
    s.position = 3;
    return { screen: 'play', best: 48.1 };
  }
  if (name === 'corner') {
    race.reset();
    player.lap = 2;
    player.z = 101000;
    player.speed = 7800;
    player.x = 0.55;
    player.drifting = true;
    s.running = true;
    s.countdown = 0;
    s.time = 121.8;
    s.lapStart = 48.1;
    s.bestLap = 48.1;
    s.lapTimes = [48.1];
    s.total = (player.lap - 1) * race.track.length + player.z;
    placeRivalsAhead();
    s.position = 2;
    return { screen: 'play', best: 48.1 };
  }
  if (name === 'end') {
    race.reset();
    player.lap = RACE.laps + 1;
    player.z = 400;
    player.speed = 4200;
    s.running = false;
    s.finished = true;
    s.countdown = 0;
    s.time = 152.36;
    s.finishTime = 152.36;
    s.total = RACE.laps * race.track.length + player.z;
    s.bestLap = 48.1;
    s.lapTimes = [48.1, 51.4, 52.86];
    s.position = 1;
    return { screen: 'results', best: 48.1 };
  }
  return { screen: 'title', best: 0 };
}
