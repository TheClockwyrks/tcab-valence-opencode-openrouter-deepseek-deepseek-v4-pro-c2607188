// VALENCE - simulation state and game logic

import {
  TOWER_STATS, TOWER_ORDER, TOWER_COLORS, MATTER_TYPES,
  TICK_RATE, MAX_ROUNDS, BUILD_PHASE_SECS, START_ENERGY, START_INTEGRITY,
  INTEREST_RATE, INTEREST_CAP, ROUND_CLEAR_BASE, SELL_REFUND,
  BOARD_X, BOARD_Y, BOARD_W, BOARD_H, TOWER_RADIUS,
  PALETTE, getMatterDef, BRANCH_NAMES,
  type DamageType, type TargetingPriority, type TowerType, type MatterTrait,
  type MatterTypeName, type GameState, type Branch,
} from './config';
import { type MapDef, type MapPath, type Vec2, pointOnPath, positionOnPath, getPathLength } from './maps';

// ============================================================
// UNIT (MATTER)
// ============================================================
export interface Unit {
  id: number;
  typeName: MatterTypeName;
  traits: MatterTrait[];
  shells: number; // current hit points
  maxShells: number;
  bondPool: number; // for bonded: current bond integrity
  maxBondPool: number;
  atomsRemaining: number; // for bonded clusters
  speed: number;
  energyBounty: number;
  leakCost: number;
  pathIndex: number;
  pathProgress: number; // 0 (inlet) -> 1 (collector)
  revealed: boolean;
  revealedUntil: number; // game time when reveal expires
  alphaRemaining: number; // decay chain alphas left
  betaRemaining: number; // decay chain betas left
  isBoss: boolean;
  alive: boolean;
  markedUntil: number; // Beam Disruptor mark
  slowed: boolean;
  slowFactor: number;
}

let nextUnitId = 1;

export function createUnit(round: number, typeName: MatterTypeName, pathIndex: number, isBoss = false): Unit {
  const def = getMatterDef(typeName);
  const atomElectronBase = Math.min(6, 1 + Math.floor((round - 1) / 4));
  const atomElectrons = Math.min(6, atomElectronBase + Math.floor(Math.random() * 3));
  
  let shells: number, bondPool: number, atoms: number, alpha: number, beta: number;
  
  if (typeName === 'atom') {
    shells = atomElectrons;
    bondPool = 0;
    atoms = 1;
    alpha = 0;
    beta = 0;
  } else if (typeName === 'dimer') {
    const extraAtoms = Math.floor((round - 1) / 7);
    atoms = 2 + extraAtoms;
    bondPool = def.structure + Math.floor((round - 1) / 3) + extraAtoms;
    shells = 0;
    alpha = 0;
    beta = 0;
  } else if (typeName === 'polymer') {
    const extraAtoms = Math.floor((round - 1) / 7);
    atoms = 4 + extraAtoms;
    bondPool = def.structure + Math.floor((round - 1) / 3) + extraAtoms;
    shells = 0;
    alpha = 0;
    beta = 0;
  } else if (typeName === 'noble') {
    shells = 3;
    bondPool = 0;
    atoms = 1;
    alpha = 0;
    beta = 0;
  } else if (typeName === 'isotope') {
    shells = def.structure + Math.floor((round - 1) / 3);
    bondPool = 0;
    atoms = 1;
    alpha = def.alphaChain;
    beta = def.betaChain;
  } else if (typeName === 'chelate') {
    const extraAtoms = Math.floor((round - 1) / 7);
    atoms = 3 + extraAtoms;
    bondPool = def.structure + Math.floor((round - 1) / 3) + extraAtoms;
    shells = 0;
    alpha = 0;
    beta = 0;
  } else if (typeName === 'shroud') {
    shells = def.structure + Math.floor((round - 1) / 3);
    bondPool = 0;
    atoms = 1;
    alpha = def.alphaChain;
    beta = def.betaChain;
  } else if (typeName === 'macromass') {
    shells = isBoss ? 30 + (round >= 20 ? 3 : 0) : def.structure;
    bondPool = 0;
    atoms = 1;
    alpha = isBoss ? (round >= 20 ? 4 : 3) : def.alphaChain;
    beta = isBoss ? (round >= 20 ? 4 : 3) : def.betaChain;
  } else {
    shells = 3; bondPool = 0; atoms = 1; alpha = 0; beta = 0;
  }
  
  const u: Unit = {
    id: nextUnitId++,
    typeName,
    traits: [...def.traits],
    shells,
    maxShells: shells,
    bondPool,
    maxBondPool: bondPool,
    atomsRemaining: atoms,
    speed: def.speed,
    energyBounty: typeName === 'atom' ? atomElectrons * 2 : def.energy,
    leakCost: typeName === 'atom' ? atomElectrons : def.leak,
    pathIndex,
    pathProgress: 0,
    revealed: !def.traits.includes('inert'),
    revealedUntil: 0,
    alphaRemaining: alpha,
    betaRemaining: beta,
    isBoss,
    alive: true,
    markedUntil: 0,
    slowed: false,
    slowFactor: 1,
  };
  return u;
}

// ============================================================
// TOWER
// ============================================================
export interface Tower {
  id: number;
  type: TowerType;
  x: number;
  y: number;
  tier: number; // 1, 2, or 3
  branch: Branch | null;
  range: number;
  fireRate: number;
  damage: number;
  cost: number;
  totalSpent: number;
  cooldown: number; // seconds until next shot
  targeting: TargetingPriority;
  inertPriority: boolean;
  angle: number; // current aim angle (radians)
  placedInOpeningPhase: boolean;
}

let nextTowerId = 1;

export function getTowerRange(type: TowerType, tier: number): number {
  const base = TOWER_STATS[type].range;
  if (tier >= 2) return base + 12 + (type === 'catalyst' || type === 'moderator' ? 2 : 0);
  return base;
}

export function getTowerFireRate(type: TowerType, tier: number): number {
  if (tier >= 2) return TOWER_STATS[type].fireRate * 1.15;
  return TOWER_STATS[type].fireRate;
}

export function getTowerDamage(type: TowerType, tier: number): number {
  if (tier >= 2) return TOWER_STATS[type].damage + 1;
  return TOWER_STATS[type].damage;
}

export function createTower(type: TowerType, x: number, y: number, openingPhase: boolean): Tower {
  const stats = TOWER_STATS[type];
  const cost = stats.cost;
  const t: Tower = {
    id: nextTowerId++,
    type,
    x, y,
    tier: 1,
    branch: null,
    range: stats.range,
    fireRate: stats.fireRate,
    damage: stats.damage,
    cost,
    totalSpent: cost,
    cooldown: 0,
    targeting: 'first',
    inertPriority: false,
    angle: -Math.PI / 2,
    placedInOpeningPhase: openingPhase,
  };
  return t;
}

export function getUpgradeCost(tower: Tower): number {
  if (tower.tier === 1) return Math.floor(tower.cost * 1.0);
  return Math.floor(tower.cost * 1.7);
}

export function applyUpgrade(tower: Tower, branch?: Branch): void {
  const cost = getUpgradeCost(tower);
  tower.totalSpent += cost;
  
  if (tower.tier === 1) {
    tower.tier = 2;
    tower.range = getTowerRange(tower.type, 2);
    tower.fireRate = getTowerFireRate(tower.type, 2);
    tower.damage = getTowerDamage(tower.type, 2);
  } else if (tower.tier === 2 && branch) {
    tower.tier = 3;
    tower.branch = branch;
    tower.range = getTowerRange(tower.type, 2);
    tower.fireRate = getTowerFireRate(tower.type, 2);
    tower.damage = getTowerDamage(tower.type, 2);
  }
}

export function getSellRefund(tower: Tower, openingPhase: boolean): number {
  if (openingPhase && tower.placedInOpeningPhase) return tower.totalSpent;
  return Math.floor(tower.totalSpent * SELL_REFUND);
}

// ============================================================
// PROJECTILE
// ============================================================
export interface Projectile {
  id: number;
  type: DamageType;
  x: number;
  y: number;
  targetId: number;
  damage: number;
  speed: number;
  alive: boolean;
  towerType: TowerType;
  tower: Tower; // reference for special effects
}

let nextProjId = 1;

export function createProjectile(dmgType: DamageType, x: number, y: number, targetId: number, damage: number, tower: Tower): Projectile {
  return {
    id: nextProjId++,
    type: dmgType,
    x, y,
    targetId,
    damage,
    speed: 350,
    alive: true,
    towerType: tower.type,
    tower,
  };
}

// ============================================================
// GAME STATE
// ============================================================
export interface GameStateData {
  state: GameState;
  map: MapDef | null;
  energy: number;
  integrity: number;
  round: number;
  score: number;
  gameTime: number;
  tickAccum: number;
  speed: number;
  paused: boolean;
  muted: boolean;
  buildPhase: boolean;
  buildPhaseTimer: number;
  roundTimer: number;
  units: Unit[];
  towers: Tower[];
  projectiles: Projectile[];
  selectedTowerId: number | null;
  buildMode: TowerType | null;
  mouseX: number;
  mouseY: number;
  mouseOnBoard: boolean;
  menuSelection: number;
  menuSelection2: number; // for map select sub-menu
  roundUnitsSpawned: number;
  roundUnitsTotal: number;
  roundCleared: boolean;
  totalUnitsSpawned: number;
  pathAssignIndex: number;
}

export function createGameState(map: MapDef | null): GameStateData {
  return {
    state: map ? 'playing' : 'title',
    map,
    energy: START_ENERGY,
    integrity: START_INTEGRITY,
    round: 0,
    score: 0,
    gameTime: 0,
    tickAccum: 0,
    speed: 1,
    paused: false,
    muted: false,
    buildPhase: true,
    buildPhaseTimer: 0, // untimed for opening
    roundTimer: 0,
    units: [],
    towers: [],
    projectiles: [],
    selectedTowerId: null,
    buildMode: null,
    mouseX: 0,
    mouseY: 0,
    mouseOnBoard: false,
    menuSelection: 0,
    menuSelection2: 0,
    roundUnitsSpawned: 0,
    roundUnitsTotal: 0,
    roundCleared: true,
    totalUnitsSpawned: 0,
    pathAssignIndex: 0,
  };
}
