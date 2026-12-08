// ai.js — the other ten players: teammates who find space and call for the
// ball, opponents who press, pass and shoot, and goalkeepers who guard the line.
// Every function here takes the game state and mutates the players in it.

import { PITCH } from './pitch.js';
import { movePlayerToward, sprintSpeed } from './players.js';
import { kickBall } from './ball.js';

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function nearestPlayer(players, x, y, except) {
  let best = null, bd = Infinity;
  for (const p of players) {
    if (p === except) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return { player: best, dist: bd };
}

function nearestOpponent(state, team, x, y) {
  const foes = team === 'ember' ? state.players.harbor : state.players.ember;
  return nearestPlayer(foes, x, y, null);
}

// A teammate's support spot: up the pitch in their lane, away from markers.
function supportSpot(state, p) {
  const attack = p.team === 'ember' ? 1 : -1;
  let x = p.homeX + attack * 150;
  let y = p.homeY + (state.ball.y - PITCH.cy) * 0.25;
  const foe = nearestOpponent(state, p.team, x, y);
  if (foe.player && foe.dist < 55) {
    const dx = x - foe.player.x, dy = y - foe.player.y;
    const d = Math.hypot(dx, dy) || 1;
    x += (dx / d) * 55;
    y += (dy / d) * 55;
  }
  return { x, y };
}

// Which teammate should receive a pass: most aligned with the aim, most open.
export function choosePassTarget(state, passer) {
  let aimX = passer.faceX, aimY = passer.faceY;
  if (state.mouse.seen) {
    const dx = state.mouse.x - passer.x, dy = state.mouse.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d > 30) { aimX = dx / d; aimY = dy / d; }
  }
  let best = null, bs = -Infinity;
  for (const mate of state.players[passer.team]) {
    if (mate === passer || mate.role === 'GK') continue;
    const dx = mate.x - passer.x, dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx / d) * aimX + (dy / d) * aimY;
    let nearestFoe = Infinity;
    const foes = passer.team === 'ember' ? state.players.harbor : state.players.ember;
    for (const foe of foes) {
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const score = align * 2 + Math.min(nearestFoe, 220) * 0.008 - d * 0.0016;
    if (score > bs) { bs = score; best = mate; }
  }
  return best;
}
export function updateTeammates(state, dt) {
  const mine = state.players.ember;
  const ball = state.ball;
  const weHaveIt = ball.owner && ball.owner.team === 'ember';
  const carrier = weHaveIt ? ball.owner : null;
  const presser = nearestPlayer(mine, ball.x, ball.y, state.controlled);
  for (const p of mine) {
    if (p === state.controlled || p.role === 'GK') continue;
    if (weHaveIt && ball.owner === p) {
      // A teammate with the ball passes out of pressure, like the AI does.
      const foe = nearestOpponent(state, 'ember', p.x, p.y);
      if (foe.player && foe.dist < 46 && p.kickCd <= 0) {
        const target = choosePassTarget(state, p);
        if (target) {
          ball.owner = null;
          ball.noPickup = p; ball.noPickupT = 0.3;
          ball.lastTouch = 'ember';
          kickBall(ball, target.x + target.vx * 0.25, target.y + target.vy * 0.25, 430, 60);
          state.passFlight = { target, team: 'ember', from: p, t: 0 };
          p.kickCd = 1.4;
          continue;
        }
      }
      // Otherwise dribble up the pitch toward the goal.
      movePlayerToward(p, PITCH.right, PITCH.cy + (p.y - PITCH.cy) * 0.5, dt, 0.95);
      continue;
    }
    if (weHaveIt) {
      if (state.passFlight && state.passFlight.target === p) {
        // The called-for player runs toward the ball to meet the pass.
        movePlayerToward(p, ball.x, ball.y, dt, 1.15);
      } else if (state.passTarget === p) {
        movePlayerToward(p, ball.x, ball.y, dt, 1.15);
      } else {
        const s = supportSpot(state, p);
        movePlayerToward(p, s.x, s.y, dt, 0.8);
      }
    } else {
      if (p === presser.player) {
        movePlayerToward(p, ball.x, ball.y, dt, 1.05);
        tryTackle(state, p, dt);
      } else {
        // Fall back goal-side of the ball.
        const gx = p.team === 'ember' ? PITCH.left : PITCH.right;
        const x = p.homeX + (ball.x - p.homeX) * 0.25;
        const y = p.homeY + (ball.y - p.homeY) * 0.25;
        movePlayerToward(p, Math.min(x, gx + 500), y, dt, 0.85);
      }
    }
    void carrier;
  }
}

// Opponents: dribble up the pitch, pass when pressed, shoot when in range.
export function updateOpponents(state, dt) {
  const foes = state.players.harbor;
  const ball = state.ball;
  const theyHaveIt = ball.owner && ball.owner.team === 'harbor';
  for (const p of foes) {
    if (p.role === 'GK') continue;
    if (theyHaveIt && ball.owner === p) {
      updateOpponentCarrier(state, p, dt);
    } else if (theyHaveIt) {
      // Get ahead of the ball for the next pass.
      const s = supportSpot(state, p);
      movePlayerToward(p, s.x, s.y, dt, 0.85);
    } else {
      const presser = nearestPlayer(foes, ball.x, ball.y, null);
      if (p === presser.player) {
        movePlayerToward(p, ball.x, ball.y, dt, 1.08);
        tryTackle(state, p, dt);
      } else {
        const gx = PITCH.right;
        const x = p.homeX + (ball.x - p.homeX) * 0.25;
        const y = p.homeY + (ball.y - p.homeY) * 0.25;
        movePlayerToward(p, Math.max(x, gx - 500), y, dt, 0.85);
      }
    }
  }
}

// The opposing carrier picks: shoot, pass, or dribble toward goal.
export function updateOpponentCarrier(state, p, dt) {
  const ball = state.ball;
  const goalX = PITCH.left + 4;
  const goalY = PITCH.cy;
  const dGoal = dist(p.x, p.y, goalX, goalY);
  const presser = nearestPlayer(state.players.ember, p.x, p.y, null);
  const pressed = presser.player && presser.dist < 46;
  if (p.kickCd > 0) {
    movePlayerToward(p, goalX, goalY, dt, 0.9);
    return;
  }
  if (dGoal < 380 && Math.abs(p.y - PITCH.cy) < 190) {
    // In range: shoot low at the far post.
    const aimY = p.y < PITCH.cy ? PITCH.goalBottom - 25 : PITCH.goalTop + 25;
    ball.owner = null;
    ball.noPickup = p; ball.noPickupT = 0.3;
    ball.lastTouch = 'harbor';
    kickBall(ball, goalX - 20, aimY, 560 + Math.random() * 120, 170);
    state.stats.harbor.shots++;
    state.shotAtGoal = 'ember';
    state.shotAtGoalT = 0;
    p.kickCd = 2.2;
    return;
  }
  if (pressed) {
    // Pass to the most open teammate.
    let best = null, bs = -Infinity;
    for (const mate of state.players.harbor) {
      if (mate === p || mate.role === 'GK') continue;
      const foe = nearestOpponent(state, 'harbor', mate.x, mate.y);
      // Favour a teammate closer to goal: progressive passes, not sideways ones.
      const score = foe.dist - dist(p.x, p.y, mate.x, mate.y) * 0.35 + (p.x - mate.x) * 0.004;
      if (score > bs) { bs = score; best = mate; }
    }
    if (best) {
      ball.owner = null;
      ball.noPickup = p; ball.noPickupT = 0.3;
      ball.lastTouch = 'harbor';
      kickBall(ball, best.x + best.vx * 0.2, best.y + best.vy * 0.2, 420, 60);
      state.passFlight = { target: best, team: 'harbor', from: p, t: 0 };
      p.kickCd = 1.4;
      return;
    }
  }
  // Dribble toward goal, drifting away from the presser.
  let ty = goalY + (p.y - goalY) * 0.6;
  if (presser.player) ty += (p.y > presser.player.y ? 60 : -60);
  movePlayerToward(p, goalX, ty, dt, 1.0);
}

// A defender close to the carrier can knock the ball loose — but only after
// containing them for a beat (jockey first, tackle second), so the carrier
// gets a real chance to pass or shoot. The loose ball is free for 0.4s.
export function tryTackle(state, p, dt) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team === p.team) { p.pressT = 0; return; }
  if (p.tackleCd > 0 || p.stamina < 14) return;
  const d = dist(p.x, p.y, ball.x, ball.y);
  if (d > 40) { p.pressT = 0; return; }
  p.pressT = (p.pressT || 0) + dt;
  if (d > 26 || p.pressT < 1.0) return;
  // A tackle is a contest, not a guarantee: sometimes the carrier rides it.
  if (Math.random() < 0.30) {
    p.stumble = 0.4;
    p.pressT = 0;
    p.tackleCd = 1.3;
    return;
  }
  p.tackleCd = 1.3;
  p.pressT = 0;
  p.stamina = Math.max(0, p.stamina - 14);
  const carrier = ball.owner;
  carrier.stumble = 0.6;
  // Clean tackle: the tackler wins the ball outright, no pinball.
  ball.owner = p;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.x = p.x + p.faceX * 17;
  ball.y = p.y + p.faceY * 17;
  ball.lastTouch = p.team;
  ball.noPickup = null; ball.noPickupT = 0; ball.noPickupAllT = 0;
  state.chain = 0;
  state.passFlight = null;
  state.shotAtGoal = null;
}

// Goalkeepers: shuffle along the line to track the ball, dive at shots.
export function updateGoalkeepers(state, dt) {
  for (const side of ['ember', 'harbor']) {
    const gk = state.players[side][0];
    const ball = state.ball;
    if (ball.owner === gk) {
      // Held it: clear it up the pitch to a defender after a beat.
      gk.kickCd -= dt;
      if (gk.kickCd <= -0.7) {
        const mate = state.players[side][1];
        ball.owner = null;
        ball.noPickup = gk; ball.noPickupT = 0.3;
        ball.lastTouch = side;
        kickBall(ball, mate.x, mate.y, 430, 80);
        state.passFlight = { target: mate, team: side, from: gk, t: 0 };
        gk.kickCd = 0;
      }
      continue;
    }
    const goalX = side === 'ember' ? PITCH.left : PITCH.right;
    // Guard position: shade only 30% toward the ball, so a placed
    // corner shot beats the keeper and a central one does not.
    const guardY = Math.max(PITCH.goalTop + 12, Math.min(PITCH.goalBottom - 12,
      PITCH.cy + (ball.y - PITCH.cy) * 0.3));
    const guardX = side === 'ember' ? goalX + 26 : goalX - 26;
    // Reaction delay: the keeper only starts the dive a beat after the shot.
    const diving = state.shotAtGoal === side && ball.owner === null && state.shotAtGoalT > 0.25;
    if (diving) {
      // Dive at the crossing point: where the ball will meet the goal line.
      // A corner-bound thunder shot beats the dive; a tame one does not.
      let predY = ball.y;
      const toward = side === 'ember' ? ball.vx < -50 : ball.vx > 50;
      if (toward && Math.abs(ball.vx) > 50) {
        const t = (goalX - ball.x) / ball.vx;
        if (t > 0) predY = ball.y + ball.vy * t;
      }
      predY = Math.max(PITCH.goalTop - 20, Math.min(PITCH.goalBottom + 20, predY));
      movePlayerToward(gk, guardX, predY, dt, 1.55);
    } else {
      movePlayerToward(gk, guardX, guardY, dt, 0.9);
    }
  }
}
