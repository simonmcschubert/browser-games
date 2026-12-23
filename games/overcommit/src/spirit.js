import { Vector2 } from './engine.js';

export class Spirit {
  team = 0;
  pos = Vector2.ZERO;
  previous = Vector2.ZERO;
  hp = 0;
  destination = Vector2.ZERO;
  // Shared order target, before each spirit gets its formation offset.
  flag = Vector2.INF;
  attackingHome = false;
  waypoints = [];
  rejoin = false;
  pursuitOrigin = Vector2.ZERO;
  retreating = false;
  chaseDelay = 0;
  cooldown = 0;
  face = 1;
  serial = 0;
  // Animation follows simulation time, including pause and missed frames.
  travel = 0;
  struckAt = -1;
  // Area Control orders belong to the spirits that received them.
  area = -1;
  goal = -1;
  route = [];

  constructor(id, faction, at, health) {
    this.serial = id;
    this.team = faction;
    this.pos = at;
    this.previous = at;
    this.hp = health;
    this.destination = at;
  }
}
