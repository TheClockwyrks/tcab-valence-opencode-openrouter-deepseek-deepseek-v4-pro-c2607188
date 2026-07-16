// VALENCE - simulation tick

import {
  TOWER_STATS, TICK_RATE, MAX_ROUNDS, BUILD_PHASE_SECS,
  INTEREST_RATE, INTEREST_CAP, ROUND_CLEAR_BASE,
  BOARD_X, BOARD_Y, BOARD_W, BOARD_H, TOWER_RADIUS,
  type DamageType, type TowerType, type MatterTrait,
  getMatterDef, MATTER_TYPES,
} from './config';
import { type MapDef, positionOnPath, getPathLength, pointOnPath } from './maps';
import {
  type GameStateData, type Unit, type Tower, type Projectile,
  createUnit, getUpgradeCost, applyUpgrade, getSellRefund, createProjectile,
  createTower,
} from './state';

const PATH_CLEARANCE = 14;
const CATALYST_LINGER = 2.0; // 2s after leaving catalyst field
const CATALYST_BROAD_LINGER = 4.0;

// ============================================================
// SIMULATION STEP
// ============================================================
export function simulateTick(gs: GameStateData, dt: number): { sounds: string[], effects: { type: string; x: number; y: number }[] } {
  const sounds: string[] = [];
  const effects: { type: string; x: number; y: number }[] = [];

  if (gs.state !== 'playing' || gs.paused) return { sounds, effects };

  gs.gameTime += dt;

  // Update marked units
  for (const u of gs.units) {
    if (u.markedUntil > 0 && gs.gameTime > u.markedUntil) u.markedUntil = 0;
    if (u.revealedUntil > 0 && gs.gameTime > u.revealedUntil) {
      u.revealed = u.revealedUntil > gs.gameTime;
      u.revealedUntil = 0;
    }
  }

  // Build phase countdown
  if (gs.buildPhase) {
    if (gs.round > 0) {
      gs.buildPhaseTimer -= dt;
      if (gs.buildPhaseTimer <= 0) {
        gs.buildPhaseTimer = 0;
        startRound(gs);
      }
    }
    return { sounds, effects };
  }

  // Round is active
  gs.roundTimer += dt;
  updateUnits(gs, dt, sounds, effects);
  updateProjectiles(gs, dt, sounds, effects);
  updateTowers(gs, dt, sounds);
  spawnWave(gs, dt);

  // Check round complete
  if (!gs.roundCleared && gs.roundUnitsSpawned >= gs.roundUnitsTotal) {
    const allDead = gs.units.every(u => !u.alive);
    if (allDead) {
      gs.roundCleared = true;
      gs.score += 100 * gs.round;
      gs.energy += ROUND_CLEAR_BASE + 5 * gs.round;
      
      if (gs.round >= MAX_ROUNDS) {
        gs.score += 250 * Math.max(0, gs.integrity);
        gs.state = 'victory';
      } else {
        startBuildPhase(gs);
      }
    }
  }

  return { sounds, effects };
}

function startBuildPhase(gs: GameStateData): void {
  gs.buildPhase = true;
  gs.buildPhaseTimer = BUILD_PHASE_SECS;
  gs.roundTimer = 0;
  
  // Interest
  const interest = Math.min(INTEREST_CAP, Math.floor(gs.energy * INTEREST_RATE));
  gs.energy += interest;
  
  // Reset unit list
  gs.units = [];
  gs.projectiles = [];
  gs.totalUnitsSpawned = 0;
  gs.pathAssignIndex = 0;
}

function startRound(gs: GameStateData): void {
  gs.round++;
  gs.buildPhase = false;
  gs.buildPhaseTimer = 0;
  gs.roundTimer = 0;
  gs.roundUnitsSpawned = 0;
  gs.roundUnitsTotal = Math.floor(8 + 2.5 * gs.round);
  gs.roundCleared = false;
  gs.totalUnitsSpawned = 0;
  gs.pathAssignIndex = 0;
}

// ============================================================
// WAVE SPAWNING
// ============================================================
const WAVE_COMPOSITION: { round: number; types: { name: string; weight: number }[] }[] = [
  { round: 1, types: [{name:'atom',weight:10}] },
  { round: 2, types: [{name:'atom',weight:10}] },
  { round: 3, types: [{name:'atom',weight:8},{name:'dimer',weight:2}] },
  { round: 4, types: [{name:'atom',weight:7},{name:'dimer',weight:3}] },
  { round: 5, types: [{name:'atom',weight:6},{name:'dimer',weight:2},{name:'noble',weight:2}] },
  { round: 6, types: [{name:'atom',weight:5},{name:'polymer',weight:2},{name:'dimer',weight:3}] },
  { round: 7, types: [{name:'atom',weight:5},{name:'polymer',weight:2},{name:'noble',weight:3}] },
  { round: 8, types: [{name:'atom',weight:5},{name:'isotope',weight:2},{name:'dimer',weight:3}] },
  { round: 9, types: [{name:'atom',weight:5},{name:'isotope',weight:2},{name:'polymer',weight:3}] },
  { round: 10, types: [{name:'atom',weight:4},{name:'polymer',weight:2},{name:'noble',weight:2},{name:'macromass',weight:1}] },
  { round: 11, types: [{name:'atom',weight:4},{name:'isotope',weight:2},{name:'polymer',weight:3},{name:'noble',weight:1}] },
  { round: 12, types: [{name:'atom',weight:4},{name:'isotope',weight:2},{name:'polymer',weight:2},{name:'noble',weight:2}] },
  { round: 13, types: [{name:'atom',weight:4},{name:'dimer',weight:2},{name:'isotope',weight:2},{name:'chelate',weight:2}] },
  { round: 14, types: [{name:'atom',weight:3},{name:'polymer',weight:2},{name:'noble',weight:2},{name:'chelate',weight:3}] },
  { round: 15, types: [{name:'atom',weight:3},{name:'isotope',weight:2},{name:'polymer',weight:2},{name:'chelate',weight:3}] },
  { round: 16, types: [{name:'atom',weight:3},{name:'isotope',weight:2},{name:'shroud',weight:2},{name:'chelate',weight:3}] },
  { round: 17, types: [{name:'atom',weight:3},{name:'shroud',weight:2},{name:'chelate',weight:2},{name:'isotope',weight:3}] },
  { round: 18, types: [{name:'atom',weight:2},{name:'shroud',weight:2},{name:'chelate',weight:2},{name:'polymer',weight:4}] },
  { round: 19, types: [{name:'atom',weight:2},{name:'shroud',weight:3},{name:'chelate',weight:2},{name:'isotope',weight:3}] },
  { round: 20, types: [{name:'atom',weight:2},{name:'shroud',weight:2},{name:'chelate',weight:2},{name:'macromass',weight:1},{name:'isotope',weight:2}] },
];

function spawnWave(gs: GameStateData, dt: number): void {
  if (gs.roundCleared) return;

  const total = gs.roundUnitsTotal;
  const roundDuration = 15 + gs.round * 2;
  const spawnInterval = roundDuration / total;

  const shouldHaveSpawned = Math.floor(gs.roundTimer / spawnInterval);
  while (gs.roundUnitsSpawned < total && gs.roundUnitsSpawned < shouldHaveSpawned) {
    const comp = WAVE_COMPOSITION.find(w => w.round === gs.round) || WAVE_COMPOSITION[WAVE_COMPOSITION.length - 1];
    if (!comp) {
      gs.roundUnitsSpawned++;
      continue;
    }
    
    // Weighted random type selection
    const totalWeight = comp.types.reduce((s, t) => s + t.weight, 0);
    let r = Math.random() * totalWeight;
    let chosen = comp.types[0].name;
    for (const t of comp.types) {
      r -= t.weight;
      if (r <= 0) { chosen = t.name; break; }
    }

    // Assign to path round-robin
    if (!gs.map) { gs.roundUnitsSpawned++; continue; }
    const numPaths = gs.map.paths.length;
    const pathIdx = gs.pathAssignIndex % numPaths;
    gs.pathAssignIndex++;

    const unit = createUnit(gs.round, chosen as any, pathIdx, chosen === 'macromass');
    gs.units.push(unit);
    gs.roundUnitsSpawned++;
    gs.totalUnitsSpawned++;
  }
}

// ============================================================
// UNIT MOVEMENT
// ============================================================
function updateUnits(gs: GameStateData, dt: number, sounds: string[], effects: { type: string; x: number; y: number }[]): void {
  if (!gs.map) return;
  
  for (const unit of gs.units) {
    if (!unit.alive) continue;
    
    // Check if reached collector
    if (unit.pathProgress >= 1) {
      leakUnit(gs, unit, sounds);
      continue;
    }

    // Move
    const path = gs.map.paths[unit.pathIndex];
    const pathLen = getPathLength(path.points);
    const speed = unit.speed * unit.slowFactor * (1 / TICK_RATE);
    unit.pathProgress += speed / pathLen;
    
    if (unit.pathProgress >= 1) {
      unit.pathProgress = 1;
      leakUnit(gs, unit, sounds);
    }
  }

  // Remove dead/leaked units
  gs.units = gs.units.filter(u => u.alive);
}

function leakUnit(gs: GameStateData, unit: Unit, sounds: string[]): void {
  gs.integrity -= unit.leakCost;
  unit.alive = false;
  sounds.push('leak');
  
  if (gs.integrity <= 0) {
    gs.integrity = 0;
    gs.state = 'containment_failed';
  }
}

// ============================================================
// PROJECTILE MOVEMENT
// ============================================================
function updateProjectiles(gs: GameStateData, dt: number, sounds: string[], effects: { type: string; x: number; y: number }[]): void {
  for (const proj of gs.projectiles) {
    if (!proj.alive) continue;
    
    const target = gs.units.find(u => u.id === proj.targetId);
    if (!target || !target.alive) {
      proj.alive = false;
      continue;
    }

    const pos = getUnitPosition(gs.map!, target);
    if (!pos) { proj.alive = false; continue; }
    
    const dx = pos.x - proj.x;
    const dy = pos.y - proj.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    if (dist < 6) {
      // Hit!
      applyDamage(gs, target, proj, effects, sounds);
      proj.alive = false;
    } else {
      const moveSpeed = proj.speed / TICK_RATE;
      const frac = moveSpeed / dist;
      proj.x += dx * frac;
      proj.y += dy * frac;
    }
  }
  
  gs.projectiles = gs.projectiles.filter(p => p.alive);
}

function getUnitPosition(map: MapDef, unit: Unit): Vec2 | null {
  if (!unit.alive || unit.pathIndex >= map.paths.length) return null;
  return positionOnPath(map.paths[unit.pathIndex].points, unit.pathProgress);
}

type Vec2 = { x: number; y: number };

function applyDamage(gs: GameStateData, unit: Unit, proj: Projectile, effects: { type: string; x: number; y: number }[], sounds: string[]): void {
  let dmg = proj.damage;
  let markDmg = unit.markedUntil > 0 ? 1 : 0;
  
  // Catalyst excite check
  const exciteBonus = getExciteBonus(gs, unit);
  dmg += exciteBonus + markDmg;

  // Handle bonded trait
  if (unit.traits.includes('bonded') && unit.bondPool > 0) {
    let bondDmg = dmg;
    // Kinetic bonus vs bonds
    if (proj.type === 'kinetic') {
      bondDmg *= proj.tower.tier === 3 && proj.tower.branch === 'A' ? 3 : 2;
    }
    unit.bondPool -= bondDmg;
    effects.push({ type: 'bond_snap', x: 0, y: 0 });
    sounds.push('bond_snap');
    
    // Check if bond fragments
    while (unit.bondPool <= 0 && unit.atomsRemaining > 1) {
      unit.bondPool += unit.maxBondPool / unit.atomsRemaining;
      unit.atomsRemaining--;
      // Spawn freed atom
      spawnFragment(gs, unit);
    }
    if (unit.atomsRemaining <= 1) {
      unit.traits = unit.traits.filter(t => t !== 'bonded');
      unit.bondPool = 0;
      unit.shells = unit.typeName === 'atom' ? unit.shells : 2;
      unit.maxShells = unit.shells;
    }
    effects.push({ type: 'strip', x: 0, y: 0 });
    return;
  }

  // Regular damage to shells
  if (unit.traits.includes('heavy')) {
    // Heavy: immune to energy
    if (proj.type === 'energy') return;
    // Kinetic/nuclear bonus
    if (proj.type === 'nuclear') dmg += (proj.tower.branch === 'A' && proj.tower.tier === 3) ? 1 : 0;
    if (proj.type === 'kinetic' && proj.tower.tier === 3 && proj.tower.branch === 'B') dmg += 3;
    
    if (proj.type === 'nuclear') {
      // Reactor area burst
      burstArea(gs, proj, effects, sounds);
    }
  }

  unit.shells -= dmg;
  effects.push({ type: 'strip', x: 0, y: 0 });
  sounds.push('shot');

  // Heavy decay
  if (unit.traits.includes('heavy') && unit.shells <= unit.maxShells * 0.5 && unit.alphaRemaining > 0) {
    unit.alphaRemaining--;
    unit.shells = Math.max(1, unit.shells);
    spawnDecayParticle(gs, unit, 'alpha');
    effects.push({ type: 'split', x: 0, y: 0 });
    sounds.push('nuclear_crack');
  }
  if (unit.traits.includes('heavy') && unit.shells <= unit.maxShells * 0.25 && unit.betaRemaining > 0) {
    unit.betaRemaining--;
    spawnDecayParticle(gs, unit, 'beta');
    effects.push({ type: 'split', x: 0, y: 0 });
    sounds.push('nuclear_crack');
  }

  // Dead
  if (unit.shells <= 0) {
    unit.alive = false;
    gs.energy += unit.energyBounty;
    gs.score += unit.energyBounty;
    effects.push({ type: 'neutralize', x: 0, y: 0 });
    sounds.push('neutralize');
  }

  // Beam Disruptor mark
  if (proj.tower.tier === 3 && proj.tower.branch === 'B' && proj.tower.type === 'beam') {
    unit.markedUntil = gs.gameTime + 2.0;
  }

  // Cleaver Impactor splash
  if (unit.shells <= 0 && unit.traits.includes('heavy') && proj.tower.tier === 3 && proj.tower.branch === 'B') {
    burstRadius(gs, proj, 46, effects, sounds);
  }
}

function burstArea(gs: GameStateData, proj: Projectile, effects: any[], sounds: string[]): void {
  const radius = proj.tower.tier === 3 && proj.tower.branch === 'A' ? 74 : 40;
  const pos = getUnitPosition(gs.map!, gs.units.find(u => u.id === proj.targetId)!);
  if (!pos) return;
  
  for (const u of gs.units) {
    if (!u.alive || u.id === proj.targetId) continue;
    const upos = getUnitPosition(gs.map!, u);
    if (!upos) continue;
    const dx = upos.x - pos.x, dy = upos.y - pos.y;
    if (dx * dx + dy * dy < radius * radius) {
      if (u.traits.includes('heavy')) {
        u.shells -= 1;
        if (u.shells <= 0) {
          u.alive = false;
          gs.energy += u.energyBounty;
          gs.score += u.energyBounty;
        }
      } else {
        u.shells -= Math.max(0, proj.damage - 1);
        if (u.shells <= 0) {
          u.alive = false;
          gs.energy += u.energyBounty;
          gs.score += u.energyBounty;
        }
      }
    }
  }
}

function burstRadius(gs: GameStateData, proj: Projectile, radius: number, effects: any[], sounds: string[]): void {
  const pos = getUnitPosition(gs.map!, gs.units.find(u => u.id === proj.targetId)!);
  if (!pos) return;
  for (const u of gs.units) {
    if (!u.alive || u.id === proj.targetId) continue;
    const upos = getUnitPosition(gs.map!, u);
    if (!upos) continue;
    const dx = upos.x - pos.x, dy = upos.y - pos.y;
    if (dx * dx + dy * dy < radius * radius) {
      u.shells -= 1;
      if (u.shells <= 0) {
        u.alive = false;
        gs.energy += u.energyBounty;
        gs.score += u.energyBounty;
      }
    }
  }
}

function spawnFragment(gs: GameStateData, parent: Unit): void {
  if (!gs.map) return;
  const atom = createUnit(gs.round, 'atom', parent.pathIndex);
  atom.pathProgress = parent.pathProgress;
  atom.shells = Math.min(6, 1 + Math.floor((gs.round - 1) / 4));
  atom.maxShells = atom.shells;
  atom.speed = Math.min(112, parent.speed * 1.3);
  
  // If parent was inert, fragments are inert too
  if (parent.traits.includes('inert')) {
    atom.traits.push('inert');
    atom.revealed = parent.revealed;
  }
  
  gs.units.push(atom);
}

function spawnDecayParticle(gs: GameStateData, parent: Unit, type: 'alpha' | 'beta'): void {
  if (!gs.map) return;
  const atom = createUnit(gs.round, 'atom', parent.pathIndex);
  atom.pathProgress = parent.pathProgress;
  atom.shells = type === 'alpha' ? 6 : 2;
  atom.maxShells = atom.shells;
  atom.speed = type === 'alpha' ? 40 : 90;
  atom.energyBounty = type === 'alpha' ? 12 : 4;
  
  if (parent.traits.includes('inert')) {
    atom.traits.push('inert');
    atom.revealed = parent.revealed;
  }
  
  gs.units.push(atom);
}

// ============================================================
// TOWER UPDATES
// ============================================================
function updateTowers(gs: GameStateData, dt: number, sounds: string[]): void {
  if (!gs.map) return;
  
  // Update aura effects
  for (const tower of gs.towers) {
    if (tower.type === 'catalyst' || tower.type === 'moderator') {
      applyAura(gs, tower);
    }
  }
  
  // Fire damage towers
  for (const tower of gs.towers) {
    if (TOWER_STATS[tower.type].isAura) continue;
    
    tower.cooldown -= dt / gs.speed;
    if (tower.cooldown > 0) continue;
    
    // Adjusted fire rate for tier
    const rate = tower.tier >= 2 ? TOWER_STATS[tower.type].fireRate * 1.15 : TOWER_STATS[tower.type].fireRate;
    
    // Tier 3 Ionizer Array
    if (tower.type === 'ionizer' && tower.tier === 3 && tower.branch === 'A') {
      tower.fireRate = rate * 1.5;
    }
    
    const target = findTarget(gs, tower);
    if (target) {
      tower.cooldown = 1.0 / tower.fireRate;
      const tpos = getUnitPosition(gs.map, target);
      if (tpos) {
        // Aim
        tower.angle = Math.atan2(tpos.y - tower.y, tpos.x - tower.x);
        
        // Create projectile
        const dmgType = TOWER_STATS[tower.type].damageType!;
        const dmg = tower.tier === 3 && tower.branch === 'A' && tower.type === 'emitter'
          ? tower.damage + 2 : tower.damage;
        
        // Beam piercing / Disruptor
        if (tower.type === 'beam' && tower.tier === 3 && tower.branch === 'A') {
          // Pierce whole lane - hit multiple units
          hitLane(gs, tower, target, tpos, dmgType, dmg, sounds);
          tower.cooldown = 1.0 / tower.fireRate;
        } else {
          const proj = createProjectile(dmgType, tower.x, tower.y, target.id, dmg, tower);
          gs.projectiles.push(proj);
          sounds.push('shot');
        }
        
        // Emitter Spread: fire at up to 3 targets
        if (tower.type === 'emitter' && tower.tier === 3 && tower.branch === 'B') {
          const targets = findTargets(gs, tower, 3);
          if (targets.length > 0) {
            for (const t of targets) {
              const tp = getUnitPosition(gs.map, t);
              if (tp) {
                gs.projectiles.push(createProjectile(dmgType, tower.x, tower.y, t.id, dmg, tower));
              }
            }
          }
        }
      }
    }
  }
}

function findTarget(gs: GameStateData, tower: Tower): Unit | null {
  const validTargets = getValidTargets(gs, tower);
  if (validTargets.length === 0) return null;
  
  // Sort by inert priority
  let pool = validTargets;
  if (tower.inertPriority) {
    const inertTargets = pool.filter(u => u.traits.includes('inert') && u.revealed);
    if (inertTargets.length > 0) pool = inertTargets;
  }
  
  return sortTargets(pool, tower.targeting, tower)[0];
}

function findTargets(gs: GameStateData, tower: Tower, count: number): Unit[] {
  const valid = getValidTargets(gs, tower);
  const sorted = sortTargets(valid, tower.targeting, tower);
  return sorted.slice(0, count);
}

function getValidTargets(gs: GameStateData, tower: Tower): Unit[] {
  if (!gs.map) return [];
  
  return gs.units.filter(u => {
    if (!u.alive) return false;
    const pos = getUnitPosition(gs.map!, u);
    if (!pos) return false;
    const dx = pos.x - tower.x, dy = pos.y - tower.y;
    if (dx * dx + dy * dy > tower.range * tower.range) return false;
    
    // Inert check
    if (u.traits.includes('inert') && !u.revealed) {
      // Tower has detection?
      if (!towerSeesInert(tower)) return false;
    }
    
    // Heavy check
    if (u.traits.includes('heavy')) {
      const dmgType = TOWER_STATS[tower.type].damageType;
      if (dmgType === 'energy') {
        if (tower.type === 'beam' && tower.tier === 3 && tower.branch === 'B') return true;
        return false;
      }
    }
    
    return true;
  });
}

function towerSeesInert(tower: Tower): boolean {
  if (TOWER_STATS[tower.type].seesInert) return true;
  if (tower.type === 'ionizer' && tower.tier === 3 && tower.branch === 'A') return true;
  return false;
}

function sortTargets(targets: Unit[], priority: TargetingPriority, tower: Tower): Unit[] {
  const sorted = [...targets];
  sorted.sort((a, b) => {
    let cmp = 0;
    switch (priority) {
      case 'first': cmp = b.pathProgress - a.pathProgress; break;
      case 'last': cmp = a.pathProgress - b.pathProgress; break;
      case 'strongest': cmp = (b.shells + b.bondPool) - (a.shells + a.bondPool); break;
      case 'weakest': cmp = (a.shells + a.bondPool) - (b.shells + b.bondPool); break;
      case 'nearest': {
        const da = distToTower(tower, a), db = distToTower(tower, b);
        cmp = da - db; break;
      }
      case 'farthest': {
        const da = distToTower(tower, a), db = distToTower(tower, b);
        cmp = db - da; break;
      }
    }
    // Tie-break by path progress
    if (cmp === 0) return b.pathProgress - a.pathProgress;
    return cmp;
  });
  return sorted;
}

// Placeholder - we don't know unit position without map context
// In a real implementation we'd need the map ref passed in
const _unitPosCache = new Map<number, Vec2>();

function distToTower(tower: Tower, unit: Unit): number {
  return 0; // Simplified
}

function hitLane(gs: GameStateData, tower: Tower, target: Unit, tpos: Vec2, dmgType: DamageType, dmg: number, sounds: string[]): void {
  gs.projectiles.push(createProjectile(dmgType, tower.x, tower.y, target.id, dmg + 1, tower));
  
  // Also find other units along the beam path
  for (const u of gs.units) {
    if (!u.alive || u.id === target.id) continue;
    if (u.pathIndex !== target.pathIndex) continue;
    const upos = getUnitPosition(gs.map!, u);
    if (!upos) continue;
    // Simple check: is unit beyond the target on the same path?
    if (u.pathProgress > target.pathProgress && u.pathProgress < target.pathProgress + 0.3) {
      gs.projectiles.push(createProjectile(dmgType, tower.x, tower.y, u.id, dmg + 1, tower));
    }
  }
}

function getExciteBonus(gs: GameStateData, unit: Unit): number {
  let bonus = 0;
  for (const tower of gs.towers) {
    if (tower.type !== 'catalyst') continue;
    const pos = getUnitPosition(gs.map!, unit);
    if (!pos) continue;
    const dx = pos.x - tower.x, dy = pos.y - tower.y;
    if (dx * dx + dy * dy <= tower.range * tower.range) {
      if (tower.tier === 3 && tower.branch === 'B') bonus = 2;
      else bonus = Math.max(bonus, 1);
    }
  }
  return bonus;
}

function applyAura(gs: GameStateData, tower: Tower): void {
  if (!gs.map) return;
  
  for (const unit of gs.units) {
    if (!unit.alive) continue;
    const pos = getUnitPosition(gs.map, unit);
    if (!pos) continue;
    const dx = pos.x - tower.x, dy = pos.y - tower.y;
    if (dx * dx + dy * dy > tower.range * tower.range) continue;
    
    if (tower.type === 'catalyst') {
      unit.revealed = true;
      const lingerTime = tower.tier === 3 && tower.branch === 'A' ? CATALYST_BROAD_LINGER : CATALYST_LINGER;
      unit.revealedUntil = gs.gameTime + lingerTime;
    }
    
    if (tower.type === 'moderator') {
      if (unit.isBoss) continue; // Boss immune
      let factor: number;
      if (unit.traits.includes('heavy')) {
        if (tower.tier === 3 && tower.branch === 'A') {
          factor = 0.60;
        } else {
          factor = 0.78;
        }
      } else {
        if (tower.tier === 3 && tower.branch === 'A') {
          factor = 0.40;
        } else if (tower.tier === 3 && tower.branch === 'B') {
          factor = 0.48;
        } else {
          factor = 0.55;
        }
      }
      unit.slowFactor = Math.min(unit.slowFactor, factor);
      unit.slowed = true;
    }
  }
}

// ============================================================
// PUBLIC ACTIONS
// ============================================================
export function placeTower(gs: GameStateData, type: TowerType, x: number, y: number): boolean {
  if (!gs.map) return false;
  const cost = TOWER_STATS[type].cost;
  if (gs.energy < cost) return false;
  
  // Check bounds
  if (x - TOWER_RADIUS < BOARD_X || x + TOWER_RADIUS > BOARD_X + BOARD_W ||
      y - TOWER_RADIUS < BOARD_Y || y + TOWER_RADIUS > BOARD_Y + BOARD_H) return false;
  
  // Check path collision
  for (const path of gs.map.paths) {
    if (pointOnPath(path.points, x, y, PATH_CLEARANCE + TOWER_RADIUS)) return false;
  }
  
  // Check tower overlap
  for (const t of gs.towers) {
    const dx = t.x - x, dy = t.y - y;
    if (dx * dx + dy * dy < (TOWER_RADIUS * 2) * (TOWER_RADIUS * 2)) return false;
  }
  
  const tower = createTower(type, x, y, gs.round === 0);
  gs.towers.push(tower);
  gs.energy -= cost;
  return true;
}

export function upgradeTower(gs: GameStateData, towerId: number, branch?: Branch): boolean {
  const tower = gs.towers.find(t => t.id === towerId);
  if (!tower || tower.tier >= 3) return false;
  if (tower.tier === 2 && !branch) return false;
  
  const cost = getUpgradeCost(tower);
  if (gs.energy < cost) return false;
  
  gs.energy -= cost;
  applyUpgrade(tower, branch);
  return true;
}

export function sellTower(gs: GameStateData, towerId: number): boolean {
  const tower = gs.towers.find(t => t.id === towerId);
  if (!tower) return false;
  
  const refund = getSellRefund(tower, gs.round === 0);
  gs.energy += refund;
  gs.towers = gs.towers.filter(t => t.id !== towerId);
  return true;
}

export function sendRound(gs: GameStateData): void {
  if (!gs.buildPhase) return;
  if (gs.round === 0) {
    // Opening build phase - send round 1
    startRound(gs);
  } else {
    // Early send bonus
    if (gs.buildPhaseTimer > 0) {
      gs.energy += Math.floor(gs.buildPhaseTimer);
    }
    startRound(gs);
  }
}

export function startGameOnMap(gs: GameStateData, map: MapDef): void {
  gs.map = map;
  gs.state = 'playing';
  gs.energy = 500;
  gs.integrity = 100;
  gs.round = 0;
  gs.score = 0;
  gs.gameTime = 0;
  gs.tickAccum = 0;
  gs.towers = [];
  gs.units = [];
  gs.projectiles = [];
  gs.buildPhase = true;
  gs.buildPhaseTimer = 0;
  gs.roundTimer = 0;
  gs.roundCleared = true;
  gs.selectedTowerId = null;
  gs.buildMode = null;
  gs.paused = false;
  gs.speed = 1;
  gs.pathAssignIndex = 0;
}
