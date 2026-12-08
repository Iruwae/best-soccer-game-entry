// ball.js — the ball: physics, dribbling, shots with height, and drawing.
// The ball has a ground position (x, y) and a height (z) for rising shots.

export const BALL_RADIUS = 7;

// A fresh ball at the centre spot.
export function createBall() {
  return {
    x: 640, y: 380,
    vx: 0, vy: 0,
    z: 0, vz: 0,
    owner: null,
    trail: [],
    lastTouch: null,
    curve: 0,
    noPickup: null,
    noPickupT: 0,
    // After a tackle nobody may pick the ball up for a beat: a real contest.
    noPickupAllT: 0,
  };
}

// Kick the ball toward a target point at a given speed. height gives it a rise.
export function kickBall(ball, tx, ty, speed, height) {
  const dx = tx - ball.x, dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = height || 0;
  ball.owner = null;
  ball.curve = 0;
}

// A thunder shot: much faster, with a sideways curve in flight.
export function kickThunderShot(ball, tx, ty, curveDir) {
  kickBall(ball, tx, ty, 980, 300);
  ball.curve = curveDir * 300;
}

// Step the ball's physics. The owner dribbles it; a free ball rolls and falls.
export function updateBall(ball, dt) {
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.faceX * 17;
    ball.y = o.y + o.faceY * 17;
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // Curve bends a thunder shot sideways while it flies.
    if (ball.curve !== 0) {
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > 200) {
        const px = -ball.vy / sp, py = ball.vx / sp;
        ball.vx += px * ball.curve * dt;
        ball.vy += py * ball.curve * dt;
      }
    }
    const drag = Math.exp(-1.15 * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    // Height: rise then fall back to the grass.
    ball.z += ball.vz * dt;
    ball.vz -= 720 * dt;
    if (ball.z <= 0) { ball.z = 0; if (ball.vz < 0) ball.vz = 0; }
    if (ball.curve !== 0 && Math.hypot(ball.vx, ball.vy) < 150) ball.curve = 0;
  }
  if (ball.noPickupT > 0) {
    ball.noPickupT -= dt;
    if (ball.noPickupT <= 0) ball.noPickup = null;
  }
  if (ball.noPickupAllT > 0) ball.noPickupAllT -= dt;
  ball.trail.push({ x: ball.x, y: ball.y - ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
}

// How fast the ball is travelling across the grass.
export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Clear the motion trail (after a dead ball, the old path is gone).
export function clearTrail(ball) {
  ball.trail = [];
}

// Draw the trail, the shadow, and the ball itself.
export function drawBall(ctx, ball) {
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    const a = (i / ball.trail.length) * 0.35;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS * (0.4 + 0.6 * (i / ball.trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow stays on the grass; the ball rises above it.
  const shrink = Math.max(0.45, 1 - ball.z / 140);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, BALL_RADIUS * shrink, BALL_RADIUS * 0.55 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
}
