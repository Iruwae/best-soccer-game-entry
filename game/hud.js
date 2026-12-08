// hud.js — everything drawn over the game: the crowd, the scoreboard, the
// clock, the passing-chain meter, stamina, banners and the result screen.

import { PITCH } from './pitch.js';

void PITCH;

// Crowd dots in the stands above and below the pitch, bouncing with excitement.
const CROWD_COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#fb923c'];

export function drawCrowd(ctx, state, time) {
  const excitement = 0.25 + (state.crowd / 100) * 0.75;
  const strips = [
    { y0: 66, y1: 82 },
    // The bottom strip stays thin so the stamina bar and hints stay readable.
    { y0: 702, y1: 716 },
  ];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const s of strips) {
    for (let x = 78; x < 1204; x += 13) {
      for (let y = s.y0 + 5; y < s.y1; y += 11) {
        const r = rnd();
        if (r < 0.18) continue;
        const bounce = Math.abs(Math.sin(time * 9 + x * 0.05 + y)) * 3.2 * excitement;
        ctx.fillStyle = CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)];
        ctx.beginPath();
        ctx.arc(x, y - bounce, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// One lightning bolt. Filled gold when lit, dark outline when not.
export function drawBolt(ctx, x, y, s, lit) {
  ctx.beginPath();
  ctx.moveTo(x + 2 * s, y - 14 * s);
  ctx.lineTo(x - 5 * s, y + 2 * s);
  ctx.lineTo(x - 0.5 * s, y + 2 * s);
  ctx.lineTo(x - 2 * s, y + 14 * s);
  ctx.lineTo(x + 5 * s, y - 2 * s);
  ctx.lineTo(x + 0.5 * s, y - 2 * s);
  ctx.closePath();
  ctx.fillStyle = lit ? '#ffd166' : 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.strokeStyle = lit ? '#b45309' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// The top bar: team names, score, clock, chain meter and crowd meter.
export function drawHUD(ctx, state) {
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(0, 0, 1280, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(0, 64, 1280, 2);
  ctx.textBaseline = 'middle';
  // Ember, left.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f87171';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('EMBER ATHLETIC', 24, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(String(state.score.ember), 24, 48);
  // Harbor, right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#60a5fa';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('HARBOR CITY', 1256, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(String(state.score.harbor), 1256, 48);
  // Clock, centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  const clock = state.goldenGoal ? 'GOLDEN GOAL' : formatClock(state.clock);
  ctx.fillText(clock, 640, 26);
  // Chain meter, under the clock.
  const cx = 640;
  ctx.fillStyle = '#9fb4c8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('CHAIN', cx - 44, 50);
  for (let i = 0; i < 3; i++) {
    drawBolt(ctx, cx - 26 + i * 20, 50, 0.85, state.chain > i);
  }
  ctx.textAlign = 'left';
  if (state.chain >= 3) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('THUNDER READY', cx + 34, 50);
  } else if (state.chain > 0) {
    ctx.fillStyle = '#dfe8f2';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('x' + state.chain, cx + 34, 50);
  }
  // Crowd meter, far right under the score: label left of the bar.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('CROWD', 1132, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(1140, 58, 100, 7);
  ctx.fillStyle = state.crowd > 70 ? '#ffd166' : '#60a5fa';
  ctx.fillRect(1140, 58, 100 * (state.crowd / 100), 7);
  // Stamina bar for the controlled player, bottom left (clear of the crowd).
  const p = state.controlled;
  if (p) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb4c8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('STAMINA  #' + p.num, 24, 690);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(110, 684, 120, 10);
    ctx.fillStyle = p.stamina < 25 ? '#f59e0b' : '#4ade80';
    ctx.fillRect(110, 684, 120 * (p.stamina / 100), 10);
  }
  // Controls hint, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(223,232,242,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move · SPACE pass / tackle · hold K shoot · SHIFT sprint', 1256, 690);
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// A big centre-screen banner with a sub-line.
export function drawBanner(ctx, banner) {
  if (!banner) return;
  const age = banner.t;
  const alpha = age < 0.15 ? age / 0.15 : age > 1.9 ? Math.max(0, 1 - (age - 1.9) / 0.5) : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = banner.color || '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(banner.text, 640, 330);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(banner.sub || '', 640, 380);
  ctx.restore();
}

// The full-time panel: score, winner, shots, and how to play again.
export function drawResultScreen(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,24,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  const w = 560, h = 330, x = 640 - w / 2, y = 195;
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fb4c8';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('FULL TIME', 640, y + 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(state.score.ember + '  —  ' + state.score.harbor, 640, y + 96);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = state.result === 'ember' ? '#f87171' : state.result === 'harbor' ? '#60a5fa' : '#ffd166';
  const line = state.result === 'ember'
    ? 'EMBER ATHLETIC WIN!'
    : state.result === 'harbor' ? 'HARBOR CITY WIN' : 'DRAW — GOLDEN GOAL DECIDED NOTHING? NO — A DRAW';
  ctx.fillText(state.result === 'draw' ? 'IT ENDS LEVEL' : line, 640, y + 150);
  if (state.goldenGoal && state.result !== 'draw') {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Decided by a golden goal', 640, y + 182);
  }
  ctx.fillStyle = '#dfe8f2';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(
    'Shots  Ember ' + state.stats.ember.shots + '  ·  Harbor ' + state.stats.harbor.shots +
    '      Pass chains best: ' + state.bestChain, 640, y + 224);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', 640, y + 272);
}
