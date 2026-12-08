// pitch.js — the pitch: dimensions, markings, goals, and drawing them.
// Everything here is pure geometry; the game logic lives in game.js.

export const PITCH = {
  left: 70,
  right: 1210,
  top: 84,
  bottom: 676,
  cx: 640,
  cy: 380,
  goalTop: 305,
  goalBottom: 455,
  goalCy: 380,
  boxDepth: 150,
  boxTop: 220,
  boxBottom: 540,
  areaDepth: 60,
  areaTop: 280,
  areaBottom: 480,
  centerR: 80,
  cornerR: 18,
};

// Where each goal mouth sits, in canvas coordinates.
export const GOALS = {
  ember: { x: PITCH.left, dir: -1, mouthTop: PITCH.goalTop, mouthBottom: PITCH.goalBottom },
  harbor: { x: PITCH.right, dir: 1, mouthTop: PITCH.goalTop, mouthBottom: PITCH.goalBottom },
};

// Is a y-coordinate inside a goal mouth (between the posts)?
export function isInsideGoalMouth(y) {
  return y > PITCH.goalTop && y < PITCH.goalBottom;
}

// Clamp a point inside the pitch (with a small margin).
export function clampToPitch(x, y, margin) {
  const m = margin || 0;
  return {
    x: Math.max(PITCH.left - m, Math.min(PITCH.right + m, x)),
    y: Math.max(PITCH.top - m, Math.min(PITCH.bottom + m, y)),
  };
}

// Draw the striped grass and every painted marking.
export function drawPitch(ctx) {
  const w = PITCH.right - PITCH.left;
  const h = PITCH.bottom - PITCH.top;
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae4e' : '#2a9e46';
    ctx.fillRect(PITCH.left + (w / stripes) * i, PITCH.top, w / stripes + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.fillStyle = '#ffffff';
  // Boundary.
  ctx.strokeRect(PITCH.left, PITCH.top, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, PITCH.centerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and penalty spots, both ends.
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.left : PITCH.right;
    const bx = side === -1 ? gx : gx - PITCH.boxDepth;
    ctx.strokeRect(bx, PITCH.boxTop, PITCH.boxDepth, PITCH.boxBottom - PITCH.boxTop);
    const ax = side === -1 ? gx : gx - PITCH.areaDepth;
    ctx.strokeRect(ax, PITCH.areaTop, PITCH.areaDepth, PITCH.areaBottom - PITCH.areaTop);
    const sx = side === -1 ? gx + 110 : gx - 110;
    ctx.beginPath();
    ctx.arc(sx, PITCH.cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  const corners = [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, PITCH.cornerR, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

// Draw one goal: white frame and a net behind the line.
export function drawGoal(ctx, side) {
  const g = GOALS[side];
  const netDepth = 24;
  const x0 = side === 'ember' ? g.x - netDepth : g.x;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x0, g.mouthTop, netDepth, g.mouthBottom - g.mouthTop);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let x = x0; x <= x0 + netDepth; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, g.mouthTop);
    ctx.lineTo(x, g.mouthBottom);
    ctx.stroke();
  }
  for (let y = g.mouthTop; y <= g.mouthBottom; y += 10) {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + netDepth, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x0, g.mouthTop);
  ctx.lineTo(x0, g.mouthBottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, g.mouthTop);
  ctx.lineTo(g.x, g.mouthTop);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, g.mouthBottom);
  ctx.lineTo(g.x, g.mouthBottom);
  ctx.stroke();
}
