// main.js — the game itself: state, the loop, kick-off, goals, the clock
// and full time, plus the player's actions (move, pass, shoot, tackle).
// One clear job: run the match. Rendering lives in render.js, brains in ai.js.

'use strict';

/** Build the ten players from the squad lists. */
function buildPlayers() {
  const players = [];
  for (const def of SQUAD) {
    players.push(makePlayer('home', def));
  }
  for (const def of AWAY_SQUAD) {
    players.push(makePlayer('away', def));
  }
  return players;
}

/** One player object from a squad definition. */
function makePlayer(teamKey, def) {
  const anchor = {
    fx: def.fx,
    fy: def.fy,
  };
  const x = teamKey === 'home'
    ? PITCH.x + def.fx * PITCH.w
    : PITCH.x + PITCH.w - def.fx * PITCH.w;
  return {
    team: teamKey,
    num: def.num,
    name: def.name,
    role: def.role,
    anchorFx: anchor.fx,
    anchorFy: anchor.fy,
    x,
    y: PITCH.y + def.fy * PITCH.h,
    vx: 0,
    vy: 0,
    facing: teamKey === 'home' ? 0 : Math.PI,
    stamina: STAMINA_MAX,
    tackleTime: 0,
    decideTimer: 0,
  };
}

/** A fresh match state, before kick-off. */
function createMatchState(seed) {
  const state = {
    rng: makeSeededRandom(seed),
    screen: 'title',
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    scorers: [],
    players: buildPlayers(),
    ball: {
      x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0,
      owner: null, lastTouch: null, passTarget: null, freeTimer: 0, shot: false,
    },
    controlled: null,
    switchTimer: 0,
    goalBanner: 0,
    goalScorer: null,
    crowdExcitement: 0.15,
    particles: [],
    elapsed: 0,
    time: 0,
    muted: false,
    staged: false, // true while a ?shot= scene is staged: the game holds its pose
  };
  state.controlled = state.players.find((p) => p.name === 'Rex');
  return state;
}

/** Reset the players and the ball to kick-off positions. */
function resetPositions(state, kickingOffTeam) {
  for (const p of state.players) {
    const a = anchorOf(p);
    p.x = a.x;
    p.y = a.y;
    p.stamina = STAMINA_MAX;
    p.tackleTime = 0;
    p.decideTimer = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
  }
  const kicker = state.players.find(
    (p) => p.team === kickingOffTeam && p.role === 'FW' && p.num === 9,
  ) || state.players.find((p) => p.team === kickingOffTeam && p.role === 'FW');
  state.ball.x = PITCH_CX;
  state.ball.y = PITCH_CY;
  giveBallTo(state, kicker);
  state.controlled = state.players.find((p) => p.name === 'Rex');
  state.switchTimer = 0;
}

/** Reset the whole match: score, clock, scorers and positions. */
function resetMatch(state) {
  state.score = { home: 0, away: 0 };
  state.scorers = [];
  state.clock = MATCH_SECONDS;
  state.elapsed = 0;
  state.goalBanner = 0;
  state.crowdExcitement = 0.15;
  state.particles = [];
  resetPositions(state, 'home');
}

/** Start the match from the title screen. */
function startMatch(state) {
  resetMatch(state);
  state.screen = 'play';
  SoundBoard.unlock();
  SoundBoard.playWhistle(false);
  SoundBoard.playClick();
}

/** The minute of the match, for the scorers list (1' .. 3'). */
function currentMinute(state) {
  return clamp(Math.floor(state.elapsed / 60) + 1, 1, 3);
}

/** A goal was scored: update the score, celebrate, then kick off again. */
function onGoalScored(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  const scorer = state.ball.lastTouch;
  const scorerName = scorer ? scorer.name : 'Unknown';
  const teamName = TEAMS[scoringTeam].name;
  state.scorers.push({ name: scorerName, teamName, minute: currentMinute(state) });
  state.screen = 'goal';
  state.goalBanner = GOAL_BANNER_SECONDS;
  state.crowdExcitement = 1;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  spawnGoalConfetti(state);
  if (scoringTeam === 'home') SoundBoard.playGoalCheer();
  else SoundBoard.playConcedeGroan();
  SoundBoard.playWhistle(false);
  // The conceding team kicks off.
  state.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
}

/** End the match: whistle, confetti if the Foxes won, full-time screen. */
function endMatch(state) {
  state.screen = 'fulltime';
  state.clock = 0;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  SoundBoard.playWhistle(true);
  if (state.score.home > state.score.away) {
    state.crowdExcitement = 1;
    spawnGoalConfetti(state);
    SoundBoard.playGoalCheer();
  }
}

/** Pick the Fox the user controls: the outfield Fox nearest the ball. */
function updateControlledPlayer(state, dt) {
  state.switchTimer -= dt;
  if (state.switchTimer > 0) return;
  const b = state.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && best !== state.controlled) {
    state.controlled = best;
    state.switchTimer = SWITCH_COOLDOWN;
  }
}

/** The user's actions for one frame: move, sprint, pass, shoot, tackle. */
function updateControlledInput(state, dt) {
  const p = state.controlled;
  if (!p) return;
  const move = Input.moveVector();
  const sprinting = Input.sprinting() && p.stamina > 1 && (move.x !== 0 || move.y !== 0);
  const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
  if (move.x !== 0 || move.y !== 0) {
    movePlayer(p, move.x, move.y, speed, dt);
  }
  drainStamina(p, dt, sprinting);

  // Mouse click: pass toward the click, or shoot if the click is in the goal.
  const click = Input.takeClick();
  if (click) {
    handleClickAction(state, p, click);
    return;
  }
  // Space: shoot when close to goal, otherwise pass. X: always pass.
  if (Input.anyHeld(KEYS.shoot)) {
    Input.held.delete('Space');
    handleShootOrPass(state, p);
  } else if (Input.anyHeld(KEYS.pass)) {
    Input.held.delete('KeyX');
    handlePassAction(state, p);
  }
}

/** Space: shoot if in range of the goal, else pass to the best teammate. */
function handleShootOrPass(state, p) {
  const b = state.ball;
  if (b.owner === p) {
    const goal = attackGoalOf('home');
    if (dist(p.x, p.y, goal.x, goal.y) < SHOOT_RANGE) {
      shootAtGoal(state, p);
      state.ball.passTarget = null;
    } else {
      handlePassAction(state, p);
    }
  } else if (b.owner && b.owner.team === 'away' &&
    dist(p.x, p.y, b.owner.x, b.owner.y) < 40) {
    // Lunge at the carrier to win it back.
    movePlayer(p, b.owner.x - p.x, b.owner.y - p.y, SPRINT_SPEED, 0.12);
  }
}

/** X: pass to the most open teammate. */
function handlePassAction(state, p) {
  if (state.ball.owner !== p) return;
  const target = bestPassTarget(state, p);
  if (target) {
    state.ball.passTarget = target;
    passToTeammate(state, p, target);
  }
}

/** A mouse click: pass toward the point, or shoot when it lands in the goal. */
function handleClickAction(state, p, click) {
  const b = state.ball;
  const inGoalMouth = click.x > PITCH.x + PITCH.w - 60 &&
    Math.abs(click.y - PITCH_CY) < GOAL_HALF + 30;
  if (b.owner === p) {
    if (inGoalMouth) {
      const goal = attackGoalOf('home');
      kickBallTowards(state, p, goal.x, clamp(click.y, PITCH_CY - GOAL_HALF + 12, PITCH_CY + GOAL_HALF - 12),
        0.7 + 0.3 * (p.stamina / STAMINA_MAX));
      state.ball.passTarget = null;
    } else {
      // A ground pass toward the click: lead the nearest teammate that way.
      const dx = click.x - p.x;
      const dy = click.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      state.ball.passTarget = null;
      releaseBall(state, (dx / len) * PASS_SPEED, (dy / len) * PASS_SPEED, 0);
      SoundBoard.playPass();
    }
  } else {
    // No ball: run toward the click for a moment.
    p.clickTarget = { x: click.x, y: click.y, until: state.time + 0.9 };
  }
}

/** Step the particles: confetti falls, puffs fade. */
function stepParticles(state, dt) {
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') pt.vy = Math.min(pt.vy + 60 * dt, 120);
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

/** One simulation tick. */
function stepGame(state, dt) {
  state.time += dt;
  if (state.staged) {
    // A staged scene holds its pose, but a carried ball still rides at its
    // carrier's feet so the render shows it where it belongs.
    if (state.ball.owner) {
      const carrier = state.ball.owner;
      state.ball.x = carrier.x + Math.cos(carrier.facing) * DRIBBLE_OFFSET;
      state.ball.y = carrier.y + Math.sin(carrier.facing) * DRIBBLE_OFFSET;
    }
    return;
  }
  if (state.screen === 'goal') {
    state.goalBanner -= dt;
    stepParticles(state, dt);
    state.crowdExcitement = Math.max(0.4, state.crowdExcitement - dt * 0.2);
    if (state.goalBanner <= 0) {
      resetPositions(state, state.kickoffTeam || 'away');
      state.screen = 'play';
    }
    return;
  }
  if (state.screen !== 'play') return;

  state.clock -= dt;
  state.elapsed += dt;
  if (state.clock <= 0) {
    endMatch(state);
    return;
  }
  updateControlledPlayer(state, dt);
  updateControlledInput(state, dt);
  // A click-to-run target, if one was set.
  const p = state.controlled;
  if (p && p.clickTarget && state.time < p.clickTarget.until && state.ball.owner !== p) {
    const dx = p.clickTarget.x - p.x;
    const dy = p.clickTarget.y - p.y;
    if (Math.hypot(dx, dy) > 8) movePlayer(p, dx, dy, WALK_SPEED, dt);
  }
  updateAi(state, dt);
  const goal = stepBall(state, dt);
  if (goal) {
    onGoalScored(state, goal);
    return;
  }
  tryTrapBall(state);
  tryTackle(state, dt);
  // Keep players out of each other's space.
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      separatePlayers(state.players[i], state.players[j]);
    }
  }
  stepParticles(state, dt);
  state.crowdExcitement = Math.max(0.12, state.crowdExcitement - dt * 0.08);
  SoundBoard.updateMurmur(dt, true);
}

/** Boot the game: build state, wire input, stage a screenshot scene if asked. */
function bootEmberCup() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = readShotParams();
  const state = createMatchState(params.seed);
  Crowd.build(state.rng);
  Input.attach(canvas);

  // The test handle: live state plus the actions a scripted playthrough needs.
  window.__game = {
    state,
    start: () => startMatch(state),
    restart: () => { resetMatch(state); state.screen = 'play'; },
    scoreGoal: (team) => onGoalScored(state, team),
    setClock: (seconds) => { state.clock = seconds; },
    setBall: (x, y) => {
      state.ball.owner = null;
      state.ball.x = x;
      state.ball.y = y;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
    },
    giveBall: (name) => {
      const p = state.players.find((pl) => pl.name === name);
      if (p) giveBallTo(state, p);
    },
    pressSpace: () => {
      const p = state.controlled;
      if (p) handleShootOrPass(state, p);
    },
    moveControlled: (dx, dy, seconds) => {
      const p = state.controlled;
      if (!p) return;
      const steps = Math.max(1, Math.round(seconds * 60));
      for (let i = 0; i < steps; i++) movePlayer(p, dx, dy, WALK_SPEED, 1 / 60);
    },
    step: (dt) => stepGame(state, dt),
  };
  window.__gameToggleMute = () => {
    state.muted = SoundBoard.toggleMute();
  };
  window.__gameTogglePause = () => {
    if (state.screen === 'play') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'play';
  };
  window.__gameRestart = () => {
    resetMatch(state);
    state.screen = 'play';
    SoundBoard.playWhistle(false);
  };

  if (params.shot) {
    stageShotScene(state, params.shot, params.seed);
  }

  // Title screen: a click or Space kicks off. Full time: a click or R restarts.
  const kickOffOnInput = () => {
    if (state.screen === 'title') startMatch(state);
    else if (state.screen === 'fulltime') window.__gameRestart();
  };
  canvas.addEventListener('mousedown', kickOffOnInput);
  window.addEventListener('keydown', (ev) => {
    if ((ev.code === 'Space' || ev.code === 'Enter') && state.screen === 'title') {
      ev.preventDefault();
      kickOffOnInput();
    }
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepGame(state, dt);
    renderGame(ctx, state, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', bootEmberCup);
