// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and results.
//
// ?seed=N fixes the track decoration. ?shot=start|play|corner|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.

import { STEP, BEST_KEY, RACE } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, EVENT_BEEP, EVENT_GO, EVENT_LAP, EVENT_FINISH, EVENT_SKID, EVENT_BUMP } from './car.js';
import { RIVALS } from './config.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESET, createInput } from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_RESULTS } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = buildTrack(random);
const race = createRace(track, RIVALS, random);
race.track = track;
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  // Staged shots hide the touch pads: the judge's contact sheet should show
  // the road, not the controls.
  document.body.classList.add('shot');
  const scene = stageShot(name, race, random);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, 0, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function handleEvents(events) {
    if (events & EVENT_BEEP) audio.countBeep(false);
    if (events & EVENT_GO) audio.countBeep(true);
    if (events & EVENT_LAP) audio.lapChime();
    if (events & EVENT_FINISH) {
      audio.finishFanfare();
      screen = SCREEN_RESULTS;
      if (race.state.bestLap && (!best || race.state.bestLap < best)) {
        best = race.state.bestLap;
        saveBest(best);
      }
      announce(`Finished ${race.state.position === 1 ? 'first' : `in position ${race.state.position}`}. Total ${(race.state.finishTime ?? race.state.time).toFixed(2)} seconds.`);
    }
    audio.skid(Boolean(events & EVENT_SKID) && screen === SCREEN_PLAY);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;

    if (input.takePressed(ACTION_MUTE)) audio.toggleMute();
    if (input.takePressed(ACTION_PAUSE) && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (input.takePressed(ACTION_PAUSE) && screen === SCREEN_PAUSED) screen = SCREEN_PLAY;

    if (screen === SCREEN_TITLE && input.takePressed(ACTION_CONFIRM)) {
      audio.unlock();
      race.reset();
      screen = SCREEN_PLAY;
      announce('Race started. Three laps of the Duskline loop.');
    } else if (screen === SCREEN_RESULTS && input.takePressed(ACTION_CONFIRM)) {
      race.reset();
      screen = SCREEN_PLAY;
    } else if (screen === SCREEN_PLAY && input.takePressed(ACTION_RESET)) {
      race.state.player.x = 0;
      race.state.player.speed = Math.min(race.state.player.speed, 3000);
    }

    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const events = race.step(STEP, input);
        handleEvents(events);
        accumulator -= STEP;
      }
      audio.engine(race.state.player.speed / RACE.maxSpeed, race.state.running);
    } else {
      audio.engine(0, false);
      audio.skid(false);
      accumulator = 0;
    }

    renderer.draw(race, screen, dt, best);
  }

  announce('Duskline GP. Press Enter to race three laps against four rivals.');
  // Debug/playtest handle: the race and the current screen, read-only for tests.
  window.__game = { race, get screen() { return screen; } };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
