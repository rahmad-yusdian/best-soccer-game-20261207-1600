// config.js — every fixed number of Ember Cup: pitch, teams, match, physics.
// One clear job: constants only. Nothing here runs; the other modules read it.

'use strict';

// Canvas size (the game is drawn at exactly this size and scaled by CSS).
const VIEW_W = 1280;
const VIEW_H = 720;

// The pitch: a rectangle inside the stands, with a goal mouth on each short side.
const PITCH = { x: 90, y: 110, w: 1100, h: 550 };
const PITCH_CX = PITCH.x + PITCH.w / 2;
const PITCH_CY = PITCH.y + PITCH.h / 2;
const GOAL_HALF = 70; // half the height of a goal mouth
const GOAL_DEPTH = 26; // how far the net sticks out past the goal line
const CROSSBAR_Z = 46; // a shot must be under this height to count

// Match rules.
const MATCH_SECONDS = 180; // a 3-minute match
const GOAL_BANNER_SECONDS = 2.4; // how long the GOAL! banner stays up
const SWITCH_COOLDOWN = 0.6; // seconds before control may jump to another player
const STAMINA_MAX = 100;
const SPRINT_DRAIN = 22; // stamina per second while sprinting
const STAMINA_REGEN = 11; // stamina per second while not sprinting
const SHOOT_RANGE = 300; // inside this distance to the goal, Space shoots

// Movement and ball physics (pixels, seconds).
const PLAYER_RADIUS = 13;
const BALL_RADIUS = 7;
const WALK_SPEED = 168;
const SPRINT_SPEED = 232;
const GK_SPEED = 185;
const BALL_FRICTION = 1.55; // rolling drag per second
const BALL_SHOT_FRICTION = 0.55;
const BALL_GRAVITY = 520; // pulls a lifted ball back to the ground
const DRIBBLE_OFFSET = 17; // ball sits this far ahead of its carrier
const TRAP_RADIUS = 19; // a player this close to a slow ball traps it
const TACKLE_RADIUS = 15; // an opponent this close to the carrier steals
const PASS_SPEED = 540;
const SHOT_SPEED_MIN = 640;
const SHOT_SPEED_MAX = 920;

// The two teams. Original names, kits and numbers — no real club is copied.
const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#ff7a1a',
    trim: '#ffffff',
    gkShirt: '#ffd23f',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Tide Sharks',
    short: 'SHK',
    shirt: '#1596c9',
    trim: '#ffffff',
    gkShirt: '#9b59b6',
    attacksRight: false,
  },
};

// The five players of a team: number, name, role, and where they stand at kick-off
// (fractions of the pitch, measured from their own goal line towards the other end).
const SQUAD = [
  { num: 1, name: 'Bram', role: 'GK', fx: 0.045, fy: 0.5 },
  { num: 4, name: 'Ash', role: 'DF', fx: 0.26, fy: 0.26 },
  { num: 5, name: 'Rowan', role: 'DF', fx: 0.26, fy: 0.74 },
  { num: 9, name: 'Rex', role: 'FW', fx: 0.58, fy: 0.38 },
  { num: 10, name: 'Kit', role: 'FW', fx: 0.62, fy: 0.62 },
];
const AWAY_SQUAD = [
  { num: 1, name: 'Finn', role: 'GK', fx: 0.045, fy: 0.5 },
  { num: 3, name: 'Reef', role: 'DF', fx: 0.26, fy: 0.26 },
  { num: 4, name: 'Coral', role: 'DF', fx: 0.26, fy: 0.74 },
  { num: 7, name: 'Marlin', role: 'FW', fx: 0.58, fy: 0.38 },
  { num: 11, name: 'Tide', role: 'FW', fx: 0.62, fy: 0.62 },
];

// Keyboard layout.
const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  shoot: ['Space'],
  pass: ['KeyX'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Enter', 'Space'],
};
