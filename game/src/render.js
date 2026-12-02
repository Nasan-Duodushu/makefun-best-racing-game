// The renderer: sky, hills and sun, the pseudo-3D road, roadside sprites, the
// cars, particles and the HUD — all on one canvas, no images, no network.
// The road is drawn back to front, one segment at a time, each projected from
// world space through the camera; anything the road has already covered is
// clipped by the running horizon line, so nearer road never draws over farther.

import { VIEW, ROAD, CAMERA_DEPTH, PLAYER_Z, RACE, SPEED_DISPLAY, PALETTE, FONT } from './config.js';
import { segmentAt, segmentPercent } from './track.js';

const SEG = ROAD.segmentLength;
const WIDTH = VIEW.width;
const HEIGHT = VIEW.height;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function exponentialFog(distance, density) {
  return 1 / Math.exp(distance * distance * density);
}

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = [];
  let skyOffset = 0;
  let hillOffset = 0;

  function resize() {
    const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
    canvas.width = Math.round(WIDTH * scale);
    canvas.height = Math.round(HEIGHT * scale);
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  function project(p, cameraX, cameraY, cameraZ) {
    p.camera.x = p.world.x - cameraX;
    p.camera.y = p.world.y - cameraY;
    p.camera.z = p.world.z - cameraZ;
    p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
    p.screen.x = Math.round(WIDTH / 2 + p.screen.scale * p.camera.x * WIDTH / 2);
    p.screen.y = Math.round(HEIGHT / 2 - p.screen.scale * p.camera.y * HEIGHT / 2);
    p.screen.w = Math.round(p.screen.scale * ROAD.roadWidth * WIDTH / 2);
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, HEIGHT * 0.55);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, HEIGHT * 0.55);
    // The low sun, hanging over the horizon the road runs into.
    const sunX = WIDTH * 0.62 + skyOffset * 40;
    const sunY = HEIGHT * 0.34;
    const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    sg.addColorStop(0, PALETTE.sunCore);
    sg.addColorStop(0.4, PALETTE.sun);
    sg.addColorStop(1, 'rgba(255, 180, 110, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 90, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHills() {
    // Two parallax ridges, drawn as sine silhouettes that slide with the road.
    for (const [base, amp, color, speed] of [
      [HEIGHT * 0.42, 26, PALETTE.hillFar, 0.4],
      [HEIGHT * 0.47, 34, PALETTE.hillNear, 0.8],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, HEIGHT * 0.55);
      for (let x = 0; x <= WIDTH; x += 16) {
        const y = base + Math.sin((x + hillOffset * speed * 900) * 0.004) * amp
          + Math.sin((x + hillOffset * speed * 500) * 0.011) * amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WIDTH, HEIGHT * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawSegment(x1, y1, w1, x2, y2, w2, fog, color) {
    const r1 = w1 / Math.max(6, 2 * ROAD.lanes);
    const r2 = w2 / Math.max(6, 2 * ROAD.lanes);
    const l1 = w1 / Math.max(32, 8 * ROAD.lanes);
    const l2 = w2 / Math.max(32, 8 * ROAD.lanes);
    // Grass.
    ctx.fillStyle = color.grass;
    ctx.fillRect(0, y2, WIDTH, y1 - y2);
    // Rumble strips and road.
    polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble);
    polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble);
    polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road);
    // Lane markers.
    if (color.lane) {
      const lw1 = (w1 * 2) / ROAD.lanes;
      const lw2 = (w2 * 2) / ROAD.lanes;
      const lx1 = x1 - w1 + lw1;
      const lx2 = x2 - w2 + lw2;
      for (let lane = 1; lane < ROAD.lanes; lane += 1) {
        const l1x = x1 - w1 + (lane * w1 * 2) / ROAD.lanes;
        const l2x = x2 - w2 + (lane * w2 * 2) / ROAD.lanes;
        polygon(ctx, l1x - l1 / 2, y1, l1x + l1 / 2, y1, l2x + l2 / 2, y2, l2x - l2 / 2, y2, color.lane);
      }
      void lx1; void lx2;
    }
    // Fog washes the far road out toward the horizon colour.
    if (fog < 1) {
      ctx.fillStyle = `rgba(242, 163, 94, ${((1 - fog) * 0.55).toFixed(3)})`;
      ctx.fillRect(0, y2, WIDTH, y1 - y2);
    }
  }

  function drawSprite(kind, screenX, screenY, scale, offset) {
    const s = scale * WIDTH / 2;
    if (s < 2) return;
    ctx.save();
    ctx.translate(screenX, screenY);
    if (kind === 'pine') {
      const h = s * 2.2;
      const w = s * 0.9;
      ctx.fillStyle = '#1d3320';
      ctx.fillRect(-w * 0.06, -h * 0.25, w * 0.12, h * 0.25);
      ctx.fillStyle = '#22452a';
      for (let i = 0; i < 3; i += 1) {
        const y = -h * (0.25 + i * 0.26);
        const ww = w * (1 - i * 0.24);
        ctx.beginPath();
        ctx.moveTo(0, y - h * 0.3);
        ctx.lineTo(-ww / 2, y);
        ctx.lineTo(ww / 2, y);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'cactus') {
      ctx.fillStyle = '#3f7a4a';
      const h = s * 1.4;
      const w = s * 0.28;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillRect(-w * 1.6, -h * 0.72, w * 0.7, h * 0.3);
      ctx.fillRect(w * 0.9, -h * 0.85, w * 0.7, h * 0.3);
    } else if (kind === 'rock') {
      ctx.fillStyle = '#5a4a52';
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.25, s * 0.55, s * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'billboard') {
      const w = s * 2.4;
      const h = s * 1.1;
      ctx.fillStyle = '#2c2438';
      ctx.fillRect(-w * 0.06, -h * 1.4, w * 0.12, h * 1.4);
      ctx.fillStyle = '#f2a35e';
      ctx.fillRect(-w / 2, -h * 2.4, w, h);
      ctx.fillStyle = '#241a30';
      ctx.font = `bold ${Math.max(6, s * 0.42)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DUSKLINE', 0, -h * 1.85);
    } else if (kind === 'gantry') {
      const w = s * 3.4;
      const h = s * 1.5;
      ctx.fillStyle = '#241a30';
      ctx.fillRect(-w / 2, -h * 2.6, w * 0.08, h * 2.6);
      ctx.fillRect(w / 2 - w * 0.08, -h * 2.6, w * 0.08, h * 2.6);
      ctx.fillStyle = '#e8e4d8';
      ctx.fillRect(-w / 2, -h * 2.6, w, h * 0.42);
      ctx.fillStyle = '#111111';
      for (let i = 0; i < 8; i += 1) {
        if (i % 2 === 0) ctx.fillRect(-w / 2 + (i * w) / 8, -h * 2.6, w / 8, h * 0.42);
      }
      ctx.fillStyle = '#ffb347';
      ctx.font = `bold ${Math.max(6, s * 0.5)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('DUSKLINE GP', 0, -h * 2.95);
    }
    ctx.restore();
  }

  function drawCarShape(screenX, screenY, scale, color, dark, worldWidth, worldHeight, opts = {}) {
    // worldWidth/worldHeight are road-world units; scale converts them to pixels.
    const w = worldWidth * scale * WIDTH / 2;
    const h = worldHeight * scale * WIDTH / 2;
    if (w < 4) return;
    const x = screenX - w / 2;
    const y = screenY - h;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(screenX, screenY + 2, w * 0.55, h * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: low wedge, wide at the back.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.42);
    ctx.lineTo(x + w * 0.08, y + h * 0.18);
    ctx.lineTo(x + w * 0.3, y + h * 0.08);
    ctx.lineTo(x + w * 0.7, y + h * 0.08);
    ctx.lineTo(x + w * 0.92, y + h * 0.18);
    ctx.lineTo(x + w, y + h * 0.42);
    ctx.lineTo(x + w, y + h * 0.86);
    ctx.lineTo(x, y + h * 0.86);
    ctx.closePath();
    ctx.fill();
    // Cabin / roofline, shaped by the car's silhouette.
    ctx.fillStyle = dark;
    ctx.beginPath();
    if (opts.van) {
      ctx.moveTo(x + w * 0.18, y + h * 0.14);
      ctx.lineTo(x + w * 0.82, y + h * 0.14);
      ctx.lineTo(x + w * 0.86, y + h * 0.42);
      ctx.lineTo(x + w * 0.14, y + h * 0.42);
    } else if (opts.pickup) {
      ctx.moveTo(x + w * 0.3, y + h * 0.1);
      ctx.lineTo(x + w * 0.58, y + h * 0.1);
      ctx.lineTo(x + w * 0.62, y + h * 0.4);
      ctx.lineTo(x + w * 0.26, y + h * 0.4);
    } else {
      ctx.moveTo(x + w * 0.32, y + h * 0.12);
      ctx.lineTo(x + w * 0.68, y + h * 0.12);
      ctx.lineTo(x + w * 0.76, y + h * 0.4);
      ctx.lineTo(x + w * 0.24, y + h * 0.4);
    }
    ctx.closePath();
    ctx.fill();
    // Spoiler.
    ctx.fillStyle = dark;
    ctx.fillRect(x + w * 0.06, y + h * 0.02, w * 0.88, h * 0.07);
    // Taillights; braking lights them up.
    ctx.fillStyle = opts.braking ? '#ff2e2e' : '#a33';
    ctx.fillRect(x + w * 0.1, y + h * 0.52, w * 0.2, h * 0.1);
    ctx.fillRect(x + w * 0.7, y + h * 0.52, w * 0.2, h * 0.1);
    if (opts.braking) {
      ctx.fillStyle = 'rgba(255, 60, 60, 0.25)';
      ctx.fillRect(x - w * 0.1, y + h * 0.4, w * 1.2, h * 0.35);
    }
    // Wheels.
    ctx.fillStyle = '#0c0c10';
    ctx.fillRect(x + w * 0.04, y + h * 0.78, w * 0.16, h * 0.2);
    ctx.fillRect(x + w * 0.8, y + h * 0.78, w * 0.16, h * 0.2);
    ctx.restore();
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.y -= dt * 40;
      p.size += dt * 30;
      const a = Math.max(0, p.life / p.maxLife) * 0.4;
      ctx.fillStyle = p.kind === 'spark' ? `rgba(255, 200, 90, ${a + 0.3})` : `rgba(220, 215, 205, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function text(str, x, y, size, color, align = 'left', weight = 700) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawHud(race, bestLap) {
    const s = race.state;
    const player = s.player;
    // Top-left: lap + position.
    panel(18, 16, 250, 86);
    text(`LAP ${Math.min(s.player.lap, RACE.laps)}/${RACE.laps}`, 34, 52, 30, PALETTE.text);
    text(ORDINALS[s.position - 1] ?? `${s.position}th`, 34, 86, 24, PALETTE.accent);
    text(`OF ${1 + s.cars.length}`, 150, 86, 16, PALETTE.muted, 'left', 600);
    // Top-right: race time + best lap.
    panel(WIDTH - 268, 16, 250, 86);
    text(fmtTime(s.time), WIDTH - 34, 52, 30, PALETTE.text, 'right');
    text(`BEST ${fmtTime(s.bestLap || bestLap || null)}`, WIDTH - 34, 86, 16, PALETTE.muted, 'right', 600);
    // Bottom-right: speed, big enough to read when the sheet is shrunk.
    panel(WIDTH - 268, HEIGHT - 96, 250, 80);
    const kmh = Math.round(player.speed * SPEED_DISPLAY);
    text(String(kmh), WIDTH - 96, HEIGHT - 34, 52, PALETTE.text, 'right');
    text('km/h', WIDTH - 34, HEIGHT - 34, 18, PALETTE.muted, 'right', 600);
    // Top-centre: race progress with every car as a dot on the line.
    const barX = WIDTH / 2 - 220;
    const barY = 44;
    const raceLength = RACE.laps * race.track.length;
    panel(barX - 12, barY - 14, 464, 30);
    ctx.fillStyle = '#3a2f4a';
    ctx.fillRect(barX, barY, 440, 6);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(barX, barY, 440 * Math.min(1, s.total / raceLength), 6);
    const dots = [{ total: s.total, color: '#19c2b8', me: true }];
    for (const car of s.cars) dots.push({ total: car.total, color: car.spec.color, me: false });
    for (const d of dots) {
      const f = Math.min(1, d.total / raceLength);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(barX + 440 * f, barY + 3, d.me ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      if (d.me) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(barX + 440 * f, barY + 3, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawCountdown(race) {
    const s = race.state;
    if (s.running || s.finished) return;
    const n = s.countdownShown;
    const cx = WIDTH / 2;
    const cy = HEIGHT * 0.3;
    for (let i = 0; i < 3; i += 1) {
      const lit = n <= 3 - i && n > 0;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    if (n > 0) text(String(n), cx, cy + 130, 84, PALETTE.text, 'center');
    else text('GO!', cx, cy + 130, 84, PALETTE.accent, 'center');
    text('DUSKLINE GP', cx, cy - 96, 26, PALETTE.accent, 'center', 600);
  }

  function drawTitle(race, bestLap) {
    ctx.fillStyle = 'rgba(10, 8, 22, 0.45)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    text('DUSKLINE GP', WIDTH / 2, HEIGHT * 0.3, 96, PALETTE.text, 'center');
    text('A THREE-LAP DUSK RACE · FIVE CARS · ONE HAIRPIN THAT BITES', WIDTH / 2, HEIGHT * 0.3 + 52, 22, PALETTE.accent, 'center', 600);
    text('ARROWS / WASD — DRIVE · SPACE — HANDBRAKE DRIFT · P — PAUSE · M — MUTE', WIDTH / 2, HEIGHT * 0.62, 20, PALETTE.muted, 'center', 600);
    text('PRESS ENTER TO RACE', WIDTH / 2, HEIGHT * 0.74, 30, PALETTE.text, 'center');
    if (bestLap) text(`BEST LAP ${fmtTime(bestLap)}`, WIDTH / 2, HEIGHT * 0.74 + 44, 18, PALETTE.muted, 'center', 600);
  }

  function drawResults(race) {
    const s = race.state;
    ctx.fillStyle = 'rgba(10, 8, 22, 0.55)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    panel(WIDTH / 2 - 260, HEIGHT * 0.2, 520, 340);
    text(s.position === 1 ? 'YOU WIN THE DUSKLINE' : `YOU FINISH ${ORDINALS[s.position - 1] ?? s.position}`, WIDTH / 2, HEIGHT * 0.2 + 62, 34, PALETTE.accent, 'center');
    text(`TOTAL  ${fmtTime(s.finishTime ?? s.time)}`, WIDTH / 2, HEIGHT * 0.2 + 122, 26, PALETTE.text, 'center', 600);
    text(`BEST LAP  ${fmtTime(s.bestLap)}`, WIDTH / 2, HEIGHT * 0.2 + 162, 22, PALETTE.text, 'center', 600);
    s.lapTimes.forEach((t, i) => {
      text(`LAP ${i + 1}   ${fmtTime(t)}`, WIDTH / 2, HEIGHT * 0.2 + 202 + i * 30, 18, PALETTE.muted, 'center', 600);
    });
    text('PRESS ENTER TO RACE AGAIN', WIDTH / 2, HEIGHT * 0.2 + 312, 20, PALETTE.text, 'center');
  }

  function draw(race, screen, dt, bestLap) {
    const track = race.track;
    const s = race.state;
    const player = s.player;

    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    // Camera follows the player along the loop.
    const playerSegment = segmentAt(track, player.z);
    const playerPercent = segmentPercent(player.z);
    const playerY = playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

    skyOffset += playerSegment.curve * (player.speed / RACE.maxSpeed) * dt * 0.02;
    hillOffset += playerSegment.curve * (player.speed / RACE.maxSpeed) * dt * 0.02;

    drawSky();
    drawHills();

    // --- road, back to front. ---
    const baseSegment = segmentAt(track, player.z);
    const basePercent = segmentPercent(player.z);
    const playerSegmentIndex = baseSegment.index;
    let maxy = HEIGHT;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const cameraZ = player.z - PLAYER_Z;
    for (let n = 0; n < ROAD.drawDistance; n += 1) {
      const segment = track.segments[(baseSegment.index + n) % track.segments.length];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = exponentialFog(n / ROAD.drawDistance, ROAD.fogDensity);
      segment.clip = maxy;
      const segZ = segment.index * SEG - (segment.looped ? track.length : 0);
      project(segment.p1, player.x * ROAD.roadWidth - x, playerY + ROAD.cameraHeight, cameraZ);
      project(segment.p2, player.x * ROAD.roadWidth - x - dx, playerY + ROAD.cameraHeight, cameraZ);
      x += dx;
      dx += segment.curve;
      if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxy) {
        continue;
      }
      const light = segment.color === 'light';
      drawSegment(
        segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w,
        segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w,
        segment.fog,
        {
          grass: light ? PALETTE.grassLight : PALETTE.grassDark,
          rumble: light ? PALETTE.rumbleLight : PALETTE.rumbleDark,
          road: light ? PALETTE.roadLight : PALETTE.roadDark,
          lane: light ? PALETTE.lane : null,
        },
      );
      maxy = segment.p2.screen.y;
    }

    // --- roadside sprites, far to near, clipped by the road's horizon. ---
    for (let n = ROAD.drawDistance - 1; n > 0; n -= 1) {
      const segment = track.segments[(baseSegment.index + n) % track.segments.length];
      if (!segment.sprites.length) continue;
      for (const sprite of segment.sprites) {
        const spriteScale = segment.p1.screen.scale;
        const destX = segment.p1.screen.x + spriteScale * sprite.offset * ROAD.roadWidth * WIDTH / 2;
        const destY = segment.p1.screen.y;
        if (destY > segment.clip) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, WIDTH, segment.clip);
        ctx.clip();
        drawSprite(sprite.kind, destX, destY, spriteScale, sprite.offset);
        ctx.restore();
      }
    }

    // --- finish line: a checkered band across the road at the gantry. ---
    const startSeg = track.segments[0];
    if (startSeg.p1.camera.z > CAMERA_DEPTH && startSeg.p1.screen.y < maxy) {
      const w = startSeg.p1.screen.w;
      const y = startSeg.p1.screen.y;
      for (let i = 0; i < 10; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#111' : '#eee';
        ctx.fillRect(startSeg.p1.screen.x - w + (i * 2 * w) / 10, y - 6, (2 * w) / 10, 6);
      }
    }

    // --- rival cars, far to near. ---
    const carsInView = [];
    for (const car of s.cars) {
      const rel = car.z - player.z;
      const relWrapped = rel < -track.length / 2 ? rel + track.length : rel;
      if (relWrapped < -SEG || relWrapped > ROAD.drawDistance * SEG) continue;
      const segment = segmentAt(track, car.z);
      carsInView.push({ car, segment, rel: relWrapped });
    }
    carsInView.sort((a, b) => b.rel - a.rel);
    for (const { car, segment } of carsInView) {
      const scale = segment.p1.screen.scale;
      const destX = segment.p1.screen.x + scale * car.offset * ROAD.roadWidth * WIDTH / 2;
      const destY = segment.p1.screen.y;
      if (destY > segment.clip) continue;
      const spec = car.spec;
      drawCarShape(destX, destY, scale, spec.color, spec.dark, spec.width * 5, spec.height * 5, {
        van: spec.name.includes('VAN'),
        pickup: spec.name.includes('PICKUP'),
        braking: false,
      });
    }

    // --- the player's car, planted at the bottom of the frame. ---
    if (screen !== SCREEN_TITLE) {
      const bounce = Math.sin(s.time * 31) * (player.speed / RACE.maxSpeed) * 1.5;
      const tilt = player.steer * 0.06;
      ctx.save();
      ctx.translate(WIDTH / 2, HEIGHT - 8 + bounce);
      ctx.rotate(tilt);
      ctx.translate(-WIDTH / 2, -(HEIGHT - 8 + bounce));
      drawCarShape(WIDTH / 2, HEIGHT - 8, CAMERA_DEPTH / PLAYER_Z, '#19c2b8', '#0e7d78', 480, 270, {
        braking: false,
      });
      ctx.restore();
    }

    // --- particles: drift smoke, off-road dust, bump sparks. ---
    if (player.drifting || player.offRoad) {
      for (let i = 0; i < 2; i += 1) {
        particles.push({
          x: WIDTH / 2 + (i === 0 ? -95 : 95) + (Math.random() - 0.5) * 24,
          y: HEIGHT - 44 - Math.random() * 16,
          size: 12 + Math.random() * 12,
          life: 0.7, maxLife: 0.7,
          kind: player.offRoad ? 'dust' : 'smoke',
        });
      }
    }
    if (player.bumped > 0.2) {
      particles.push({
        x: WIDTH / 2 + (Math.random() - 0.5) * 160, y: HEIGHT - 60,
        size: 3 + Math.random() * 4, life: 0.4, maxLife: 0.4, kind: 'spark',
      });
    }
    drawParticles(dt);

    // --- HUD and screens. ---
    if (screen === SCREEN_TITLE) {
      drawTitle(race, bestLap);
    } else {
      drawHud(race, bestLap);
      drawCountdown(race);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10, 8, 22, 0.5)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        text('PAUSED', WIDTH / 2, HEIGHT / 2, 56, PALETTE.text, 'center');
        text('P — RESUME', WIDTH / 2, HEIGHT / 2 + 48, 20, PALETTE.muted, 'center', 600);
      }
      if (screen === SCREEN_RESULTS) drawResults(race);
    }
  }

  return { draw, resize };
}
