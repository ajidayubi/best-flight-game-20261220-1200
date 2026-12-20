// The heads-up display: altitude, speed and heading tapes, ring pips, a
// fuel bar, a pointer to the next ring (or the ice strip), and the warnings
// a pilot needs before the fjord teaches the lesson the hard way.

import { RINGS, WORLD } from "./world.js";
import { headingDeg } from "./plane.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function tape(ctx, x, y, w, h, label, value, unit, frac) {
  ctx.save();
  ctx.fillStyle = "rgba(8,20,40,0.62)";
  ctx.strokeStyle = "rgba(140,220,255,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill(); ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#8fd8ff";
  ctx.font = "600 11px Trebuchet MS";
  ctx.fillText(label, x + w / 2, y + 16);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 25px Trebuchet MS";
  ctx.fillText(value, x + w / 2, y + 44);
  ctx.fillStyle = "#bcd9f5";
  ctx.font = "11px Trebuchet MS";
  ctx.fillText(unit, x + w / 2, y + 60);
  // A slim fill bar under the number so trends read at a glance.
  ctx.fillStyle = "rgba(140,220,255,0.25)";
  ctx.fillRect(x + 10, y + h - 9, w - 20, 4);
  ctx.fillStyle = "#7dffc4";
  ctx.fillRect(x + 10, y + h - 9, (w - 20) * clamp(frac, 0, 1), 4);
  ctx.restore();
}

export function drawHud(ctx, W, H, S, t) {
  if (S.mode === "title") return;
  const knots = Math.round(S.speed * 1.944);
  const feet = Math.round(S.z * 3.281);
  const hdg = Math.round(headingDeg(S));
  tape(ctx, 18, 18, 104, 82, "SPEED", String(knots), "knots", knots / 170);
  tape(ctx, W - 122, 18, 104, 82, "ALTITUDE", String(feet), "feet", feet / 1600);
  tape(ctx, W / 2 - 52, 18, 104, 82, "HEADING",
    String(hdg).padStart(3, "0") + "°", headingWord(hdg), hdg / 360);

  // Ring pips: gold for the next ring, green once threaded, dim ahead.
  const pipY = 122, pipX = W / 2 - (S.ringGoal - 1) * 17;
  for (let i = 0; i < S.ringGoal; i++) {
    const x = pipX + i * 34;
    ctx.beginPath(); ctx.arc(x, pipY, 10, 0, 7);
    ctx.fillStyle = i < S.nextRing ? "rgba(87,255,168,0.9)"
      : i === S.nextRing ? `rgba(255,205,80,${0.7 + 0.3 * Math.sin(t * 4)})`
      : "rgba(20,44,80,0.75)";
    ctx.fill();
    ctx.strokeStyle = "rgba(220,240,255,0.8)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = i === S.nextRing ? "#4a3200" : "#eaf4ff";
    ctx.font = "bold 11px Trebuchet MS"; ctx.textAlign = "center";
    ctx.fillText(String(i + 1), x, pipY + 4);
  }
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "600 14px Trebuchet MS";
  ctx.fillText(S.nextRing < S.ringGoal
    ? `Ring ${S.nextRing + 1} of ${S.ringGoal}`
    : "All rings threaded — land on the ice strip", W / 2, pipY + 32);

  // Fuel and hull, bottom left; throttle, bottom right.
  bar(ctx, 18, H - 64, 170, "FUEL", S.fuel / 100, S.fuel < 18 ? "#ff7a5e" : "#ffb84e");
  bar(ctx, 18, H - 36, 170, "HULL", S.hull / 100, S.hull < 40 ? "#ff7a5e" : "#7dffc4");
  bar(ctx, W - 188, H - 64, 170, "THROTTLE", S.throttle, "#8fd8ff");
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "600 13px Trebuchet MS"; ctx.textAlign = "right";
  ctx.fillText(`FLAPS ${S.flaps ? "DOWN" : "UP"} · SKIS ${S.skisDown ? "DOWN" : "UP"}`,
    W - 18, H - 22);

  drawObjectivePointer(ctx, W, H, S, t);
  drawWarnings(ctx, W, H, S, t);
}

function headingWord(hdg) {
  const words = ["north", "north-east", "east", "south-east",
    "south", "south-west", "west", "north-west"];
  return words[Math.round(hdg / 45) % 8];
}

function bar(ctx, x, y, w, label, frac, colour) {
  ctx.save();
  ctx.fillStyle = "rgba(8,20,40,0.62)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 22, 7); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, (w - 6) * clamp(frac, 0, 1), 16, 5);
  ctx.fill();
  ctx.fillStyle = "#0a1830";
  ctx.font = "bold 11px Trebuchet MS"; ctx.textAlign = "left";
  ctx.fillText(label, x + 9, y + 15);
  ctx.restore();
}

// An arrow at the screen edge of the view pointing at the next ring, or at
// the threshold once the rings are done, with the distance in metres.
function drawObjectivePointer(ctx, W, H, S, t) {
  const target = S.nextRing < S.ringGoal
    ? RINGS[S.nextRing]
    : { x: WORLD.runway.x, y: WORLD.runway.y0 + 120, z: 30 };
  const dx = target.x - S.x, dy = target.y - S.y;
  const dist = Math.round(Math.hypot(dx, dy));
  const bearing = Math.atan2(dx, dy);
  let rel = bearing - S.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const px = W / 2 + clamp(Math.tan(rel), -1.4, 1.4) * W * 0.34;
  const py = H * 0.3 + clamp((S.z - target.z) / 6, -70, 90);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(clamp(rel, -1.2, 1.2));
  ctx.fillStyle = S.nextRing < S.ringGoal ? "#ffd250" : "#57ffa8";
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(11, 9); ctx.lineTo(0, 3); ctx.lineTo(-11, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px Trebuchet MS"; ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 5;
  ctx.fillText(`${dist} m`, px, py + 34);
  ctx.shadowBlur = 0;
}

function drawWarnings(ctx, W, H, S, t) {
  const warn = [];
  if (S.stalled) warn.push(["STALL — NOSE DOWN, ADD POWER", "#ff5a4e"]);
  if (S.fuel <= 0) warn.push(["TANK DRY — GLIDE HER IN", "#ff5a4e"]);
  else if (S.fuel < 15) warn.push(["LOW FUEL", "#ffb84e"]);
  if (S.nextRing >= S.ringGoal && !S.skisDown && S.z < 220)
    warn.push(["SKIS UP — PRESS G BEFORE LANDING", "#ffb84e"]);
  if (S.hull < 40 && !S.crashed) warn.push(["AIRFRAME HURT — LAND GENTLE", "#ffb84e"]);
  warn.forEach(([text, colour], i) => {
    if (Math.sin(t * 6) < -0.55 && colour === "#ff5a4e") return;
    ctx.fillStyle = colour;
    ctx.font = "bold 21px Trebuchet MS"; ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 7;
    ctx.fillText(text, W / 2, H * 0.24 + i * 30);
    ctx.shadowBlur = 0;
  });
}
