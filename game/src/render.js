// render.js — everything the eye sees: the stadium, the pitch, the players,
// the ball, the scoreboard, the banners and the title / full-time screens.
// One clear job: paint the current state onto the canvas. No game logic here.

'use strict';

/** The crowd: fixed seats with a team colour and a bob phase, from the seed. */
const Crowd = {
  dots: [],
  /** Build the crowd once from a seeded rng so screenshots are stable. */
  build(rng) {
    this.dots = [];
    const palette = ['#ffd9a0', '#ff9d5c', '#7ec8e3', '#ffffff', '#ffb3c1', '#ffe066'];
    const rows = [
      { y0: 62, y1: 102, x0: 40, x1: 1240, n: 260 },
      { y0: 664, y1: 706, x0: 40, x1: 1240, n: 260 },
      { y0: 120, y1: 650, x0: 8, x1: 78, n: 90 },
      { y0: 120, y1: 650, x0: 1202, x1: 1272, n: 90 },
    ];
    for (const row of rows) {
      for (let i = 0; i < row.n; i++) {
        this.dots.push({
          x: row.x0 + rng() * (row.x1 - row.x0),
          y: row.y0 + rng() * (row.y1 - row.y0),
          color: palette[Math.floor(rng() * palette.length)],
          phase: rng() * Math.PI * 2,
          size: 2.2 + rng() * 2.2,
        });
      }
    }
  },
};

/** Round-rectangle path helper (older canvas APIs lack ctx.roundRect). */
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The stadium shell: dark stands, floodlight glow and the animated crowd. */
function drawStadium(ctx, state, time) {
  ctx.fillStyle = '#101826';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glow from the corners.
  const glow = ctx.createRadialGradient(140, 40, 20, 140, 40, 420);
  glow.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 560, 320);
  const glow2 = ctx.createRadialGradient(1140, 40, 20, 1140, 40, 420);
  glow2.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow2.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(720, 0, 560, 320);
  // The crowd, bobbing harder the more excited they are.
  const excitement = state.crowdExcitement;
  for (const dot of Crowd.dots) {
    const bob = Math.sin(time * 2.2 + dot.phase) * (1 + excitement * 5);
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.55 + excitement * 0.45;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bob * 0.6, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The pitch: mown stripes, white markings, penalty boxes and goals. */
function drawPitch(ctx) {
  // Grass with alternating mown stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? gx : gx - 165, PITCH_CY - 132, 165, 264,
    );
    ctx.strokeRect(
      side === 0 ? gx : gx - 62, PITCH_CY - 78, 62, 156,
    );
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(gx + dir * 118, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 118, PITCH_CY, 88, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs (quarter circles inside the pitch).
    const corners = [
      { x: PITCH.x, y: PITCH.y, a0: 0, a1: Math.PI / 2 },
      { x: PITCH.x + PITCH.w, y: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
      { x: PITCH.x, y: PITCH.y + PITCH.h, a0: -Math.PI / 2, a1: 0 },
      { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h, a0: Math.PI, a1: Math.PI * 1.5 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 16, c.a0, c.a1);
      ctx.stroke();
    }
  }
  drawGoal(ctx, PITCH.x, -1);
  drawGoal(ctx, PITCH.x + PITCH.w, 1);
}

/** One goal: white posts, a net, and the mouth it guards. */
function drawGoal(ctx, lineX, side) {
  const x0 = side < 0 ? lineX - GOAL_DEPTH : lineX;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, PITCH_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
  // Net mesh.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x0 + (GOAL_DEPTH * i) / 4, PITCH_CY - GOAL_HALF);
    ctx.lineTo(x0 + (GOAL_DEPTH * i) / 4, PITCH_CY + GOAL_HALF);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x0, PITCH_CY - GOAL_HALF + (GOAL_HALF * 2 * i) / 6);
    ctx.lineTo(x0 + GOAL_DEPTH, PITCH_CY - GOAL_HALF + (GOAL_HALF * 2 * i) / 6);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lineX, PITCH_CY - GOAL_HALF);
  ctx.lineTo(lineX, PITCH_CY + GOAL_HALF);
  ctx.stroke();
}

/** One player: shadow, kit disc, number, facing tick, name for the striker. */
function drawPlayer(ctx, state, p) {
  const isControlled = p === state.controlled && state.screen === 'play';
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring and stamina bar.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bw = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - bw / 2, p.y - PLAYER_RADIUS - 16, bw, 6);
    ctx.fillStyle = p.stamina > 30 ? '#7CFC00' : '#ff5a3c';
    ctx.fillRect(p.x - bw / 2 + 1, p.y - PLAYER_RADIUS - 15, (bw - 2) * (p.stamina / STAMINA_MAX), 4);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name.toUpperCase(), p.x, p.y - PLAYER_RADIUS - 21);
  }
  // Kit disc.
  const team = TEAMS[p.team];
  ctx.fillStyle = p.role === 'GK' ? team.gkShirt : team.shirt;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * (PLAYER_RADIUS + 3), p.y + Math.sin(p.facing) * (PLAYER_RADIUS + 3));
  ctx.stroke();
  // Number.
  ctx.fillStyle = p.role === 'GK' && p.team === 'home' ? '#222222' : '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  ctx.textBaseline = 'alphabetic';
}

/** The ball: a white disc with black patches, a shadow, and lift when shot. */
function drawBall(ctx, state) {
  const b = state.ball;
  const lift = b.z || 0;
  // Ground shadow shrinks as the ball rises.
  const shadowScale = clamp(1 - lift / 220, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + BALL_RADIUS - 1, BALL_RADIUS * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(b.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Patches.
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(b.x, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x - 4, by - 3, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 4, by + 3, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Speed trail for a hard shot.
  if (b.shot && !b.owner) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x, by);
    ctx.lineTo(b.x - b.vx * 0.05, by - b.vy * 0.05);
    ctx.stroke();
  }
}

/** Confetti and grass puffs. */
function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'confetti') {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 3, pt.y - 2, 6, 4);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = alpha * 0.7;
      ctx.fillStyle = '#d8f3c0';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

/** Format the clock as M:SS. */
function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The scoreboard bar: teams, score, clock, and the match state. */
function drawScoreboard(ctx, state) {
  const bw = 560;
  const bx = (VIEW_W - bw) / 2;
  const by = 4;
  ctx.fillStyle = 'rgba(8,12,20,0.88)';
  roundRectPath(ctx, bx, by, bw, 62, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillText('FOX', bx + 78, by + 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score.home}  —  ${state.score.away}`, bx + bw / 2, by + 22);
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillText('SHK', bx + bw - 78, by + 22);
  // Second row: the clock and the match state.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  const label = state.screen === 'fulltime' ? 'FULL TIME'
    : state.screen === 'paused' ? 'PAUSED'
    : state.screen === 'goal' ? 'GOAL!'
    : state.screen === 'title' ? 'KICK-OFF SOON' : 'EMBER CUP · 3:00 MATCH';
  ctx.fillText(`${formatClock(state.clock)}   ·   ${label}`, bx + bw / 2, by + 47);
  ctx.textBaseline = 'alphabetic';
}

/** The bottom help line during play. */
function drawHelpLine(ctx, state) {
  if (state.screen !== 'play') return;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(
    'WASD / arrows move · SPACE shoot or pass · X pass · CLICK pass toward the click · SHIFT sprint · P pause · M mute · R restart',
    VIEW_W / 2, VIEW_H - 8,
  );
}

/** The big GOAL! banner with the scorer's name. */
function drawGoalBanner(ctx, state) {
  const t = state.goalBanner / GOAL_BANNER_SECONDS;
  const scale = t > 0.85 ? 1 + (t - 0.85) * 2.2 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(t * 3, 0, 1);
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const last = state.scorers[state.scorers.length - 1];
  if (last) ctx.fillText(`${last.name} · ${last.teamName} · ${last.minute}'`, 0, 44);
  ctx.restore();
}

/** The title screen: the cup, the teams, the controls, kick-off prompt. */
function drawTitleScreen(ctx, state, time) {
  ctx.fillStyle = 'rgba(6,10,18,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bounce = Math.sin(time * 2) * 6;
  ctx.textAlign = 'center';
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText('EMBER CUP', VIEW_W / 2, 210 + bounce);
  const grad = ctx.createLinearGradient(0, 130, 0, 230);
  grad.addColorStop(0, '#ffd23f');
  grad.addColorStop(1, '#ff7a1a');
  ctx.fillStyle = grad;
  ctx.fillText('EMBER CUP', VIEW_W / 2, 210 + bounce);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Ember Foxes  vs  Tide Sharks', VIEW_W / 2, 268);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('A 3-minute, 5-a-side arcade match. First whistle to full time — most goals wins.', VIEW_W / 2, 310);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e8f0ff';
  const lines = [
    'WASD / arrows — move your ringed player (auto-switches to the Fox nearest the ball)',
    'SPACE — shoot when close to goal, pass when further out   ·   X — pass to a teammate',
    'CLICK — pass toward the click (or shoot if you click inside the goal)   ·   SHIFT — sprint (uses stamina)',
    'P — pause   ·   M — mute   ·   R — restart the match',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 368 + i * 30));
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = Math.floor(time * 1.6) % 2 === 0 ? '#ffd23f' : '#ffffff';
  ctx.fillText('Press SPACE or CLICK to kick off', VIEW_W / 2, 540);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('An original game — own teams, art and sounds. No network, no libraries.', VIEW_W / 2, 600);
}

/** The full-time screen: result, score, scorers and restart. */
function drawFullTimeScreen(ctx, state) {
  ctx.fillStyle = 'rgba(6,10,18,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const homeWon = state.score.home > state.score.away;
  const drawn = state.score.home === state.score.away;
  const result = drawn ? 'IT\'S A DRAW' : homeWon ? 'FOXES WIN!' : 'SHARKS WIN!';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(result, VIEW_W / 2, 190);
  ctx.fillStyle = drawn ? '#ffffff' : homeWon ? '#ff7a1a' : '#1596c9';
  ctx.fillText(result, VIEW_W / 2, 190);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('FULL TIME', VIEW_W / 2, 240);
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(`FOX ${state.score.home} — ${state.score.away} SHK`, VIEW_W / 2, 320);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  if (state.scorers.length === 0) {
    ctx.fillText('No goals — a goalless stalemate under the lights.', VIEW_W / 2, 372);
  } else {
    state.scorers.forEach((s, i) => {
      ctx.fillText(`${s.minute}'  ${s.name} (${s.teamName})`, VIEW_W / 2, 372 + i * 30);
    });
  }
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('Press R or CLICK to play again', VIEW_W / 2, 560);
}

/** The pause overlay. */
function drawPausedScreen(ctx) {
  ctx.fillStyle = 'rgba(6,10,18,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', VIEW_W / 2, 330);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('Press P to resume · R to restart · M to mute', VIEW_W / 2, 380);
}

/** Paint one frame of the current state. */
function renderGame(ctx, state, time) {
  drawStadium(ctx, state, time);
  drawPitch(ctx);
  for (const p of state.players) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawParticles(ctx, state);
  drawScoreboard(ctx, state);
  drawHelpLine(ctx, state);
  if (state.screen === 'goal' && state.goalBanner > 0) drawGoalBanner(ctx, state);
  if (state.screen === 'title') drawTitleScreen(ctx, state, time);
  if (state.screen === 'fulltime') drawFullTimeScreen(ctx, state);
  if (state.screen === 'paused') drawPausedScreen(ctx);
}
