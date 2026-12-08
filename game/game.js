// game.js — Thunder Chain Soccer: the match loop, input, passing chains,
// thunder shots, goals, the clock, and the result. The single entry point.

import { PITCH, GOALS, drawPitch, drawGoal, isInsideGoalMouth } from './pitch.js';
import { createTeam, movePlayerToward, applyPlayerMotion, updateStamina, sprintSpeed, rewardStamina, drawPlayer } from './players.js';
import { createBall, updateBall, drawBall, kickBall, kickThunderShot, ballSpeed, clearTrail } from './ball.js';
import { updateTeammates, updateOpponents, updateGoalkeepers, choosePassTarget } from './ai.js';
import { drawCrowd, drawHUD, drawBanner, drawResultScreen } from './hud.js';
import { initAudio, playKick, playPass, playWhistle, playCheer, playThunder } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const MATCH_LEN = Math.max(10, parseInt(params.get('match') || '120', 10));
const DEMO = params.get('demo') || '';

const state = {
  phase: 'playing', // 'playing' | 'goal' | 'fulltime'
  clock: MATCH_LEN,
  goldenGoal: false,
  score: { ember: 0, harbor: 0 },
  players: { ember: [], harbor: [] },
  ball: null,
  controlled: null,
  chain: 0,
  bestChain: 0,
  passFlight: null,
  passTarget: null,
  crowd: 25,
  banner: null,
  confetti: [],
  shake: 0,
  flash: 0,
  charge: 0,
  charging: false,
  result: null,
  stats: { ember: { shots: 0 }, harbor: { shots: 0 } },
  shotAtGoal: null,
  shotAtGoalT: 0,
  demo: DEMO !== '',
  keys: {},
  mouse: { x: 640, y: 380, down: false, seen: false },
  time: 0,
};

function allPlayers() {
  return state.players.ember.concat(state.players.harbor);
}

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

// Put everyone on their kickoff spots; the named team takes the kick-off.
export function resetKickoff(kickoffTeam) {
  state.players.ember = createTeam('ember');
  state.players.harbor = createTeam('harbor');
  state.ball = createBall();
  const takers = state.players[kickoffTeam];
  const fw = takers[4];
  state.ball.owner = fw;
  state.ball.x = fw.x + fw.faceX * 17;
  state.ball.y = fw.y;
  state.chain = 0;
  state.passFlight = null;
  state.passTarget = null;
  state.shotAtGoal = null;
  state.charge = 0;
  state.charging = false;
  pickControlled();
}

export function startMatch() {
  state.phase = 'playing';
  state.clock = MATCH_LEN;
  state.goldenGoal = false;
  state.score = { ember: 0, harbor: 0 };
  state.result = null;
  state.bestChain = 0;
  state.crowd = 25;
  state.banner = { text: 'KICK OFF', sub: 'Ember Athletic vs Harbor City', t: 0, color: '#ffffff' };
  state.confetti = [];
  state.stats = { ember: { shots: 0 }, harbor: { shots: 0 } };
  resetKickoff('ember');
  playWhistle();
}

// The controlled player is the Ember outfielder nearest the ball (the carrier
// when we have it).
export function pickControlled() {
  const outfield = state.players.ember.slice(1);
  if (state.ball.owner && state.ball.owner.team === 'ember' && state.ball.owner.role !== 'GK') {
    state.controlled = state.ball.owner;
    return;
  }
  let best = outfield[0], bd = Infinity;
  for (const p of outfield) {
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  state.controlled = best;
}

// Space / J: pass to the best teammate, or tackle when defending.
export function doPass() {
  const ball = state.ball;
  const me = state.controlled;
  if (!me || me.role === 'GK') return;
  if (ball.owner && ball.owner.team === 'ember' && ball.owner === me) {
    const target = choosePassTarget(state, me);
    if (!target) return;
    ball.owner = null;
    ball.noPickup = me; ball.noPickupT = 0.3;
    ball.lastTouch = 'ember';
    const lead = 0.25;
    kickBall(ball, target.x + target.vx * lead, target.y + target.vy * lead, 430, 60);
    state.passFlight = { target, team: 'ember', from: me, t: 0 };
    me.kickCd = 0.5;
    playKick();
    pickControlled();
  } else if (!ball.owner || ball.owner.team === 'harbor') {
    // Defending: lunge at the carrier and knock it loose.
    if (me.tackleCd > 0 || me.stamina < 14) return;
    movePlayerToward(me, ball.x, ball.y, 0.12, 2.2);
    me.tackleCd = 1.3;
    me.stamina = Math.max(0, me.stamina - 14);
    if (ball.owner && dist(me.x, me.y, ball.x, ball.y) < 30) {
      const carrier = ball.owner;
      carrier.stumble = 0.6;
      // Clean tackle: you win the ball outright.
      ball.owner = me;
      ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
      ball.x = me.x + me.faceX * 17;
      ball.y = me.y + me.faceY * 17;
      ball.lastTouch = 'ember';
      ball.noPickup = null; ball.noPickupT = 0; ball.noPickupAllT = 0;
      state.chain = 0;
      state.passFlight = null;
      state.shotAtGoal = null;
      rewardStamina(me, 10);
      pickControlled();
    }
  }
}

// Release a charged shot. A 3+ chain makes it a Thunder Shot.
export function doShoot(power) {
  const ball = state.ball;
  const me = state.controlled;
  if (!me || !ball.owner || ball.owner !== me) return;
  if (power < 0.12) power = 0.12;
  const goalX = PITCH.right + 24;
  let aimY = me.y < PITCH.cy ? PITCH.goalBottom - 28 : PITCH.goalTop + 28;
  if (state.mouse.seen && state.mouse.x > PITCH.cx) {
    aimY = Math.max(PITCH.goalTop + 16, Math.min(PITCH.goalBottom - 16, state.mouse.y));
  }
  const thunder = state.chain >= 3;
  ball.owner = null;
  ball.noPickup = me; ball.noPickupT = 0.3;
  ball.lastTouch = 'ember';
  state.stats.ember.shots++;
  state.shotAtGoal = 'harbor';
  state.shotAtGoalT = 0;
  if (thunder) {
    const curveDir = aimY < PITCH.cy ? 1 : -1;
    kickThunderShot(ball, goalX, aimY, curveDir);
    const chainNow = state.chain;
    state.banner = { text: 'THUNDER SHOT!', sub: 'Chain x' + chainNow + ' — almost unsaveable', t: 0, color: '#ffd166' };
    state.shake = 14;
    state.flash = 0.35;
    state.crowd = Math.min(100, state.crowd + 25);
    state.bestChain = Math.max(state.bestChain, chainNow);
    state.chain = 0;
    playThunder();
  } else {
    kickBall(ball, goalX, aimY, 480 + 320 * power, 260 * power);
    playKick();
  }
  state.passFlight = null;
  me.kickCd = 0.8;
}

// A goal: score, crowd, confetti, banner — then a kick-off for the other team.
// The ball settles in the net for the celebration.
export function onGoalScored(team) {
  state.score[team]++;
  state.phase = 'goal';
  state.goalT = 0;
  state.goalTeam = team;
  state.crowd = 100;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0; state.ball.z = 0;
  state.banner = {
    text: 'GOAL!',
    sub: (team === 'ember' ? 'Ember Athletic' : 'Harbor City') + ' score — ' +
      state.score.ember + ' : ' + state.score.harbor,
    t: 0, color: '#ffd166',
  };
  const gx = team === 'ember' ? PITCH.right : PITCH.left;
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: gx + (Math.random() - 0.5) * 120,
      y: PITCH.cy + (Math.random() - 0.5) * 160,
      vx: (Math.random() - 0.5) * 260,
      vy: -Math.random() * 260 - 40,
      color: ['#ffd166', '#f87171', '#60a5fa', '#34d399', '#f472b6'][i % 5],
      life: 2.4,
    });
  }
  playCheer();
  if (state.goldenGoal) { endMatch(); return; }
}

// The whistle: decide the result and show the panel.
export function endMatch() {
  state.phase = 'fulltime';
  state.result = state.score.ember > state.score.harbor ? 'ember'
    : state.score.harbor > state.score.ember ? 'harbor' : 'draw';
  state.banner = null;
  playWhistle();
}

// Ball out of play (not a goal): hand it to the team that did not touch it last.
function deadBallReset() {
  const ball = state.ball;
  const c = { x: Math.max(PITCH.left + 10, Math.min(PITCH.right - 10, ball.x)),
              y: Math.max(PITCH.top + 10, Math.min(PITCH.bottom - 10, ball.y)) };
  const giveTo = ball.lastTouch === 'ember' ? 'harbor' : 'ember';
  const taker = nearestTo(state.players[giveTo], c.x, c.y);
  ball.x = c.x; ball.y = c.y;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.owner = taker;
  clearTrail(ball);
  state.chain = 0;
  state.passFlight = null;
  state.shotAtGoal = null;
  state.banner = { text: giveTo === 'ember' ? 'EMBER BALL' : 'HARBOR BALL', sub: '', t: 0, color: '#ffffff' };
  pickControlled();
}

function nearestTo(players, x, y) {
  let best = players[0], bd = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// A slow free ball is picked up by the nearest player — unless it was just
// knocked loose, in which case it is free for a beat first.
function tryPickup() {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.noPickupAllT > 0) return;
  if (ballSpeed(ball) > 260) return;
  let best = null, bd = 24;
  for (const p of allPlayers()) {
    if (ball.noPickup === p) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (!best) return;
  const prevFlight = state.passFlight;
  ball.owner = best;
  ball.vx = 0; ball.vy = 0;
  ball.lastTouch = best.team;
  state.passFlight = null;
  state.shotAtGoal = null;
  if (prevFlight && prevFlight.team === best.team && prevFlight.target === best) {
    // A pass found its man: the chain grows.
    if (best.team === 'ember') {
      state.chain++;
      state.bestChain = Math.max(state.bestChain, state.chain);
      rewardStamina(best, 12);
      playPass();
    }
  } else if (prevFlight && prevFlight.team !== best.team) {
    state.chain = 0;
  }
  pickControlled();
}

// Goal-line checks: a goal, a goalkeeper save, or the ball going dead.
function checkGoalLine() {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.x >= PITCH.right && isInsideGoalMouth(ball.y)) {
    onGoalScored('ember');
    return;
  }
  if (ball.x <= PITCH.left && isInsideGoalMouth(ball.y)) {
    onGoalScored('harbor');
    return;
  }
  // Goalkeeper save: the keeper smothers a shot near the line.
  for (const side of ['ember', 'harbor']) {
    const gk = state.players[side][0];
    const lineX = side === 'ember' ? PITCH.left : PITCH.right;
    if (Math.abs(ball.x - lineX) < 24 && Math.abs(ball.y - gk.y) < 30 && ballSpeed(ball) > 300) {
      const saveR = state.flash > 0 ? 16 : 24;
      if (Math.abs(ball.y - gk.y) < saveR) {
        ball.vx = -ball.vx * 0.35;
        ball.vy += (ball.y - gk.y) * 7;
        ball.vz = 120;
        ball.lastTouch = side;
        state.banner = { text: 'SAVED!', sub: 'The keeper gets a glove to it', t: 0, color: '#7dd3fc' };
        state.crowd = Math.min(100, state.crowd + 15);
        state.shotAtGoal = null;
        state.chain = 0;
        return;
      }
    }
  }
  if (ball.x < PITCH.left - 26 || ball.x > PITCH.right + 26 ||
      ball.y < PITCH.top - 22 || ball.y > PITCH.bottom + 22) {
    deadBallReset();
  }
}

function updateConfetti(dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter(c => c.life > 0);
}

// One frame of the match.
function updateGame(dt) {
  state.time += dt;
  if (state.shotAtGoal) state.shotAtGoalT += dt;
  // In demo (screenshot) mode the banner stays put so the shot is stable.
  if (state.banner && !state.demo) state.banner.t += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - 30 * dt);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - 0.8 * dt);
  state.crowd = Math.max(20, state.crowd - 5 * dt);
  updateConfetti(dt);
  if (state.phase === 'fulltime') return;
  if (state.phase === 'goal') {
    if (!state.demo) {
      state.goalT += dt;
      if (state.goalT > 2.6) {
        state.phase = 'playing';
        resetKickoff(state.goalTeam === 'ember' ? 'harbor' : 'ember');
        state.banner = null;
      }
    }
    // The ball stays in the net for the celebration; it does not fly away.
    return;
  }
  // Clock.
  if (!state.demo && !state.goldenGoal) {
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      if (state.score.ember === state.score.harbor) {
        state.goldenGoal = true;
        state.banner = { text: 'GOLDEN GOAL', sub: 'Next goal wins it', t: 0, color: '#ffd166' };
        playWhistle();
      } else {
        endMatch();
        return;
      }
    }
  }
  // Controlled player: keyboard movement and sprint.
  const me = state.controlled;
  const k = state.keys;
  let ix = 0, iy = 0;
  if (k['arrowleft'] || k['a']) ix -= 1;
  if (k['arrowright'] || k['d']) ix += 1;
  if (k['arrowup'] || k['w']) iy -= 1;
  if (k['arrowdown'] || k['s']) iy += 1;
  const sprinting = !!(k['shift'] && (ix || iy) && me.stamina > 0);
  if (me && (ix || iy)) {
    const d = Math.hypot(ix, iy);
    const sp = sprinting ? sprintSpeed(me) : 178 * (me.stamina < 25 ? 0.72 : 1) * (me.stumble > 0 ? 0.45 : 1);
    me.vx = (ix / d) * sp;
    me.vy = (iy / d) * sp;
    me.faceX = ix / d;
    me.faceY = iy / d;
  }
  if (me) updateStamina(me, dt, sprinting);
  // Shot charging.
  if (state.charging && state.ball.owner === me) {
    state.charge = Math.min(1, state.charge + dt / 0.9);
  } else if (!state.charging) {
    state.charge = 0;
  }
  // Everyone else thinks.
  if (state.ball.owner === me) state.passTarget = choosePassTarget(state, me);
  else if (!state.passFlight) state.passTarget = null;
  updateTeammates(state, dt);
  updateOpponents(state, dt);
  updateGoalkeepers(state, dt);
  for (const p of allPlayers()) applyPlayerMotion(p, dt);
  updateBall(state.ball, dt);
  if (state.passFlight) {
    state.passFlight.t += dt;
    if (state.passFlight.t > 2.5) state.passFlight = null;
  }
  tryPickup();
  checkGoalLine();
  // Keep the controlled player on the carrier (or nearest to the ball).
  pickControlled();
  if (state.ball.owner && state.ball.owner.team === 'harbor') {
    // Keep the controlled player near the action when defending.
    if (dist(me.x, me.y, state.ball.x, state.ball.y) > 420) pickControlled();
  }
}

// Draw one frame.
function drawGame() {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  ctx.fillStyle = '#14532d';
  ctx.fillRect(-20, -20, 1320, 760);
  drawCrowd(ctx, state, state.time);
  drawPitch(ctx);
  drawGoal(ctx, 'ember');
  drawGoal(ctx, 'harbor');
  // Pass-target call: a pulsing ring over the teammate to hit.
  if (state.passTarget && state.phase === 'playing') {
    const p = state.passTarget;
    const r = 20 + Math.sin(state.time * 8) * 3;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Charge ring around the shooter.
  if (state.charging && state.charge > 0 && state.controlled) {
    const p = state.controlled;
    ctx.strokeStyle = state.chain >= 3 ? '#ffd166' : '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.charge);
    ctx.stroke();
  }
  for (const p of state.players.harbor) drawPlayer(ctx, p, false);
  for (const p of state.players.ember) drawPlayer(ctx, p, p === state.controlled);
  drawBall(ctx, state.ball);
  // Confetti over everything.
  for (const c of state.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 3, c.y - 2, 6, 4);
  }
  ctx.restore();
  drawHUD(ctx, state);
  drawBanner(ctx, state.banner);
  if (state.phase === 'fulltime') drawResultScreen(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,209,102,${state.flash.toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
}

// Stage a fixed moment for a screenshot: real game states, timers frozen.
function stageDemo(mode) {
  state.demo = true;
  if (mode === 'chain') {
    startMatch();
    state.clock = 83;
    state.score = { ember: 1, harbor: 0 };
    state.chain = 3;
    state.bestChain = 3;
    state.crowd = 62;
    const mf = state.players.ember[3];
    const fw = state.players.ember[4];
    mf.x = 560; mf.y = 330;
    fw.x = 760; fw.y = 420;
    state.ball.owner = null;
    state.ball.x = 640; state.ball.y = 375;
    state.ball.vx = 300; state.ball.vy = 30;
    state.ball.trail = [{ x: 560, y: 340 }, { x: 590, y: 355 }, { x: 620, y: 368 }];
    state.passFlight = { target: fw, team: 'ember', from: mf, t: 0.4 };
    state.passTarget = fw;
    state.controlled = fw;
    state.banner = { text: 'CHAIN x3', sub: 'Thunder Shot ready — hold K and release', t: 0.4, color: '#ffd166' };
  } else if (mode === 'goal') {
    startMatch();
    state.clock = 41;
    state.score = { ember: 2, harbor: 1 };
    state.phase = 'goal';
    state.goalT = 0;
    state.goalTeam = 'ember';
    state.crowd = 100;
    state.ball.owner = null;
    state.ball.x = 1224; state.ball.y = 372;
    state.ball.vx = 0; state.ball.vy = 0;
    state.ball.trail = [{ x: 1150, y: 360 }, { x: 1180, y: 366 }, { x: 1210, y: 370 }];
    state.banner = { text: 'GOAL!', sub: 'Ember Athletic score — 2 : 1', t: 0.5, color: '#ffd166' };
    for (let i = 0; i < 130; i++) {
      state.confetti.push({
        x: 1180 + (Math.random() - 0.5) * 160,
        y: 380 + (Math.random() - 0.5) * 200,
        vx: (Math.random() - 0.5) * 200,
        vy: -Math.random() * 180,
        color: ['#ffd166', '#f87171', '#60a5fa', '#34d399', '#f472b6'][i % 5],
        life: 2.4,
      });
    }
  } else if (mode === 'fulltime') {
    startMatch();
    state.clock = 0;
    state.score = { ember: 2, harbor: 1 };
    state.stats = { ember: { shots: 9 }, harbor: { shots: 6 } };
    state.bestChain = 4;
    state.phase = 'fulltime';
    state.result = 'ember';
    state.banner = null;
  } else if (mode === 'preshot') {
    // Playtest staging: the controlled forward has the ball close to goal,
    // chain charged, so the shot is a Thunder Shot.
    state.demo = false;
    startMatch();
    state.clock = 60;
    state.chain = 3;
    state.bestChain = 3;
    const fw = state.players.ember[4];
    fw.x = 1080; fw.y = 380;
    state.ball.owner = fw;
    state.ball.x = fw.x + 17; state.ball.y = fw.y;
    state.controlled = fw;
    state.banner = null;
  } else {
    // kickoff: the opening whistle, nothing staged.
    startMatch();
  }
  // Demo banners sit at full visibility so the screenshot is stable.
  if (state.banner) state.banner.t = 0.5;
}

// Input: keyboard.
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  initAudio();
  if (key === 'r' && state.phase === 'fulltime') { startMatch(); return; }
  if (key === ' ' || key === 'j') {
    if (!e.repeat) doPass();
    state.keys[key] = true;
    return;
  }
  if (key === 'k') {
    if (!e.repeat && state.ball.owner === state.controlled) state.charging = true;
    state.keys[key] = true;
    return;
  }
  state.keys[key] = true;
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  state.keys[key] = false;
  if (key === 'k' && state.charging) {
    state.charging = false;
    doShoot(state.charge);
    state.charge = 0;
  }
});

// Input: mouse aims the pass and charges the shot toward the cursor.
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - r.left) * (1280 / r.width);
  state.mouse.y = (e.clientY - r.top) * (720 / r.height);
  state.mouse.seen = true;
});

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const r = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - r.left) * (1280 / r.width);
  state.mouse.y = (e.clientY - r.top) * (720 / r.height);
  state.mouse.seen = true;
  state.mouse.down = true;
  if (state.ball.owner === state.controlled) state.charging = true;
});

window.addEventListener('pointerup', () => {
  state.mouse.down = false;
  if (state.charging) {
    state.charging = false;
    doShoot(state.charge);
    state.charge = 0;
  }
});

// Main loop.
let lastT = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  updateGame(dt);
  drawGame();
  requestAnimationFrame(loop);
}

if (DEMO) stageDemo(DEMO);
else startMatch();
// Debug handle for play-testing: the live match state.
window.TCS_DEBUG = { state };
requestAnimationFrame(loop);
