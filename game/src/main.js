// Northlight Ferry — the shell that ties the fjord, the aeroplane, the
// painting and the sound together: keyboard and mouse in, physics stepped,
// scene drawn, sorties started and scored. Static files only, no network.

import { buildScatter, RINGS } from "./world.js";
import { MISSIONS, newFlight, stepFlight } from "./plane.js";
import { drawScene } from "./render.js";
import { drawHud } from "./hud.js";
import * as sound from "./audio.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const titleEl = document.getElementById("title");
const resultEl = document.getElementById("result");
const bannerEl = document.getElementById("banner");
const toastEl = document.getElementById("toast");
const scatter = buildScatter();

let S = newFlight(0);
S.mode = "title";
let particles = [];
let paused = false;
let toastUntil = 0;

function resize() {
  canvas.width = Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.6));
  canvas.height = Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.6));
}
window.addEventListener("resize", resize);
resize();

function toast(text, seconds = 2.6) {
  toastEl.textContent = text;
  toastEl.style.opacity = "1";
  toastUntil = performance.now() / 1000 + seconds;
}

function startMission(index) {
  S = newFlight(index);
  particles = [];
  paused = false;
  titleEl.classList.add("hidden");
  resultEl.classList.add("hidden");
  bannerEl.textContent = MISSIONS[index].name.toUpperCase();
  toast(MISSIONS[index].brief, 4.2);
  sound.startAudio();
}

document.querySelectorAll("[data-mission]").forEach((el) => {
  el.addEventListener("click", () => startMission(Number(el.dataset.mission)));
});
document.getElementById("againBtn").addEventListener("click", () => {
  resultEl.classList.add("hidden");
  titleEl.classList.remove("hidden");
  S.mode = "title";
  bannerEl.textContent = "";
});

// --- input: arrows and WASD-ish keys, mouse drag as a second yoke ---
const keys = new Set();
let drag = null;
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (S.mode === "title" && ["Digit1", "Digit2", "Digit3"].includes(e.code))
    startMission(Number(e.code.slice(-1)) - 1);
  if (S.mode !== "flying") return;
  if (e.code === "KeyC") {
    S.camera = S.camera === "chase" ? "cockpit" : "chase";
    toast(S.camera === "cockpit" ? "Cockpit — instruments lit" : "Chase view");
  }
  if (e.code === "KeyF") { S.flaps = !S.flaps; toast(S.flaps ? "Flaps down" : "Flaps up"); }
  if (e.code === "KeyG") { S.skisDown = !S.skisDown; toast(S.skisDown ? "Skis down" : "Skis up"); }
  if (e.code === "KeyP") { paused = !paused; toast(paused ? "Paused" : "Flying"); }
  if (e.code === "KeyM") toast(sound.toggleMute() ? "Sound off" : "Sound on");
  if (e.code === "KeyR") startMission(S.mission);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
canvas.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY };
  sound.startAudio();
});
window.addEventListener("pointermove", (e) => {
  if (drag) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; }
});
window.addEventListener("pointerup", () => { drag = null; });

function readInput() {
  let pitchIn = 0, rollIn = 0, throttleDelta = 0;
  if (keys.has("ArrowDown")) pitchIn += 1;    // pull back to climb
  if (keys.has("ArrowUp")) pitchIn -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) rollIn += 1;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) rollIn -= 1;
  if (keys.has("KeyW") || keys.has("ShiftLeft")) throttleDelta += 0.55;
  if (keys.has("KeyS") || keys.has("ControlLeft")) throttleDelta -= 0.55;
  if (drag && drag.dx !== undefined) {
    rollIn += Math.max(-1, Math.min(1, drag.dx / 130));
    pitchIn += Math.max(-1, Math.min(1, drag.dy / 130));
  }
  return { pitchIn, rollIn, throttleDelta, brake: keys.has("KeyB") || keys.has("Space") };
}

// Sparks where a ring was threaded, snow spray off the skis on rollout.
function burst(x, y, z, colour, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
    particles.push({
      x: x + Math.cos(a) * r, y: y + (Math.random() - 0.5) * 8,
      z: z + Math.sin(a) * r,
      vx: Math.cos(a) * 7, vy: -4, vz: Math.sin(a) * 7 + 3,
      life: 0.9 + Math.random() * 0.7, colour,
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev === "ring") {
      const ring = RINGS[S.nextRing - 1];
      burst(ring.x, ring.y, ring.z, "#ffd250", 42, 40);
      sound.ringChime(S.ringsHit);
      toast(`Ring ${S.ringsHit} threaded — the village lights are closer`);
    } else if (ev === "miss") {
      sound.missBuzz();
      toast("Missed that ring — the next one still counts");
    } else if (ev === "ringsDone") {
      toast("Every ring threaded. Now the ice strip, gentle on the skis.", 4);
    } else if (ev === "stall") {
      sound.stallHorn();
    } else if (ev === "touchdown") {
      sound.touchdownThump(S.quality === "a thump");
      burst(S.x, S.y, S.z, "#eaf4ff", 30, 9);
      toast(`Touchdown — ${S.quality}. Brake with B.`);
    } else if (ev === "crash") {
      sound.crashNoise();
      burst(S.x, S.y, S.z + 4, "#ff9a5e", 60, 16);
    } else if (ev === "result") {
      showResult();
    }
  }
}

function showResult() {
  const b = S.breakdown;
  const stamp = S.crashed ? "DOWN IN THE SNOW"
    : S.ringsHit === S.ringGoal ? "MEDICINE DELIVERED"
    : "DELIVERED, MOSTLY";
  document.getElementById("resultStamp").textContent = stamp;
  const minutes = Math.floor(S.time / 60), seconds = Math.round(S.time % 60);
  document.getElementById("resultNote").innerHTML =
    `${S.crashed
      ? "The fjord keeps her tonight, but the rescue boat found the pilot waving from the wing."
      : `She settled onto the ice like ${S.quality}, and the clinic lamp came on.`}<br>` +
    `Rings ${S.ringsHit}/${S.ringGoal} · time ${minutes}:${String(seconds).padStart(2, "0")} · ` +
    `fuel left ${Math.round(S.fuel)}% · hull ${Math.round(S.hull)}%<br>` +
    `Rings ${b.ringPoints} + landing ${b.landingPoints} + fuel ${b.fuelPoints} + ` +
    `hull ${b.hullPoints} + time ${b.timePoints} = <b>${S.score} points</b>`;
  resultEl.classList.remove("hidden");
  if (!S.crashed) sound.fanfare();
}

// Screenshot staging (?shot=ring|cockpit|runway|title): park the aeroplane
// at a handsome moment of the sortie so the maker's screenshots are real
// renders of the game at its best, exactly as a player would see it.
function stageShot(name) {
  if (name === "title") {
    Object.assign(S, { mode: "title", x: -40, y: 1500, z: 300, heading: 0.05,
      pitch: 0.02, roll: -0.16, speed: 48, camera: "chase", ringGoal: 0,
      nextRing: 0, ringsHit: 0 });
    return;
  }
  startMission(0);
  if (name === "ring") {
    Object.assign(S, { x: 118, y: 1020, z: 294, heading: 0.19, pitch: 0.03,
      roll: -0.3, speed: 49, nextRing: 1, ringsHit: 1, camera: "chase" });
  } else if (name === "cockpit") {
    Object.assign(S, { x: 38, y: 2040, z: 328, heading: 0.25, pitch: -0.02,
      roll: 0.18, speed: 51, nextRing: 3, ringsHit: 3, camera: "cockpit" });
  } else if (name === "runway") {
    Object.assign(S, { x: 96, y: 4160, z: 132, heading: 0.02, pitch: -0.07,
      roll: 0.05, speed: 36, throttle: 0.34, flaps: true, skisDown: true,
      nextRing: 6, ringsHit: 6, camera: "chase" });
  }
  bannerEl.textContent = "";
  toastEl.style.opacity = "0";
}
const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(shot);

// On the title screen she flies herself in a slow circle over the fjord,
// so the menu already shows the game alive behind the mission cards.
let last = performance.now() / 1000;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  const dt = Math.min(0.05, now - last);
  last = now;
  if (toastUntil && now > toastUntil) { toastEl.style.opacity = "0"; toastUntil = 0; }

  if (S.mode === "title") {
    S.heading += dt * 0.055;
    S.roll = -0.34;
    S.x += Math.sin(S.heading) * 44 * dt;
    S.y += Math.cos(S.heading) * 44 * dt;
    S.z = 300 + Math.sin(now * 0.24) * 26;
    if (S.y > 4300 || S.y < 500) S.y = 2400;
  } else if (S.mode === "flying" && !paused && !shot) {
    // Two half-steps keep the ground contact honest at low frame rates.
    handleEvents(stepFlight(S, readInput(), dt / 2));
    handleEvents(stepFlight(S, readInput(), dt / 2));
    if (S.landed && S.speed > 6 && Math.random() < 0.6)
      burst(S.x, S.y - 6, S.z - 1, "#eaf4ff", 3, 4);
  }
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vz -= 6 * dt; p.life -= dt * 0.8;
  }
  particles = particles.filter((p) => p.life > 0);

  drawScene(ctx, canvas.width, canvas.height, S, scatter, now, particles);
  drawHud(ctx, canvas.width, canvas.height, S, now);
  sound.updateAudio(S);
}
requestAnimationFrame(frame);

// A handle for the maker's playtest harness; harmless in play.
window.__northlight = { get S() { return S; }, startMission };
