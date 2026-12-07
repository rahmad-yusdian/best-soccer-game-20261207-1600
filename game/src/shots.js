// shots.js — the ?shot= staging hook and the window.__game test handle.
// One clear job: put the game into a named, seeded scene for screenshots
// and scripted playthroughs, and expose the live state for testing.

'use strict';

/**
 * Read the staging parameters from the URL: ?shot=start|play|end&seed=7.
 * @returns {{ shot: string|null, seed: number }}
 */
function readShotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') || '7', 10);
  return { shot: shot === 'start' || shot === 'play' || shot === 'end' ? shot : null, seed: Number.isFinite(seed) ? seed : 7 };
}

/**
 * Stage a scene for a screenshot. Each scene is a fixed, seeded moment:
 * - start: the title screen over a fresh pitch at kick-off.
 * - play: mid-match, Foxes 1–0 up, 1:36 left, Rex on the ball near the box.
 * - end: the full-time screen, Foxes 2–1, with the scorers listed.
 * Sets window.__shotReady once the scene is painted.
 */
function stageShotScene(state, shot, seed) {
  state.rng = makeSeededRandom(seed);
  state.staged = true; // hold the pose so the render is the same every run
  Crowd.build(state.rng);
  resetMatch(state);
  if (shot === 'start') {
    state.screen = 'title';
  } else if (shot === 'play') {
    state.screen = 'play';
    state.score.home = 1;
    state.score.away = 0;
    state.clock = 96;
    state.scorers = [{ name: 'Rex', teamName: 'Ember Foxes', minute: 1 }];
    // Rex receives the ball just outside the Sharks' box, Kit in support.
    const rex = state.players.find((p) => p.name === 'Rex');
    const kit = state.players.find((p) => p.name === 'Kit');
    const marlin = state.players.find((p) => p.name === 'Marlin');
    rex.x = PITCH.x + PITCH.w * 0.78;
    rex.y = PITCH_CY - 40;
    rex.facing = 0;
    giveBallTo(state, rex);
    state.controlled = rex;
    kit.x = PITCH.x + PITCH.w * 0.66;
    kit.y = PITCH_CY + 90;
    marlin.x = PITCH.x + PITCH.w * 0.72;
    marlin.y = PITCH_CY + 30;
    state.crowdExcitement = 0.35;
  } else if (shot === 'end') {
    state.screen = 'fulltime';
    state.score.home = 2;
    state.score.away = 1;
    state.clock = 0;
    state.scorers = [
      { name: 'Rex', teamName: 'Ember Foxes', minute: 1 },
      { name: 'Marlin', teamName: 'Tide Sharks', minute: 2 },
      { name: 'Kit', teamName: 'Ember Foxes', minute: 3 },
    ];
    const rex = state.players.find((p) => p.name === 'Rex');
    rex.x = PITCH_CX - 60;
    rex.y = PITCH_CY;
    state.ball.x = PITCH_CX;
    state.ball.y = PITCH_CY;
    state.ball.owner = null;
    state.crowdExcitement = 0.8;
    spawnGoalConfetti(state);
  }
  window.__shotReady = true;
}

/** A burst of confetti over the pitch, for goals and the final whistle. */
function spawnGoalConfetti(state) {
  const colors = ['#ffd23f', '#ff7a1a', '#1596c9', '#ffffff', '#7CFC00'];
  for (let i = 0; i < 90; i++) {
    state.particles.push({
      kind: 'confetti',
      x: PITCH.x + state.rng() * PITCH.w,
      y: PITCH.y + state.rng() * PITCH.h * 0.5,
      vx: (state.rng() - 0.5) * 60,
      vy: 40 + state.rng() * 90,
      life: 1.6 + state.rng(),
      maxLife: 2.6,
      color: colors[Math.floor(state.rng() * colors.length)],
    });
  }
}
