// Duskline GP — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const VIEW = { width: 1280, height: 720 };

/** Road geometry: one segment is 200 world units long; the road is 2200 wide. */
export const ROAD = {
  segmentLength: 200,
  rumbleLength: 3,
  roadWidth: 2200,
  lanes: 3,
  drawDistance: 200,
  cameraHeight: 1050,
  fieldOfView: 100,
  fogDensity: 5,
};

/** Camera depth from the field of view; the player sits this far into the road. */
export const CAMERA_DEPTH = 1 / Math.tan(((ROAD.fieldOfView / 2) * Math.PI) / 180);
export const PLAYER_Z = ROAD.cameraHeight * CAMERA_DEPTH;

export const RACE = {
  laps: 3,
  rivals: 4,
  countdownSeconds: 3,
  /** Top speed in world units per second; shown as km/h by SPEED_DISPLAY. */
  maxSpeed: 12000,
  accel: 7000,
  brake: 14000,
  decel: 5000,
  offRoadDecel: 9000,
  offRoadLimit: 4200,
  centrifugal: 0.25,
  steer: 2.4,
};

/** World speed -> the km/h number on the HUD. */
export const SPEED_DISPLAY = 0.022;

export const PLAYER_CAR = { width: 96, height: 54, color: '#19c2b8', dark: '#0e7d78', name: 'TEAL COMET' };

/** The four rivals: distinct silhouettes and colours, distinct pace. */
export const RIVALS = [
  { name: 'MUSTARD HATCH', color: '#e8b23a', dark: '#9a7414', width: 88, height: 50, pace: 0.985, wander: 0.35 },
  { name: 'CORAL VAN', color: '#ef6a5a', dark: '#a83a2e', width: 104, height: 60, pace: 0.96, wander: 0.2 },
  { name: 'VIOLET SEDAN', color: '#8a6fd6', dark: '#57408f', width: 92, height: 52, pace: 0.995, wander: 0.5 },
  { name: 'LIME PICKUP', color: '#9ed44a', dark: '#5f8a1e', width: 100, height: 56, pace: 0.97, wander: 0.3 },
];

export const PALETTE = {
  skyTop: '#1b1440',
  skyMid: '#4a2560',
  skyLow: '#c65a33',
  horizon: '#f2a35e',
  sun: '#ffd9a0',
  sunCore: '#fff3d6',
  hillFar: '#3a2350',
  hillNear: '#2a1a3e',
  grassLight: '#3d5a34',
  grassDark: '#354f2e',
  roadLight: '#4a4a52',
  roadDark: '#43434b',
  lane: '#e8e4d8',
  curbLight: '#e8e4d8',
  curbDark: '#c93a3a',
  rumbleLight: '#d8d2c2',
  rumbleDark: '#8a2f2f',
  panel: 'rgba(12, 10, 26, 0.72)',
  text: '#f5efe4',
  muted: '#b8a89a',
  accent: '#ffb347',
  finish: '#111111',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'duskline-gp.best-lap';
