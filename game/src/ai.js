// ai.js — the brains of the nine players the user does not control:
// teammates holding shape, opponents pressing and marking, goalkeepers
// guarding their line, and the carrier deciding when to shoot or pass.
// One clear job: decide where each AI player runs and what it does with the ball.

'use strict';

/** Where a player stands at kick-off, in pitch pixels. */
function anchorOf(p) {
  const fx = p.anchorFx;
  const fy = p.anchorFy;
  const x = p.team === 'home'
    ? PITCH.x + fx * PITCH.w
    : PITCH.x + PITCH.w - fx * PITCH.w;
  return { x, y: PITCH.y + fy * PITCH.h };
}

/** How far a player is from their own goal, as a fraction of the pitch. */
function ownHalfFactor(p) {
  const goal = defendGoalOf(p.team);
  const d = dist(p.x, p.y, goal.x, goal.y);
  return clamp(d / PITCH.w, 0, 1);
}

/** The most open teammate to pass to: forward, with no opponent nearby. */
function bestPassTarget(state, carrier) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const forward = TEAMS[carrier.team].attacksRight ? mate.x - carrier.x : carrier.x - mate.x;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === carrier.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const score = forward * 1.4 + nearestFoe * 1.8 - dist(mate.x, mate.y, carrier.x, carrier.y) * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Pass the ball to a teammate, leading them a little so it meets their run. */
function passToTeammate(state, carrier, target) {
  if (!target) return false;
  const lead = 0.22;
  const tx = target.x + (target.vx || 0) * lead;
  const ty = target.y + (target.vy || 0) * lead;
  const dx = tx - carrier.x;
  const dy = ty - carrier.y;
  const len = Math.hypot(dx, dy) || 1;
  state.ball.passTarget = target;
  releaseBall(state, (dx / len) * PASS_SPEED, (dy / len) * PASS_SPEED, 0);
  SoundBoard.playPass();
  return true;
}

/** Shoot at the opposition goal, aiming for the far corner from the carrier. */
function shootAtGoal(state, carrier) {
  const goal = attackGoalOf(carrier.team);
  const aimY = PITCH_CY + (carrier.y > PITCH_CY ? -1 : 1) * GOAL_HALF * 0.62;
  const power = clamp(0.55 + (1 - carrier.stamina / STAMINA_MAX) * 0.1 + 0.35, 0, 1);
  kickBallTowards(state, carrier, goal.x, aimY, power);
  state.ball.passTarget = null;
}

/** The carrier's decision each frame: shoot when close, pass when pressed. */
function decideWithBall(state, carrier, dt) {
  const goal = attackGoalOf(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, goal.x, goal.y);
  carrier.decideTimer = (carrier.decideTimer || 0) - dt;
  let nearestFoe = Infinity;
  for (const foe of state.players) {
    if (foe.team === carrier.team) continue;
    nearestFoe = Math.min(nearestFoe, dist(carrier.x, carrier.y, foe.x, foe.y));
  }
  // Pressed hard: get rid of it.
  if (nearestFoe < 34 && carrier.decideTimer <= 0) {
    carrier.decideTimer = 0.5;
    const target = bestPassTarget(state, carrier);
    if (target) return passToTeammate(state, carrier, target);
  }
  // In range with a sight of goal: shoot.
  if (goalDist < SHOOT_RANGE && Math.abs(carrier.y - PITCH_CY) < PITCH.h * 0.42) {
    if (carrier.decideTimer <= 0 || state.rng() < 0.02) {
      carrier.decideTimer = 0.8;
      shootAtGoal(state, carrier);
      return;
    }
  }
  // Otherwise dribble up the pitch, steering around the nearest opponent.
  const gx = goal.x;
  const gy = PITCH_CY + (carrier.y - PITCH_CY) * 0.35;
  let dx = gx - carrier.x;
  let dy = gy - carrier.y;
  for (const foe of state.players) {
    if (foe.team === carrier.team) continue;
    const d = dist(carrier.x, carrier.y, foe.x, foe.y);
    if (d < 70) {
      dx += (carrier.x - foe.x) * 1.6;
      dy += (carrier.y - foe.y) * 1.6;
    }
  }
  const speed = carrier.stamina > 25 ? SPRINT_SPEED * 0.82 : WALK_SPEED * 0.9;
  movePlayer(carrier, dx, dy, speed, dt);
  drainStamina(carrier, dt, true);
}

/** A goalkeeper shadows the ball along their line and rushes a close ball. */
function updateGoalkeeper(state, gk, dt) {
  const goal = defendGoalOf(gk.team);
  const b = state.ball;
  const ballComing = b.owner === null && Math.hypot(b.vx, b.vy) > 380 &&
    ((goal.sign < 0 && b.vx < 0) || (goal.sign > 0 && b.vx > 0));
  const closeBall = dist(b.x, b.y, goal.x, goal.y) < 190;
  let tx;
  let ty;
  if ((ballComing || closeBall) && !b.owner) {
    // Rush out to smother it.
    tx = b.x;
    ty = b.y;
  } else {
    tx = goal.x - goal.sign * 16; // a step off the line, inside the pitch
    const ballY = clamp(b.y, PITCH_CY - GOAL_HALF - 18, PITCH_CY + GOAL_HALF + 18);
    ty = PITCH_CY + (ballY - PITCH_CY) * 0.72;
  }
  const dx = tx - gk.x;
  const dy = ty - gk.y;
  if (Math.hypot(dx, dy) > 4) movePlayer(gk, dx, dy, GK_SPEED, dt);
}

/** An outfield player without the ball: hold shape, press, or support. */
function updateOutfieldAi(state, p, dt) {
  const b = state.ball;
  const anchor = anchorOf(p);
  const teamHasBall = b.owner && b.owner.team === p.team;
  const foeHasBall = b.owner && b.owner.team !== p.team;
  let tx = anchor.x;
  let ty = anchor.y;
  let speed = WALK_SPEED * 0.95;

  if (p.role === 'FW' && teamHasBall && b.owner !== p) {
    // Make a run: push up the pitch, ahead of the ball.
    const dir = TEAMS[p.team].attacksRight ? 1 : -1;
    tx = anchor.x + dir * 150;
    ty = anchor.y + (b.y - anchor.y) * 0.3;
    speed = WALK_SPEED * 1.05;
  } else if (foeHasBall) {
    // The nearest outfield player presses the carrier; the rest tuck in.
    const presser = nearestOutfieldTo(state, p.team, b.owner.x, b.owner.y);
    if (presser === p) {
      tx = b.owner.x;
      ty = b.owner.y;
      speed = SPRINT_SPEED * 0.92;
      drainStamina(p, dt, true);
    } else {
      const dir = TEAMS[p.team].attacksRight ? 1 : -1;
      tx = anchor.x + dir * (b.x - PITCH_CX) * 0.22;
      ty = anchor.y + (b.y - anchor.y) * 0.35;
    }
  } else if (!b.owner) {
    // Loose ball: the nearest player of each team chases it.
    const chaser = nearestOutfieldTo(state, p.team, b.x, b.y);
    if (chaser === p) {
      tx = b.x;
      ty = b.y;
      speed = SPRINT_SPEED * 0.9;
      drainStamina(p, dt, true);
    } else {
      tx = anchor.x + (b.x - PITCH_CX) * 0.18;
      ty = anchor.y + (b.y - anchor.y) * 0.25;
    }
  } else {
    // Our team has it: spread out to offer a pass.
    const dir = TEAMS[p.team].attacksRight ? 1 : -1;
    tx = anchor.x + dir * (b.x - PITCH_CX) * 0.3;
    ty = anchor.y + (b.y - anchor.y) * 0.3;
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  if (Math.hypot(dx, dy) > 5) movePlayer(p, dx, dy, speed, dt);
}

/** The closest outfield player of a team to a point. */
function nearestOutfieldTo(state, teamKey, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== teamKey || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Spend stamina while sprinting; recover it while walking. */
function drainStamina(p, dt, sprinting) {
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  } else {
    p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
  }
}

/** Run one AI tick for every player the user does not control. */
function updateAi(state, dt) {
  for (const p of state.players) {
    if (p === state.controlled) continue;
    if (p.role === 'GK') {
      updateGoalkeeper(state, p, dt);
      continue;
    }
    if (state.ball.owner === p) {
      decideWithBall(state, p, dt);
    } else {
      drainStamina(p, dt, false);
      updateOutfieldAi(state, p, dt);
    }
  }
}
