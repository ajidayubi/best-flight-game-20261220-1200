// Painting Northlight Ferry: a twilight sky with aurora ribbons, a projected
// terrain mesh of the frozen fjord, villages with lit windows, the lantern
// rings, the ice strip, and the little red ski-plane — from behind her in
// chase view, or over a lamplit instrument panel in the cockpit.

import { RINGS, WORLD, LIGHTHOUSE, terrainHeight, fjordCentre } from "./world.js";
import { headingDeg } from "./plane.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Camera basis from heading/pitch/roll, plus the pinhole projection.
export function makeCamera(S, W, H) {
  const chase = S.camera === "chase";
  const back = chase ? 46 : 0, up = chase ? 13 : 2.4;
  const pitch = S.pitch * (chase ? 0.5 : 0.92);
  const F = [Math.sin(S.heading) * Math.cos(pitch),
             Math.cos(S.heading) * Math.cos(pitch), Math.sin(pitch)];
  let R = [Math.cos(S.heading), -Math.sin(S.heading), 0];
  let U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
  const roll = S.roll * (chase ? 0.55 : 0.96);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const R2 = R.map((v, i) => v * cr - U[i] * sr);
  const U2 = R.map((v, i) => v * sr + U[i] * cr);
  R = R2; U = U2;
  const cam = [S.x - F[0] * back, S.y - F[1] * back, S.z - F[2] * back + up];
  const f = H * 0.98;
  return {
    cam, F, R, U,
    project(x, y, z) {
      const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
      const cz = dx * F[0] + dy * F[1] + dz * F[2];
      if (cz < 4) return null;
      const cx = dx * R[0] + dy * R[1] + dz * R[2];
      const cy = dx * U[0] + dy * U[1] + dz * U[2];
      return { x: W / 2 + f * cx / cz, y: H * 0.52 - f * cy / cz, z: cz, s: f / cz };
    },
  };
}

const STARS = Array.from({ length: 240 }, (_, i) => ({
  x: (Math.sin(i * 127.1) * 43758.5) % 1, y: (Math.sin(i * 311.7) * 12543.8) % 1,
  r: 0.6 + ((i * 37) % 10) / 7, tw: i * 1.37,
}));

function drawSky(ctx, W, H, S, t) {
  const storm = S.mission === 2;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, storm ? "#0b1626" : "#081233");
  g.addColorStop(0.42, storm ? "#16324a" : "#173a63");
  g.addColorStop(0.68, "#2d6a7d");
  g.addColorStop(0.84, "#c97e5a");
  g.addColorStop(1, "#e8a06a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Stars fade as the horizon glow rises.
  for (const st of STARS) {
    const sx = Math.abs(st.x) * W, sy = Math.abs(st.y) * H * 0.55;
    const a = (0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + st.tw))) * (1 - sy / (H * 0.62));
    ctx.fillStyle = `rgba(230,242,255,${clamp(a, 0, 1) * (storm ? 0.35 : 0.95)})`;
    ctx.beginPath(); ctx.arc(sx, sy, st.r, 0, 7); ctx.fill();
  }

  // The moon, low and bright over the east peaks.
  const mx = W * 0.8, my = H * 0.16;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 120);
  halo.addColorStop(0, "rgba(240,248,255,0.55)");
  halo.addColorStop(1, "rgba(240,248,255,0)");
  ctx.fillStyle = halo; ctx.fillRect(mx - 120, my - 120, 240, 240);
  ctx.fillStyle = "#f4f8ff";
  ctx.beginPath(); ctx.arc(mx, my, 26, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(190,205,225,0.5)";
  ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 9, my + 8, 4, 0, 7); ctx.fill();

  // Aurora ribbons: three curtains of green light with violet hems,
  // rippling slowly. They are the whole reason to fly at this hour.
  if (!storm) {
    for (let band = 0; band < 3; band++) {
      const baseY = H * (0.1 + band * 0.09);
      const amp = 26 + band * 14, phase = t * (0.16 + band * 0.05) + band * 2.1;
      for (let pass = 0; pass < 3; pass++) {
        ctx.beginPath();
        for (let x = -40; x <= W + 40; x += 26) {
          const y = baseY + Math.sin(x / 330 + phase) * amp
            + Math.sin(x / 97 + phase * 1.7) * 11 + pass * 17;
          x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        const grad = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 90);
        grad.addColorStop(0, `rgba(90,255,190,${0.16 - pass * 0.04})`);
        grad.addColorStop(0.7, `rgba(70,220,170,${0.1 - pass * 0.025})`);
        grad.addColorStop(1, "rgba(160,90,255,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 34 - pass * 8;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      // Vertical rays hanging from the curtain, brightening in waves.
      for (let x = 0; x < W; x += 14) {
        const topY = baseY + Math.sin(x / 330 + phase) * amp
          + Math.sin(x / 97 + phase * 1.7) * 11;
        const rayLen = 60 + 70 * (0.5 + 0.5 * Math.sin(x / 61 + phase * 2.3));
        const a = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(x / 43 - phase * 3.1));
        const rg = ctx.createLinearGradient(0, topY, 0, topY + rayLen);
        rg.addColorStop(0, `rgba(110,255,200,${a})`);
        rg.addColorStop(1, "rgba(150,90,255,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(x, topY, 7, rayLen);
      }
    }
  }
}

// Terrain colour by height and slope: blue ice, white shore, dark pine
// slopes, grey rock, and snow peaks catching the last pink light.
function groundColour(x, y, h, slope) {
  let c;
  if (h < 7) c = mix([158, 198, 228], [214, 234, 248], 0.5 + 0.5 * Math.sin(x / 150 + y / 210));
  else if (h < 30) c = [228, 238, 248];
  else if (h < 175) c = mix([36, 78, 72], [74, 118, 94], clamp(h / 175, 0, 1));
  else if (h < 330) c = mix([86, 96, 110], [150, 158, 172], (h - 175) / 155);
  else c = mix([238, 242, 250], [255, 214, 196], clamp((h - 330) / 420, 0, 1));
  const shade = clamp(1 - slope * 0.55, 0.55, 1.06);
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

function drawTerrain(ctx, W, H, S, cam) {
  const step = 72, span = 1520;
  const x0 = Math.round((S.x - span) / step) * step;
  const y0 = Math.round((S.y - span) / step) * step;
  const quads = [];
  const fog = S.mission === 2 ? [96, 118, 140] : [58, 92, 128];
  for (let gy = y0; gy < S.y + span; gy += step) {
    for (let gx = x0; gx < S.x + span; gx += step) {
      const pts = [[gx, gy], [gx + step, gy], [gx + step, gy + step], [gx, gy + step]]
        .map(([x, y]) => {
          const h = terrainHeight(x, y);
          const p = cam.project(x, y, h);
          return p && { ...p, wx: x, wy: y, h };
        });
      if (pts.some((p) => !p)) continue;
      const depth = pts.reduce((a, p) => a + p.z, 0) / 4;
      if (depth > 3400) continue;
      quads.push({ pts, depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const cx = q.pts.reduce((a, p) => a + p.wx, 0) / 4;
    const cy = q.pts.reduce((a, p) => a + p.wy, 0) / 4;
    const ch = q.pts.reduce((a, p) => a + p.h, 0) / 4;
    const slope = clamp(Math.abs(q.pts[0].h - q.pts[2].h) / step, 0, 1);
    let c = groundColour(cx, cy, ch, slope);
    c = mix(c, fog, clamp((q.depth - 700) / 2600, 0, 0.88));
    ctx.fillStyle = css(c);
    ctx.beginPath();
    q.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.fill();
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, S, cam, t) {
  const r = WORLD.runway;
  const corners = [
    cam.project(r.x - r.halfWidth, r.y0, r.z), cam.project(r.x + r.halfWidth, r.y0, r.z),
    cam.project(r.x + r.halfWidth, r.y1, r.z), cam.project(r.x - r.halfWidth, r.y1, r.z),
  ];
  poly(ctx, corners, "rgba(38,62,92,0.92)");
  // Centreline dashes and threshold bars.
  for (let y = r.y0 + 30; y < r.y1 - 20; y += 64) {
    poly(ctx, [cam.project(r.x - 1.6, y, r.z + 0.3), cam.project(r.x + 1.6, y, r.z + 0.3),
      cam.project(r.x + 1.6, y + 30, r.z + 0.3), cam.project(r.x - 1.6, y + 30, r.z + 0.3)],
      "rgba(240,248,255,0.85)");
  }
  for (let i = -2; i <= 2; i++) {
    const bx = r.x + i * 12;
    poly(ctx, [cam.project(bx - 3, r.y0 + 8, r.z + 0.3), cam.project(bx + 3, r.y0 + 8, r.z + 0.3),
      cam.project(bx + 3, r.y0 + 52, r.z + 0.3), cam.project(bx - 3, r.y0 + 52, r.z + 0.3)],
      "rgba(240,248,255,0.9)");
  }
  // Amber edge lights, and green threshold lights that say "land here".
  for (let y = r.y0; y <= r.y1; y += 68) {
    for (const side of [-1, 1]) {
      const p = cam.project(r.x + side * (r.halfWidth + 5), y, r.z + 1.6);
      if (!p) continue;
      const rad = clamp(2.4 * p.s, 1.2, 7);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 4);
      glow.addColorStop(0, "rgba(255,196,92,0.95)");
      glow.addColorStop(1, "rgba(255,196,92,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * 4, 0, 7); ctx.fill();
    }
  }
  for (let i = -3; i <= 3; i++) {
    const p = cam.project(r.x + i * 10, r.y0 - 4, r.z + 1.6);
    if (!p) continue;
    ctx.fillStyle = Math.sin(t * 3) > -0.4 ? "#57ffa8" : "#1d7a4a";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.2 * p.s, 1.2, 6), 0, 7); ctx.fill();
  }
}

function drawObjects(ctx, S, cam, scatter, t) {
  const items = [];
  const push = (x, y, z, draw) => {
    const p = cam.project(x, y, z);
    if (p && p.z < 3000) items.push({ z: p.z, draw: () => draw(p) });
  };
  for (const tr of scatter.trees) {
    if (Math.abs(tr.y - S.y) > 1900 || Math.abs(tr.x - S.x) > 1900) continue;
    push(tr.x, tr.y, tr.z, (p) => {
      const h = 17 * tr.s * p.s, w = 6.4 * tr.s * p.s;
      if (h < 2) return;
      ctx.fillStyle = "rgba(16,44,40,0.96)";
      for (let tier = 0; tier < 3; tier++) {
        const ty = p.y - h * tier * 0.3, tw = w * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - tw, ty); ctx.lineTo(p.x + tw, ty);
        ctx.lineTo(p.x + tr.lean * h, ty - h * 0.52); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "rgba(240,248,255,0.85)";
      ctx.beginPath(); ctx.arc(p.x + tr.lean * h, p.y - h * 1.06, Math.max(1, w * 0.16), 0, 7); ctx.fill();
    });
  }
  for (const hs of scatter.houses) {
    push(hs.x, hs.y, hs.z, (p) => {
      const w = hs.w * p.s, h = hs.h * p.s;
      if (w < 3) return;
      ctx.fillStyle = hs.paint;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = "#eef4fb";
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h); ctx.lineTo(p.x + w * 0.62, p.y - h);
      ctx.lineTo(p.x, p.y - h * 1.75); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,205,110,0.98)";
      const ww = Math.max(1.4, w * 0.13);
      ctx.fillRect(p.x - w * 0.3, p.y - h * 0.62, ww, ww * 1.2);
      ctx.fillRect(p.x + w * 0.16, p.y - h * 0.62, ww, ww * 1.2);
      const glow = ctx.createRadialGradient(p.x, p.y - h * 0.5, 0, p.x, p.y - h * 0.5, w * 1.5);
      glow.addColorStop(0, "rgba(255,190,100,0.20)");
      glow.addColorStop(1, "rgba(255,190,100,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.5, w * 1.5, 0, 7); ctx.fill();
    });
  }
  for (const bt of scatter.boats) {
    push(bt.x, bt.y, bt.z, (p) => {
      const w = 15 * p.s;
      if (w < 3) return;
      ctx.fillStyle = bt.hue < 0.5 ? "#7a3b2e" : "#33566b";
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x + w * 0.34, p.y - w * 0.22); ctx.lineTo(p.x - w * 0.34, p.y - w * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(220,232,245,0.9)"; ctx.lineWidth = Math.max(1, p.s * 0.5);
      ctx.beginPath(); ctx.moveTo(p.x, p.y - w * 0.2); ctx.lineTo(p.x, p.y - w * 1.15); ctx.stroke();
    });
  }
  // The lighthouse on Lantern Point, sweeping its beam over the ice.
  const lh = LIGHTHOUSE, lz = terrainHeight(lh.x, lh.y);
  push(lh.x, lh.y, lz, (p) => {
    const h = lh.height * p.s, w = 9 * p.s;
    if (h < 4) return;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#f2f5f9" : "#c23b2e";
      ctx.fillRect(p.x - w / 2 + i * w * 0.05, p.y - h * (i + 1) / 4, w - i * w * 0.1, h / 4);
    }
    ctx.fillStyle = "#22304a";
    ctx.fillRect(p.x - w * 0.42, p.y - h - w * 0.7, w * 0.84, w * 0.7);
    const lampY = p.y - h - w * 0.35;
    const beamA = t * 0.55;
    const bx = p.x + Math.cos(beamA) * w * 26, by = lampY + Math.sin(beamA) * w * 3.2;
    const beam = ctx.createLinearGradient(p.x, lampY, bx, by);
    beam.addColorStop(0, "rgba(255,240,190,0.5)");
    beam.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(p.x, lampY - w * 0.3); ctx.lineTo(bx, by - w * 2.4);
    ctx.lineTo(bx, by + w * 2.4); ctx.lineTo(p.x, lampY + w * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, w * 0.3), 0, 7); ctx.fill();
  });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw();
}

function drawRings(ctx, S, cam, t) {
  RINGS.forEach((ring, i) => {
    if (i >= S.ringGoal) return;
    const state = i < S.nextRing ? "done" : i === S.nextRing ? "next" : "later";
    const pts = [];
    for (let a = 0; a <= 40; a++) {
      const th = a / 40 * Math.PI * 2;
      const p = cam.project(ring.x + Math.cos(th) * WORLD.ringRadius, ring.y,
        ring.z + Math.sin(th) * WORLD.ringRadius);
      if (!p) return;
      pts.push(p);
    }
    const depth = pts[0].z;
    const pulse = state === "next" ? 0.75 + 0.25 * Math.sin(t * 4) : 1;
    const colour = state === "done" ? "rgba(90,255,170,0.35)"
      : state === "next" ? `rgba(255,205,80,${0.95 * pulse})`
      : "rgba(110,225,255,0.55)";
    // Lantern bulbs around the hoop, then the hoop itself, glowing.
    ctx.save();
    ctx.shadowColor = colour; ctx.shadowBlur = state === "next" ? 22 : 9;
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(1500 / depth, 1.6, 9);
    ctx.beginPath();
    pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();
    for (let b = 0; b < 12; b++) {
      const p = pts[Math.floor(b / 12 * 40)];
      ctx.fillStyle = state === "next" ? "#ffe9a8" : colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(420 / depth, 1.2, 5), 0, 7); ctx.fill();
    }
    if (state === "next") {
      // A pillar of light so the next ring can be found from far off.
      const top = cam.project(ring.x, ring.y, ring.z + 340);
      const bot = cam.project(ring.x, ring.y, 0);
      if (top && bot) {
        const g = ctx.createLinearGradient(0, top.y, 0, bot.y);
        g.addColorStop(0, "rgba(255,214,110,0)");
        g.addColorStop(1, "rgba(255,214,110,0.17)");
        ctx.fillStyle = g;
        const wdt = clamp(5200 / depth, 3, 30);
        ctx.fillRect(bot.x - wdt / 2, top.y, wdt, bot.y - top.y);
      }
    }
  });
}

// The aeroplane herself, drawn in screen space for the chase view: high wing,
// cream fuselage with a red cheatline, skis, a blurred prop and nav lights.
function drawPlane(ctx, W, H, S, t) {
  const cx = W / 2, cy = H * 0.56 + S.pitch * 60;
  const u = Math.min(W, H) / 780;               // one unit of plane
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-S.roll * 0.45);
  ctx.scale(u, u);
  // Landing-light beam reaching ahead and down.
  const beam = ctx.createLinearGradient(0, 10, 0, 330);
  beam.addColorStop(0, "rgba(255,244,200,0.30)");
  beam.addColorStop(1, "rgba(255,244,200,0)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-14, 16); ctx.lineTo(14, 16); ctx.lineTo(150, 340); ctx.lineTo(-150, 340);
  ctx.closePath(); ctx.fill();
  // Tail feathers first, then the wing, then the body over both.
  ctx.fillStyle = "#c23b2e";
  ctx.beginPath();                               // horizontal stabiliser
  ctx.moveTo(-118, 44); ctx.lineTo(118, 44); ctx.lineTo(88, 66); ctx.lineTo(-88, 66);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();                               // fin
  ctx.moveTo(-16, 52); ctx.lineTo(16, 52); ctx.lineTo(10, -34); ctx.lineTo(-24, -30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f4ead8";
  ctx.font = "bold 25px Trebuchet MS"; ctx.textAlign = "center";
  ctx.fillText("NF", -4, 22);
  // Main wing with white tips and red centre section.
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, "#f4ead8"); wing.addColorStop(0.16, "#c23b2e");
  wing.addColorStop(0.5, "#d8483a"); wing.addColorStop(0.84, "#c23b2e");
  wing.addColorStop(1, "#f4ead8");
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-268, -38); ctx.lineTo(268, -38); ctx.lineTo(238, -8); ctx.lineTo(-238, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(90,20,16,0.55)"; ctx.lineWidth = 2;
  for (const ax of [-190, -120, 120, 190]) {
    ctx.beginPath(); ctx.moveTo(ax, -37); ctx.lineTo(ax * 0.94, -9); ctx.stroke();
  }
  if (S.flaps) {                                 // flaps droop behind the wing
    ctx.fillStyle = "#a83228";
    ctx.fillRect(-150, -8, 96, 13); ctx.fillRect(54, -8, 96, 13);
  }
  // Struts down to the fuselage and skis.
  ctx.strokeStyle = "#8e2f26"; ctx.lineWidth = 5;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 150, -14); ctx.lineTo(s * 34, 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 34, 52); ctx.lineTo(s * 52, 96); ctx.stroke();
  }
  // Fuselage: a rounded cream body tapering to the tail.
  const body = ctx.createLinearGradient(0, -46, 0, 78);
  body.addColorStop(0, "#fdf6e9"); body.addColorStop(0.55, "#f0e2cc");
  body.addColorStop(1, "#cbb894");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(40, -54, 46, -6, 34, 38);
  ctx.bezierCurveTo(26, 66, 12, 84, 0, 88);
  ctx.bezierCurveTo(-12, 84, -26, 66, -34, 38);
  ctx.bezierCurveTo(-46, -6, -40, -54, 0, -58);
  ctx.fill();
  ctx.fillStyle = "#c23b2e";                     // cheatline
  ctx.beginPath();
  ctx.moveTo(-37, 18); ctx.quadraticCurveTo(0, 30, 37, 18);
  ctx.lineTo(33, 40); ctx.quadraticCurveTo(0, 52, -33, 40);
  ctx.closePath(); ctx.fill();
  // Cabin windows, warm with lamplight.
  ctx.fillStyle = "#274b6b";
  ctx.beginPath();
  ctx.moveTo(-27, -34); ctx.quadraticCurveTo(0, -44, 27, -34);
  ctx.lineTo(25, -8); ctx.quadraticCurveTo(0, -16, -25, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,214,140,0.85)";
  ctx.fillRect(-19, -27, 13, 12); ctx.fillRect(7, -27, 13, 12);
  // Skis on their legs, or tucked away.
  if (S.skisDown) {
    ctx.fillStyle = "#5a4632";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 52 - 9, 118); ctx.lineTo(s * 52 + 9, 118);
      ctx.lineTo(s * 52 + 13, 96); ctx.quadraticCurveTo(s * 52, 88, s * 52 - 13, 96);
      ctx.closePath(); ctx.fill();
    }
  }
  // Propeller disc, spinner, and blinking nav lights.
  ctx.fillStyle = "rgba(230,238,248,0.16)";
  ctx.beginPath(); ctx.ellipse(0, -62, 96, 15, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(240,246,255,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -62, 96, 15, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = "#8e2f26";
  ctx.beginPath(); ctx.ellipse(0, -62, 13, 9, 0, 0, 7); ctx.fill();
  const blink = Math.sin(t * 5.2) > 0.55;
  ctx.fillStyle = blink ? "#ff5a4e" : "#7a2018";
  ctx.beginPath(); ctx.arc(-266, -26, 6, 0, 7); ctx.fill();
  ctx.fillStyle = blink ? "#57ffa8" : "#1d7a4a";
  ctx.beginPath(); ctx.arc(266, -26, 6, 0, 7); ctx.fill();
  if (blink) {
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.arc(0, 88, 5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// One round gauge with a lit face, tick marks, a needle and a label.
function gauge(ctx, x, y, r, frac, label, value, colour = "#ffd98a") {
  ctx.save();
  ctx.fillStyle = "#101c30";
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#3d5a7d"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke();
  const face = ctx.createRadialGradient(x, y - r * 0.3, 2, x, y, r);
  face.addColorStop(0, "#2c4266"); face.addColorStop(1, "#16263f");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(220,236,255,0.85)"; ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.shadowColor = colour; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.18, y - Math.sin(na) * r * 0.18);
  ctx.lineTo(x + Math.cos(na) * r * 0.82, y + Math.sin(na) * r * 0.82);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#e8f2ff";
  ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
  ctx.font = `600 ${Math.max(10, r * 0.3)}px Trebuchet MS`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#bcd9f5";
  ctx.fillText(label, x, y + r * 0.62);
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${Math.max(11, r * 0.36)}px Trebuchet MS`;
  ctx.fillText(value, x, y - r * 0.34);
  ctx.restore();
}

// The cockpit: windshield pillars, a glareshield, six lamplit gauges, the
// attitude ball, a compass card and the yoke moving with the pilot's hands.
function drawCockpit(ctx, W, H, S, t) {
  const panelY = H * 0.705;
  // Windshield frame.
  ctx.fillStyle = "#0d1830";
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.09, 0); ctx.lineTo(W * 0.2, panelY); ctx.lineTo(0, panelY);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.91, 0); ctx.lineTo(W * 0.8, panelY); ctx.lineTo(W, panelY);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.045);
  // Panel with a soft amber wash from the instrument lamps.
  const panel = ctx.createLinearGradient(0, panelY, 0, H);
  panel.addColorStop(0, "#1b2c47"); panel.addColorStop(1, "#0c1626");
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,205,120,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 26);
  ctx.stroke();

  const gy = panelY + H * 0.135, r = Math.min(W, H) * 0.064;
  const knots = S.speed * 1.944, feet = S.z * 3.281;
  gauge(ctx, W * 0.2, gy, r, knots / 170, "KNOTS", String(Math.round(knots)));
  // Attitude ball in the middle, horizon tilting with the bank.
  const ax = W * 0.36, ay = gy;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, r, 0, 7); ctx.clip();
  ctx.translate(ax, ay); ctx.rotate(S.roll * 0.96);
  ctx.fillStyle = "#2d6a9d"; ctx.fillRect(-r, -r + S.pitch * r * 1.6, r * 2, r * 2);
  ctx.fillStyle = "#7a5a3d"; ctx.fillRect(-r, S.pitch * r * 1.6, r * 2, r * 2);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(-r, S.pitch * r * 1.6 - 1.5, r * 2, 3);
  ctx.restore();
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ax - r * 0.62, ay); ctx.lineTo(ax - r * 0.2, ay);
  ctx.lineTo(ax, ay + r * 0.16); ctx.lineTo(ax + r * 0.2, ay);
  ctx.lineTo(ax + r * 0.62, ay); ctx.stroke();
  ctx.strokeStyle = "#3d5a7d"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ax, ay, r + 5, 0, 7); ctx.stroke();
  gauge(ctx, W * 0.52, gy, r, (feet % 1000) / 1000, "ALT FT", String(Math.round(feet)));
  gauge(ctx, W * 0.68, gy, r, headingDeg(S) / 360, "HEADING",
    String(Math.round(headingDeg(S))).padStart(3, "0") + "°", "#9fe8c8");
  gauge(ctx, W * 0.84, gy, r, S.fuel / 100, "FUEL", Math.round(S.fuel) + "%",
    S.fuel < 18 ? "#ff7a5e" : "#ffd98a");
  // Throttle quadrant and flap/ski lamps along the bottom edge.
  ctx.fillStyle = "#0a1424";
  ctx.fillRect(W * 0.44, H * 0.93, W * 0.12, 12);
  ctx.fillStyle = "#ffb84e";
  ctx.fillRect(W * 0.44, H * 0.93, W * 0.12 * S.throttle, 12);
  ctx.font = "600 13px Trebuchet MS"; ctx.textAlign = "center";
  ctx.fillStyle = "#bcd9f5";
  ctx.fillText("THROTTLE", W * 0.5, H * 0.925);
  const lamp = (x, label, on, colour) => {
    ctx.fillStyle = on ? colour : "#24344e";
    ctx.beginPath(); ctx.arc(x, H * 0.945, 7, 0, 7); ctx.fill();
    ctx.fillStyle = "#bcd9f5"; ctx.fillText(label, x, H * 0.982);
  };
  lamp(W * 0.66, "FLAPS", S.flaps, "#57ffa8");
  lamp(W * 0.74, "SKIS", S.skisDown, "#57ffa8");
  lamp(W * 0.82, "STALL", S.stalled && Math.sin(t * 9) > 0, "#ff5a4e");
  // Yoke, turning with the bank.
  ctx.save();
  ctx.translate(W * 0.36, H * 1.02);
  ctx.rotate(S.roll * 0.8);
  ctx.strokeStyle = "#0a0f1c"; ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-86, -64); ctx.quadraticCurveTo(0, -104, 86, -64);
  ctx.stroke();
  ctx.strokeStyle = "#31486b"; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-86, -64); ctx.quadraticCurveTo(0, -104, 86, -64);
  ctx.stroke();
  ctx.restore();
}

function drawSnow(ctx, W, H, S, t) {
  if (S.mission !== 2) return;
  ctx.strokeStyle = "rgba(240,248,255,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = ((i * 173 + t * (240 + (i % 7) * 60)) % (W + 80)) - 40;
    const y = ((i * 269 + t * (330 + (i % 5) * 90)) % (H + 40)) - 20;
    ctx.moveTo(x, y); ctx.lineTo(x - 9 - S.windX, y + 15);
  }
  ctx.stroke();
}

export function drawScene(ctx, W, H, S, scatter, t, particles) {
  drawSky(ctx, W, H, S, t);
  const cam = makeCamera(S, W, H);
  drawTerrain(ctx, W, H, S, cam);
  drawRunway(ctx, S, cam, t);
  drawObjects(ctx, S, cam, scatter, t);
  drawRings(ctx, S, cam, t);
  // Ring-burst sparks and ski spray.
  for (const p of particles) {
    const pr = cam.project(p.x, p.y, p.z);
    if (!pr) continue;
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, clamp(2.6 * pr.s, 1, 6), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (S.camera === "chase") drawPlane(ctx, W, H, S, t);
  else drawCockpit(ctx, W, H, S, t);
  drawSnow(ctx, W, H, S, t);
  // A gentle vignette to keep the eye on the fjord.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, "rgba(4,8,20,0)");
  v.addColorStop(1, "rgba(4,8,20,0.42)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  return cam;
}

export { fjordCentre };
