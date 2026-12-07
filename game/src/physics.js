// physics.js — the ball and the players: movement, dribbling, tackling,
// passing, shooting, bounces and goals. One clear job: the match's physics.

'use strict';

/** Distance between two points. */
function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Clamp a value into [min, max]. */
function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** The goal a team attacks: its centre and which side of the pitch it is on. */
function attackGoalOf(teamKey) {
  const attacksRight = TEAMS[teamKey].attacksRight;
  return {
    x: attacksRight ? PITCH.x + PITCH.w : PITCH.x,
    y: PITCH_CY,
    sign: attacksRight ? 1 : -1,
  };
}

/** The goal a team defends. */
function defendGoalOf(teamKey) {
  return attackGoalOf(teamKey === 'home' ? 'away' : 'home');
}

/**
 * Move a player by a direction vector for one frame, keeping them on the pitch
 * (goalkeepers may step a little past the line into their net).
 * @param {object} p the player
 * @param {number} dx -1..1
 * @param {number} dy -1..1
 * @param {number} speed pixels per second
 * @param {number} dt seconds
 */
function movePlayer(p, dx, dy, speed, dt) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  p.x += (dx / len) * speed * dt;
  p.y += (dy / len) * speed * dt;
  p.facing = Math.atan2(dy, dx);
  const margin = p.role === 'GK' ? GOAL_DEPTH + 4 : 0;
  p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
}

/**
 * Keep two players from overlapping: push them apart along their centre line.
 */
function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PLAYER_RADIUS * 2 - 1;
  if (d < 0.001 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

/**
 * Give the ball to a player: it sticks just ahead of them while they dribble.
 */
function giveBallTo(state, player) {
  state.ball.owner = player;
  state.ball.passTarget = null;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lastTouch = player;
  state.ball.freeTimer = 0;
}

/**
 * Release the ball from its carrier with a velocity and an optional lift.
 */
function releaseBall(state, vx, vy, vz) {
  state.ball.owner = null;
  state.ball.vx = vx;
  state.ball.vy = vy;
  state.ball.vz = vz || 0;
  state.ball.freeTimer = 0.12; // nobody traps it in the first instant
  state.ball.shot = Math.hypot(vx, vy) > SHOT_SPEED_MIN * 0.9;
}

/**
 * Kick the ball from a carrier towards a point, with a power of 0..1.
 * The shot rises a little with power, so a hard shot visibly lifts off.
 */
function kickBallTowards(state, from, tx, ty, power) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power;
  releaseBall(
    state,
    (dx / len) * speed,
    (dy / len) * speed,
    60 + 170 * power,
  );
  SoundBoard.playKick(power);
  spawnKickPuff(state, from.x, from.y);
}

/** A small puff of grass where a kick happened. */
function spawnKickPuff(state, x, y) {
  for (let i = 0; i < 6; i++) {
    state.particles.push({
      kind: 'puff',
      x,
      y,
      vx: (state.rng() - 0.5) * 90,
      vy: -20 - state.rng() * 50,
      life: 0.35 + state.rng() * 0.2,
      maxLife: 0.55,
    });
  }
}

/**
 * Step the ball for one frame: free flight, friction, gravity, wall bounces
 * and goal detection. Returns 'home' | 'away' when a goal was scored, else null.
 */
function stepBall(state, dt) {
  const b = state.ball;
  if (b.owner) {
    // Dribbling: the ball rides just ahead of its carrier.
    const p = b.owner;
    b.x = p.x + Math.cos(p.facing) * DRIBBLE_OFFSET;
    b.y = p.y + Math.sin(p.facing) * DRIBBLE_OFFSET;
    b.z = 0;
    return null;
  }
  b.freeTimer = Math.max(0, b.freeTimer - dt);
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const drag = Math.exp(-(b.shot ? BALL_SHOT_FRICTION : BALL_FRICTION) * dt);
  b.vx *= drag;
  b.vy *= drag;
  if (b.z > 0 || b.vz > 0) {
    b.z += b.vz * dt;
    b.vz -= BALL_GRAVITY * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
      b.shot = false;
    }
  }
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 12) {
    b.vx = 0;
    b.vy = 0;
  }

  // Goal mouths: the ball may cross the line only inside the mouth and
  // under the crossbar; anywhere else the line is a wall.
  const inMouth = Math.abs(b.y - PITCH_CY) < GOAL_HALF;
  if (b.x - BALL_RADIUS < PITCH.x) {
    if (inMouth && b.z < CROSSBAR_Z) return 'away'; // into the left goal: away scores
    b.x = PITCH.x + BALL_RADIUS;
    b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x + BALL_RADIUS > PITCH.x + PITCH.w) {
    if (inMouth && b.z < CROSSBAR_Z) return 'home'; // into the right goal: home scores
    b.x = PITCH.x + PITCH.w - BALL_RADIUS;
    b.vx = -Math.abs(b.vx) * 0.55;
  }
  if (b.y - BALL_RADIUS < PITCH.y) {
    b.y = PITCH.y + BALL_RADIUS;
    b.vy = Math.abs(b.vy) * 0.55;
  }
  if (b.y + BALL_RADIUS > PITCH.y + PITCH.h) {
    b.y = PITCH.y + PITCH.h - BALL_RADIUS;
    b.vy = -Math.abs(b.vy) * 0.55;
  }
  return null;
}

/**
 * A free ball near a player is trapped by them — unless it is flying too
 * fast and high, in which case it sails past. Returns the new owner or null.
 */
function tryTrapBall(state) {
  const b = state.ball;
  if (b.owner || b.freeTimer > 0 || b.z > 26) return null;
  const speed = Math.hypot(b.vx, b.vy);
  for (const p of state.players) {
    if (dist(p.x, p.y, b.x, b.y) < TRAP_RADIUS) {
      if (speed > 620 && p !== b.passTarget) continue; // too hot to control
      giveBallTo(state, p);
      return p;
    }
  }
  return null;
}

/**
 * An opponent standing on the carrier for a beat steals the ball: it pops
 * loose in front of them. Returns the tackler or null.
 */
function tryTackle(state, dt) {
  const b = state.ball;
  if (!b.owner) return null;
  const carrier = b.owner;
  for (const p of state.players) {
    if (p.team === carrier.team) continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) < TACKLE_RADIUS) {
      p.tackleTime = (p.tackleTime || 0) + dt;
      if (p.tackleTime > 0.28) {
        p.tackleTime = 0;
        const angle = Math.atan2(carrier.y - p.y, carrier.x - p.x) + (state.rng() - 0.5) * 1.2;
        releaseBall(state, Math.cos(angle) * 260, Math.sin(angle) * 260, 0);
        state.ball.lastTouch = p;
        SoundBoard.playPass();
        return p;
      }
    } else {
      p.tackleTime = 0;
    }
  }
  return null;
}

/** The team's goalkeeper, for the AI and the kick-off reset. */
function goalkeeperOf(state, teamKey) {
  return state.players.find((p) => p.team === teamKey && p.role === 'GK');
}
