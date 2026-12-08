// players.js — the footballers: creation, movement, stamina, and drawing.
// A player is a plain object; teams are built by createTeam().

import { PITCH, clampToPitch } from './pitch.js';

export const KITS = {
  ember: { shirt: '#e63946', shorts: '#ffffff', trim: '#7f1d1d', gk: '#f4c20d', label: 'Ember Athletic' },
  harbor: { shirt: '#1d6fd1', shorts: '#0b2a4a', trim: '#0b3a6e', gk: '#2fae5f', label: 'Harbor City' },
};

export const PLAYER_RADIUS = 14;
const BASE_SPEED = 178;
const SPRINT_SPEED = 258;

// Build one player. role is 'GK', 'DF', 'MF' or 'FW'.
export function createPlayer(team, num, role, x, y) {
  return {
    team, num, role,
    x, y, vx: 0, vy: 0,
    stamina: 100,
    homeX: x, homeY: y,
    faceX: team === 'ember' ? 1 : -1,
    faceY: 0,
    tackleCd: 0,
    kickCd: 0,
    stumble: 0,
    pressT: 0,
  };
}

// Build a 5-a-side team. side 'ember' defends the left goal.
export function createTeam(side) {
  const L = PITCH.left, R = PITCH.right, C = PITCH.cy;
  const at = (fx, y) => (side === 'ember' ? L + fx : R - fx);
  const spots = [
    ['GK', 40, C, 1],
    ['DF', 230, C - 130, side === 'ember' ? 2 : 4],
    ['DF', 230, C + 130, side === 'ember' ? 3 : 5],
    ['MF', 410, C, side === 'ember' ? 7 : 8],
    // The kick-off forward stands off the centre spot so the two
    // forwards never start on top of each other.
    ['FW', side === 'ember' ? 570 : 500, C, side === 'ember' ? 9 : 10],
  ];
  return spots.map(([role, fx, y, num]) => createPlayer(side, num, role, at(fx, y), y));
}

// Accelerate a player toward a target point. Returns the speed used.
export function movePlayerToward(p, tx, ty, dt, speedMul) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return 0; }
  const tired = p.stamina < 25 ? 0.72 : 1;
  const stumble = p.stumble > 0 ? 0.45 : 1;
  const speed = BASE_SPEED * (speedMul || 1) * tired * stumble;
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.faceX = dx / d;
  p.faceY = dy / d;
  return speed;
}

// Sprint speed for a player who is running flat out.
export function sprintSpeed(p) {
  const tired = p.stamina < 25 ? 0.72 : 1;
  return SPRINT_SPEED * tired * (p.stumble > 0 ? 0.45 : 1);
}

// Integrate motion, apply friction, and keep the player on the pitch.
export function applyPlayerMotion(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vx *= Math.pow(0.12, dt);
  p.vy *= Math.pow(0.12, dt);
  const c = clampToPitch(p.x, p.y, 0);
  p.x = c.x; p.y = c.y;
  if (p.role === 'GK') {
    const gx = p.team === 'ember' ? PITCH.left : PITCH.right;
    const lo = p.team === 'ember' ? gx - 14 : gx - 210;
    const hi = p.team === 'ember' ? gx + 210 : gx + 14;
    p.x = Math.max(lo, Math.min(hi, p.x));
    p.y = Math.max(PITCH.goalTop - 60, Math.min(PITCH.goalBottom + 60, p.y));
  }
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.stumble > 0) p.stumble -= dt;
}

// Stamina: sprinting drains it, everything else lets it recover.
export function updateStamina(p, dt, sprinting) {
  if (sprinting) p.stamina = Math.max(0, p.stamina - 24 * dt);
  else p.stamina = Math.min(100, p.stamina + 9 * dt);
}

// A successful pass or a regained ball is worth a breather.
export function rewardStamina(p, amount) {
  p.stamina = Math.min(100, p.stamina + amount);
}

// A player below 25 stamina plays tired: slower, with a sweat marker.
export function isTired(p) {
  return p.stamina < 25;
}

// Draw one player: kit circle, number, facing tick, stamina cues.
export function drawPlayer(ctx, p, isControlled) {
  const kit = KITS[p.team];
  const tired = isTired(p);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 4, PLAYER_RADIUS, PLAYER_RADIUS * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 12);
    ctx.lineTo(p.x - 6, p.y - PLAYER_RADIUS - 20);
    ctx.lineTo(p.x + 6, p.y - PLAYER_RADIUS - 20);
    ctx.closePath();
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = p.role === 'GK' ? kit.gk : kit.shirt;
  if (tired) ctx.fillStyle = p.role === 'GK' ? kit.gk : shadeTired(kit.shirt);
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER_RADIUS + 3), p.y + p.faceY * (PLAYER_RADIUS + 3));
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Tired marker.
  if (isTired(p)) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(p.x + 10, p.y - 12, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Small stamina bar under the controlled player.
  if (isControlled) {
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 6, w, 5);
    ctx.fillStyle = p.stamina < 25 ? '#f59e0b' : '#4ade80';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 6, w * (p.stamina / 100), 5);
  }
}

function shadeTired(hex) {
  // Desaturate a kit colour slightly for a tired player.
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (r + g + b) / 3;
  const nr = Math.round(r * 0.7 + m * 0.3);
  const ng = Math.round(g * 0.7 + m * 0.3);
  const nb = Math.round(b * 0.7 + m * 0.3);
  return `rgb(${nr},${ng},${nb})`;
}
