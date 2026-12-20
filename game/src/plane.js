// The little red rescue ski-plane and how she flies: an energy flight model
// (throttle fights drag and gravity, speed buys climb), a stall that drops
// the nose, flaps and skis that trade speed for lift and drag, fuel that
// burns, wind that pushes, and a hull that remembers every hard arrival.

import { RINGS, WORLD, terrainHeight, overRunway } from "./world.js";

export const MISSIONS = [
  { name: "Aurora Ferry", rings: 6, fuel: 100, wind: 0, hull: 100,
    brief: "Six rings, then the ice strip at Kittiwake Village." },
  { name: "Medicine Dash", rings: 8, fuel: 52, wind: 2.5, hull: 100,
    brief: "Eight rings on half a tank. Mind the gauge." },
  { name: "Storm Return", rings: 5, fuel: 78, wind: 11, hull: 62,
    brief: "Crosswind and a torn wing. Bring her home gentle." },
];

export function newFlight(missionIndex) {
  const m = MISSIONS[missionIndex];
  return {
    mode: "flying",            // title | flying | result
    mission: missionIndex,
    x: -60, y: 60, z: 265,     // start airborne over the south ice
    heading: 0.06,             // radians, 0 = north, + = east
    pitch: 0.01, roll: 0,
    speed: 47,                 // m/s, about 91 knots
    throttle: 0.72,
    flaps: false, skisDown: true,
    fuel: m.fuel, hull: m.hull,
    ringGoal: m.rings, nextRing: 0, ringsHit: 0,
    time: 0, camera: "chase",  // chase | cockpit
    stalled: false, landed: false, crashed: false,
    sinkAtTouch: 0, quality: "", score: 0,
    windX: m.wind, gust: 0,
    message: m.brief, messageAt: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// One physics step. `input` carries the pilot's hands: pitchIn/rollIn in
// -1..1, throttleDelta per second. Returns events ("ring", "stall", ...)
// so the shell can play sounds and toasts without knowing the maths.
export function stepFlight(S, input, dt) {
  const events = [];
  if (S.mode !== "flying") return events;
  S.time += dt;

  // --- controls: the yoke moves pitch and roll toward where it is held ---
  const authority = clamp(S.speed / 42, 0.35, 1.15) * (S.hull < 70 ? 0.82 : 1);
  S.pitch = clamp(S.pitch + input.pitchIn * 0.85 * authority * dt, -0.52, 0.46);
  const rollTarget = input.rollIn * 0.95;
  S.roll += (rollTarget - S.roll) * Math.min(1, 3.4 * dt);
  S.throttle = clamp(S.throttle + input.throttleDelta * dt, 0, 1);
  if (S.fuel <= 0) S.throttle = 0;

  // --- energy: thrust minus drag minus the gravity bill for climbing ---
  const flapDrag = S.flaps ? 2.6 : 0;
  const skiDrag = S.skisDown ? 0.9 : 0;
  const drag = 0.0115 * S.speed * S.speed / 10 + flapDrag + skiDrag
    + Math.abs(S.roll) * 1.7;
  const thrust = S.throttle * 13.5;
  S.speed = clamp(S.speed + (thrust - drag - 9.81 * Math.sin(S.pitch)) * dt, 8, 88);
  S.fuel = Math.max(0, S.fuel - S.throttle * 0.62 * dt);

  // --- lift and the stall: slow with the nose up and she drops it for you ---
  const stallSpeed = (S.flaps ? 21 : 27) + Math.abs(S.roll) * 6;
  const wasStalled = S.stalled;
  S.stalled = S.speed < stallSpeed && S.z > terrainHeight(S.x, S.y) + 6;
  if (S.stalled) {
    S.pitch = Math.max(S.pitch - 0.55 * dt, -0.34);
    if (!wasStalled) events.push("stall");
  }
  const liftSink = S.stalled ? -7.5
    : clamp((stallSpeed + 9 - S.speed) * 0.16, 0, 3.2);

  // --- move through the air, wind and all ---
  const turnRate = Math.tan(S.roll) * 9.81 / Math.max(S.speed, 18);
  S.heading += turnRate * dt;
  S.gust = S.windX ? Math.sin(S.time * 0.7) * S.windX * 0.45 : 0;
  const vx = Math.sin(S.heading) * S.speed * Math.cos(S.pitch) + S.windX + S.gust;
  const vy = Math.cos(S.heading) * S.speed * Math.cos(S.pitch);
  const vz = Math.sin(S.pitch) * S.speed - liftSink;
  S.vz = vz;
  const prevY = S.y;
  S.x += vx * dt; S.y += vy * dt; S.z += vz * dt;
  S.x = clamp(S.x, -2400, 2400);

  // --- rings: crossing the ring's plane inside its hoop scores it ---
  if (S.nextRing < S.ringGoal) {
    const ring = RINGS[S.nextRing];
    if (prevY < ring.y && S.y >= ring.y) {
      const dx = S.x - ring.x, dz = S.z - ring.z;
      if (dx * dx + dz * dz < WORLD.ringRadius * WORLD.ringRadius) {
        S.ringsHit++; events.push("ring");
      } else {
        events.push("miss");
      }
      S.nextRing++;
      if (S.nextRing >= S.ringGoal) events.push("ringsDone");
    }
  }

  // --- ground contact: the ice strip forgives, the mountains do not ---
  const ground = terrainHeight(S.x, S.y);
  if (S.z <= ground + 2.2) {
    S.z = ground + 2.2;
    const onStrip = overRunway(S.x, S.y);
    const aligned = Math.abs(Math.sin(S.heading)) < 0.34 && Math.cos(S.heading) > 0;
    if (S.landed) {
      // Rolling out on the skis: steer a little, bleed speed, then stop.
      S.speed = Math.max(0, S.speed - (input.brake ? 9 : 3.4) * dt);
      S.heading += S.roll * 0.25 * dt;
      S.pitch *= 0.9; S.roll *= 0.9;
      if (S.speed < 1.2) finishSortie(S, events);
    } else if (onStrip && aligned && S.skisDown && vz > -6.5 && S.speed < 58) {
      S.landed = true;
      S.sinkAtTouch = vz;
      S.quality = vz > -2.2 ? "a feather" : vz > -4.2 ? "firm but kind" : "a thump";
      if (vz <= -4.2) S.hull -= 12;
      events.push("touchdown");
    } else if (ground < 3 && S.skisDown && vz > -4.5 && S.speed < 52 && !onStrip) {
      // A ski-plane can put down on any flat ice — but the clinic is at the
      // village, so it ends the sortie short of the mark.
      S.landed = true; S.sinkAtTouch = vz; S.quality = "down on the open ice";
      events.push("touchdown");
    } else {
      S.crashed = true; S.hull = Math.max(0, S.hull - 70);
      events.push("crash");
      finishSortie(S, events);
    }
  }
  return events;
}

// Score the sortie once she has stopped (or stopped being an aeroplane).
export function finishSortie(S, events) {
  if (S.mode === "result") return;
  S.mode = "result";
  const ringPoints = S.ringsHit * 400;
  const landingPoints = S.crashed ? 0
    : S.quality === "a feather" ? 900
    : S.quality === "firm but kind" ? 650
    : S.quality === "a thump" ? 350 : 200;
  const fuelPoints = Math.round(S.fuel * 4);
  const hullPoints = Math.round(S.hull * 3);
  const timePoints = Math.max(0, 600 - Math.round(S.time * 1.6));
  S.score = ringPoints + landingPoints + fuelPoints + hullPoints + timePoints;
  S.breakdown = { ringPoints, landingPoints, fuelPoints, hullPoints, timePoints };
  events.push("result");
}

export function headingDeg(S) {
  return ((S.heading * 180 / Math.PI) % 360 + 360) % 360;
}
