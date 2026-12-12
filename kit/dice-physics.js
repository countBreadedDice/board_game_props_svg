/**
 * dice-physics.js — tiny top-down rigid-circle physics for the dice tray.
 *
 * Cosmetic only: the rolled values are decided by the RNG before a throw.
 * Bodies live in tray pixels; the tray is a flat surface, so there is no
 * gravity in the plane, just launch velocity, damping, wall bounces,
 * die-vs-die impulses and a sleep threshold so a throw settles.
 */

export const PHYS_DEFAULTS = Object.freeze({
  restitution: 0.58,   // bounce off the tray walls
  dieRestitution: 0.45, // bounce between dice
  friction: 3.0,       // exponential velocity decay per second
  spinFriction: 3.4,   // exponential spin decay per second
  sleepSpeed: 16,      // px/s below which a die may sleep
  sleepSpin: 0.9,      // rad/s below which a die may sleep
  sleepTime: 0.25,     // seconds under both thresholds before sleeping
  maxSpeed: 2600,      // px/s safety clamp
});

/** A circular die body. `mass` defaults to the area, so bigger dice shove harder. */
export function createBody({ x = 0, y = 0, r = 10, vx = 0, vy = 0, angle = 0, spin = 0, mass } = {}) {
  const radius = Math.max(1, Number(r) || 1);
  return {
    x, y, r: radius, vx, vy, angle, spin,
    mass: mass ?? radius * radius,
    sleep: 0,
    asleep: false,
  };
}

/** Wake a body and give it a velocity. */
export function launchBody(body, vx, vy, spin = 0) {
  body.vx = vx;
  body.vy = vy;
  body.spin = spin;
  body.asleep = false;
  body.sleep = 0;
  return body;
}

/**
 * stepBodies(bodies, bounds, dt) → the same array, advanced by dt seconds.
 * bounds is { x, y, w, h } in the same pixel space as the bodies.
 */
export function stepBodies(bodies, bounds, dt, opts = {}) {
  const o = Object.assign({}, PHYS_DEFAULTS, opts);
  if (!Array.isArray(bodies) || !bodies.length || !(dt > 0)) return bodies;

  const damp = Math.exp(-o.friction * dt);
  const spinDamp = Math.exp(-o.spinFriction * dt);
  const max2 = o.maxSpeed * o.maxSpeed;
  const left = bounds.x, right = bounds.x + bounds.w;
  const top = bounds.y, bottom = bounds.y + bounds.h;

  for (const b of bodies) {
    if (b.asleep) continue;
    const speed2 = b.vx * b.vx + b.vy * b.vy;
    if (speed2 > max2) {
      const k = o.maxSpeed / Math.sqrt(speed2);
      b.vx *= k;
      b.vy *= k;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.spin * dt;
    b.vx *= damp;
    b.vy *= damp;
    b.spin *= spinDamp;

    if (b.x - b.r < left) { b.x = left + b.r; b.vx = Math.abs(b.vx) * o.restitution; b.spin += b.vy * 0.0015; }
    if (b.x + b.r > right) { b.x = right - b.r; b.vx = -Math.abs(b.vx) * o.restitution; b.spin -= b.vy * 0.0015; }
    if (b.y - b.r < top) { b.y = top + b.r; b.vy = Math.abs(b.vy) * o.restitution; b.spin -= b.vx * 0.0015; }
    if (b.y + b.r > bottom) { b.y = bottom - b.r; b.vy = -Math.abs(b.vy) * o.restitution; b.spin += b.vx * 0.0015; }
  }

  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      collide(bodies[i], bodies[j], o.dieRestitution);
    }
  }

  for (const b of bodies) {
    if (b.asleep) continue;
    if (Math.hypot(b.vx, b.vy) < o.sleepSpeed && Math.abs(b.spin) < o.sleepSpin) {
      b.sleep += dt;
      if (b.sleep >= o.sleepTime) {
        b.asleep = true;
        b.vx = 0;
        b.vy = 0;
        b.spin = 0;
      }
    } else {
      b.sleep = 0;
    }
  }
  return bodies;
}

/** Separate two overlapping circles and exchange an impulse along the normal. */
function collide(a, b, restitution) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min) return false;
  if (dist < 1e-6) { dx = 1; dy = 0; dist = 1; }
  const nx = dx / dist;
  const ny = dy / dist;
  const im1 = 1 / a.mass;
  const im2 = 1 / b.mass;
  const imSum = im1 + im2;
  const overlap = min - dist;
  a.x -= nx * overlap * (im1 / imSum);
  a.y -= ny * overlap * (im1 / imSum);
  b.x += nx * overlap * (im2 / imSum);
  b.y += ny * overlap * (im2 / imSum);

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const j = (-(1 + restitution) * vn) / imSum;
    a.vx -= j * nx * im1;
    a.vy -= j * ny * im1;
    b.vx += j * nx * im2;
    b.vy += j * ny * im2;
    const vt = rvx * -ny + rvy * nx;
    a.spin -= vt * 0.0012;
    b.spin += vt * 0.0012;
    a.sleep = 0;
    b.sleep = 0;
    a.asleep = false;
    b.asleep = false;
  }
  return true;
}

/** True once every body is asleep (an empty set is not settled). */
export function isSettled(bodies) {
  return bodies.length > 0 && bodies.every((b) => b.asleep);
}

/** Inner playable rectangle of a tray, in pixels. */
export function trayBounds(width, height, pad = 6) {
  return {
    x: pad,
    y: pad,
    w: Math.max(1, width - pad * 2),
    h: Math.max(1, height - pad * 2),
  };
}
