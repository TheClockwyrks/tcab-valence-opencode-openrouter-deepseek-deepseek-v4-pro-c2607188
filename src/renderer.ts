// VALENCE - canvas renderer

import {
  STAGE_W, STAGE_H, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, PANEL_X, PANEL_Y, PANEL_W, PANEL_H,
  TOPBAR_H, PALETTE, TOWER_ORDER, TOWER_COLORS, TOWER_STATS, TOWER_RADIUS,
  type TowerType, type GameState, type Branch, getMatterDef, BRANCH_NAMES,
} from './config';
import { type MapDef, positionOnPath, getPathLength, type Vec2 } from './maps';
import { type GameStateData, type Unit, type Tower, type Projectile } from './state';

// Image cache
const imgCache: Map<string, HTMLImageElement> = new Map();

function loadImage(path: string): HTMLImageElement {
  if (imgCache.has(path)) return imgCache.get(path)!;
  const img = new Image();
  img.src = path;
  imgCache.set(path, img);
  return img;
}

// Preloaded assets
const ASSETS = {
  track: loadImage(new URL('../assets/board/track.png', import.meta.url).href),
  corner: loadImage(new URL('../assets/board/corner.png', import.meta.url).href),
  inlet: loadImage(new URL('../assets/board/inlet.png', import.meta.url).href),
  collector: loadImage(new URL('../assets/board/collector.png', import.meta.url).href),
  ebolt: loadImage(new URL('../assets/icons/ebolt.png', import.meta.url).href),
  kshard: loadImage(new URL('../assets/icons/kshard.png', import.meta.url).href),
  nslug: loadImage(new URL('../assets/icons/nslug.png', import.meta.url).href),
  energyIcn: loadImage(new URL('../assets/icons/energy_icon.png', import.meta.url).href),
  integrityIcn: loadImage(new URL('../assets/icons/integrity_icon.png', import.meta.url).href),
  atomGreen: loadImage(new URL('../assets/matter/atom_green.png', import.meta.url).href),
  atomBlue: loadImage(new URL('../assets/matter/atom_blue.png', import.meta.url).href),
  heavy: loadImage(new URL('../assets/matter/heavy.png', import.meta.url).href),
  inert: loadImage(new URL('../assets/matter/inert.png', import.meta.url).href),
  bond: loadImage(new URL('../assets/matter/bond.png', import.meta.url).href),
  boss: [0,1,2,3].map(f => loadImage(new URL(`../assets/matter/boss_f${f}.png`, import.meta.url).href)),
  electrons: [0,1,2,3].map(f => loadImage(new URL(`../assets/matter/electron_f${f}.png`, import.meta.url).href)),
};

function towerAsset(type: TowerType, part: string): HTMLImageElement {
  return loadImage(new URL(`../assets/towers/${type}_${part}.png`, import.meta.url).href);
}

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let scale = 1;
let offsetX = 0;
let offsetY = 0;

export function initRenderer(c: HTMLCanvasElement): void {
  canvas = c;
  ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
}

function resizeCanvas(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = STAGE_W / STAGE_H;
  let cw: number, ch: number;
  
  if (w / h > aspect) {
    ch = h;
    cw = h * aspect;
  } else {
    cw = w;
    ch = w / aspect;
  }
  
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  canvas.style.position = 'absolute';
  canvas.style.left = `${(w - cw) / 2}px`;
  canvas.style.top = `${(h - ch) / 2}px`;
  
  scale = cw / STAGE_W;
}

export function handleResize(): void {
  resizeCanvas();
}

export function renderFrame(gs: GameStateData, frameTime: number): void {
  resizeCanvas();
  
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  // Substrate
  ctx.fillStyle = PALETTE.substrate;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  
  if (gs.state === 'playing' || gs.state === 'paused' || gs.state === 'victory' || gs.state === 'containment_failed') {
    if (gs.map) {
      drawMap(gs.map);
      drawMatter(gs, frameTime);
      drawTowers(gs, frameTime);
      drawProjectiles(gs);
      drawRangeRings(gs);
    }
    drawStatusBar(gs);
    drawBuildPanel(gs);
  } else if (gs.state === 'title') {
    drawTitleScreen(gs);
  } else if (gs.state === 'map_select') {
    drawMapSelect(gs);
  } else if (gs.state === 'how_to_play') {
    drawHowToPlay(gs);
  }

  // Pause overlay
  if (gs.state === 'paused') {
    drawPauseMenu(gs);
  }
  
  // End screens
  if (gs.state === 'victory') {
    drawVictoryScreen(gs);
  }
  if (gs.state === 'containment_failed') {
    drawContainmentFailedScreen(gs);
  }
}

// ============================================================
// MAP RENDERING
// ============================================================
function drawMap(map: MapDef): void {
  for (const path of map.paths) {
    drawPath(path.points);
  }
  
  // Inlets
  for (const inlet of map.inlets) {
    ctx.drawImage(ASSETS.inlet, inlet.x + BOARD_X - 17, inlet.y + BOARD_Y - 17);
  }
  
  // Collectors
  for (const collector of map.collectors) {
    ctx.drawImage(ASSETS.collector, collector.x + BOARD_X - 17, collector.y + BOARD_Y - 17);
  }
}

function drawPath(points: Vec2[]): void {
  if (points.length < 2) return;
  
  // Glow under-path
  ctx.strokeStyle = PALETTE.pathGlow;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  
  // Main path
  ctx.strokeStyle = PALETTE.path;
  ctx.lineWidth = 14;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  
  // Inner flow glow
  ctx.strokeStyle = PALETTE.pathGlow;
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  
  // Direction chevrons
  ctx.globalAlpha = 0.4;
  const totalLen = getPathLength(points);
  const step = 60;
  let acc = 15;
  while (acc < totalLen - 10) {
    drawChevron(points, acc);
    acc += step;
  }
  ctx.globalAlpha = 1;
  
  // Draw track tiles along path
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const segLen = Math.sqrt(dx * dx + dy * dy);
    const step = 32;
    for (let t = 0; t < segLen; t += step) {
      const frac = t / segLen;
      const x = a.x + dx * frac, y = a.y + dy * frac;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.drawImage(ASSETS.track, -16, -16);
      ctx.restore();
    }
  }
}

function drawChevron(points: Vec2[], distance: number): void {
  const pos = pointOnPathAtDist(points, distance);
  if (!pos) return;
  
  // Find direction at this point
  const pos2 = pointOnPathAtDist(points, Math.min(distance + 5, getPathLength(points)));
  if (!pos2) return;
  const dir = Math.atan2(pos2.y - pos.y, pos2.x - pos.x) + Math.PI / 2;
  
  ctx.fillStyle = PALETTE.pathGlow;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(dir);
  ctx.beginPath();
  ctx.moveTo(-5, -3);
  ctx.lineTo(5, 0);
  ctx.lineTo(-5, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function pointOnPathAtDist(points: Vec2[], dist: number): Vec2 | null {
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const seg = Math.sqrt(dx * dx + dy * dy);
    if (acc + seg >= dist) {
      const frac = (dist - acc) / seg;
      return { x: a.x + dx * frac, y: a.y + dy * frac };
    }
    acc += seg;
  }
  return null;
}

// ============================================================
// MATTER RENDERING
// ============================================================
function drawMatter(gs: GameStateData, frameTime: number): void {
  if (!gs.map) return;
  const electronFrame = Math.floor(frameTime * 4) % 4;
  const bossFrame = Math.floor(frameTime * 3) % 4;
  
  for (const unit of gs.units) {
    if (!unit.alive) continue;
    const pos = positionOnPath(gs.map.paths[unit.pathIndex].points, unit.pathProgress);
    if (!pos) continue;
    
    drawUnit(gs, unit, pos, electronFrame, bossFrame);
  }
}

function drawUnit(gs: GameStateData, unit: Unit, pos: Vec2, eFrame: number, bFrame: number): void {
  // Inert cloak
  if (unit.traits.includes('inert') && !unit.revealed) {
    ctx.globalAlpha = 0.4;
    ctx.drawImage(ASSETS.inert, pos.x - 9, pos.y - 9);
    ctx.globalAlpha = 1;
    
    // Cloak shimmer
    ctx.strokeStyle = '#c4cbd644';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 10, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  
  // Revealed inert
  if (unit.traits.includes('inert') && unit.revealed) {
    ctx.strokeStyle = PALETTE.catalyst;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  
  // Boss
  if (unit.isBoss) {
    ctx.drawImage(ASSETS.boss[bFrame], pos.x - 14, pos.y - 14);
    
    // Boss HP arc
    drawHpArc(pos, 16, unit.shells / unit.maxShells, PALETTE.boss);
  } else if (unit.traits.includes('bonded')) {
    // Bonded cluster
    drawBondedCluster(unit, pos, eFrame);
  } else if (unit.traits.includes('heavy')) {
    // Heavy isotope
    ctx.drawImage(ASSETS.heavy, pos.x - 9, pos.y - 9);
    drawHpArc(pos, 12, unit.shells / unit.maxShells, PALETTE.heavy);
  } else {
    // Regular atom
    const color = Math.random() > 0.5 ? ASSETS.atomGreen : ASSETS.atomBlue;
    ctx.drawImage(color, pos.x - 8, pos.y - 8);
    
    // Electron shells
    drawElectronShells(pos, unit, eFrame);
  }
  
  // Marked indicator (Beam Disruptor)
  if (unit.markedUntil > 0) {
    ctx.strokeStyle = PALETTE.beam;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  
  // Slowed indicator
  if (unit.slowed) {
    ctx.strokeStyle = PALETTE.moderator;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(pos.x - 2, pos.y - 2, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawBondedCluster(unit: Unit, pos: Vec2, eFrame: number): void {
  const atomCount = unit.atomsRemaining;
  const spacing = 14;
  
  for (let i = 0; i < atomCount; i++) {
    const ax = pos.x + (i - (atomCount - 1) / 2) * spacing;
    const ay = pos.y;
    
    const color = i % 2 === 0 ? ASSETS.atomGreen : ASSETS.atomBlue;
    ctx.drawImage(color, ax - 8, ay - 8);
    
    // Bond sticks between atoms
    if (i < atomCount - 1) {
      ctx.save();
      ctx.translate(ax + 8, ay);
      ctx.drawImage(ASSETS.bond, 0, -2, spacing - 16, 4);
      ctx.restore();
    }
  }
  
  // Bond pool arc
  if (unit.maxBondPool > 0) {
    drawHpArc(pos, 18 + atomCount * 5, unit.bondPool / unit.maxBondPool, PALETTE.bond);
  }
}

function drawElectronShells(pos: Vec2, unit: Unit, frame: number): void {
  const shells = unit.shells;
  if (shells <= 0) return;
  
  // Inner shell (up to 2)
  const inner = Math.min(2, shells);
  // Outer shell (up to 4)
  const outer = Math.max(0, shells - 2);
  
  const innerR = 10;
  const outerR = 14;
  
  // Draw shell rings
  if (inner > 0) {
    ctx.strokeStyle = PALETTE.electron;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    
    // Inner electrons
    for (let i = 0; i < inner; i++) {
      const angle = (frame * Math.PI * 0.5 + i * Math.PI) % (Math.PI * 2);
      const ex = pos.x + Math.cos(angle) * innerR;
      const ey = pos.y + Math.sin(angle) * innerR;
      ctx.drawImage(ASSETS.electrons[frame], ex - 4, ey - 4);
    }
  }
  
  if (outer > 0) {
    ctx.strokeStyle = PALETTE.electron;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    
    // Outer electrons
    for (let i = 0; i < outer; i++) {
      const angle = (-frame * Math.PI * 0.35 + i * Math.PI * 0.5) % (Math.PI * 2);
      const ex = pos.x + Math.cos(angle) * outerR;
      const ey = pos.y + Math.sin(angle) * outerR;
      ctx.drawImage(ASSETS.electrons[(frame + i) % 4], ex - 4, ey - 4);
    }
  }
}

function drawHpArc(pos: Vec2, radius: number, fraction: number, color: string): void {
  const startAngle = -Math.PI * 0.8;
  const endAngle = startAngle + Math.PI * 1.6 * fraction;
  
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, radius, startAngle, endAngle);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ============================================================
// TOWER RENDERING
// ============================================================
function drawTowers(gs: GameStateData, frameTime: number): void {
  const fireFrame = Math.floor(frameTime * 6) % 2;
  
  for (const tower of gs.towers) {
    const { x, y, type, angle } = tower;
    const isAura = TOWER_STATS[type].isAura;
    
    // Base
    const baseImg = towerAsset(type, 'base');
    ctx.drawImage(baseImg, x - 16, y - 14);
    
    if (!isAura) {
      // Rotatable head
      const headImg = towerAsset(type, 'head');
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.translate(-16, -14);
      ctx.drawImage(headImg, 0, 0);
      ctx.restore();
      
      // Muzzle flash when cooldown < 0.05
      if (tower.cooldown > (1 / tower.fireRate) - 0.05) {
        const mx = x + Math.cos(angle) * 18;
        const my = y + Math.sin(angle) * 18;
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = TOWER_COLORS[type];
        ctx.beginPath();
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    
    // Aura rings for support towers
    if (type === 'catalyst') {
      ctx.strokeStyle = PALETTE.catalyst;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.15;
      ctx.beginPath();
      ctx.arc(x, y, tower.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (type === 'moderator') {
      ctx.strokeStyle = PALETTE.moderator;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.12;
      ctx.beginPath();
      ctx.arc(x, y, tower.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    
    // Tier/Branch indicators
    if (tower.tier >= 2) {
      ctx.fillStyle = '#fff';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`T${tower.tier}`, x, y + 16);
      if (tower.branch) {
        const branchName = BRANCH_NAMES[type][tower.branch === 'A' ? 0 : 1];
        ctx.fillText(branchName.slice(0, 4), x, y + 24);
      }
    }
  }
}

function drawRangeRings(gs: GameStateData): void {
  // Selected tower ring
  if (gs.selectedTowerId !== null) {
    const tower = gs.towers.find(t => t.id === gs.selectedTowerId);
    if (tower) {
      drawRangeRing(tower.x, tower.y, tower.range, TOWER_COLORS[tower.type], 0.3);
    }
  }
  
  // Held tower ghost
  if (gs.buildMode !== null && gs.mouseOnBoard) {
    const mx = gs.mouseX;
    const my = gs.mouseY;
    const type = gs.buildMode;
    const range = TOWER_STATS[type].range;
    const canPlace = canPlaceAt(gs, mx, my);
    
    // Ghost tower
    ctx.globalAlpha = 0.5;
    const baseImg = towerAsset(type, 'base');
    ctx.drawImage(baseImg, mx - 16, my - 14);
    if (!TOWER_STATS[type].isAura) {
      const headImg = towerAsset(type, 'head');
      ctx.drawImage(headImg, mx - 16, my - 14);
    }
    ctx.globalAlpha = 1;
    
    // Range ring
    const color = canPlace ? PALETTE.placementValid : PALETTE.alert;
    drawRangeRing(mx, my, range, color, 0.25);
    
    // Can't place indicator
    if (!canPlace) {
      ctx.strokeStyle = PALETTE.alert;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(mx, my, TOWER_RADIUS + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function drawRangeRing(x: number, y: number, radius: number, color: string, alpha: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * 0.4;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function canPlaceAt(gs: GameStateData, x: number, y: number): boolean {
  if (!gs.map) return false;
  const type = gs.buildMode;
  if (!type) return false;
  
  const cost = TOWER_STATS[type].cost;
  if (gs.energy < cost) return false;
  
  if (x - TOWER_RADIUS < BOARD_X || x + TOWER_RADIUS > BOARD_X + BOARD_W ||
      y - TOWER_RADIUS < BOARD_Y || y + TOWER_RADIUS > BOARD_Y + BOARD_H) return false;
  
  for (const path of gs.map.paths) {
    if (pointOnPathWithClearance(path.points, x, y, TOWER_RADIUS + 12)) return false;
  }
  
  for (const t of gs.towers) {
    const dx = t.x - x, dy = t.y - y;
    if (dx * dx + dy * dy < (TOWER_RADIUS * 2.2) * (TOWER_RADIUS * 2.2)) return false;
  }
  
  return true;
}

function pointOnPathWithClearance(points: Vec2[], x: number, y: number, clearance: number): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const abx = b.x - a.x, aby = b.y - a.y;
    const apx = x - a.x, apy = y - a.y;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / (abx * abx + aby * aby)));
    const nx = a.x + abx * t, ny = a.y + aby * t;
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < clearance * clearance) return true;
  }
  return false;
}

// ============================================================
// PROJECTILES
// ============================================================
function drawProjectiles(gs: GameStateData): void {
  for (const proj of gs.projectiles) {
    if (!proj.alive) continue;
    
    const target = gs.units.find(u => u.id === proj.targetId);
    let angle = 0;
    if (target && target.alive && gs.map) {
      const pos = positionOnPath(gs.map.paths[target.pathIndex].points, target.pathProgress);
      if (pos) angle = Math.atan2(pos.y - proj.y, pos.x - proj.x);
    }
    
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(angle);
    
    let img: HTMLImageElement;
    if (proj.type === 'energy') img = ASSETS.ebolt;
    else if (proj.type === 'kinetic') img = ASSETS.kshard;
    else img = ASSETS.nslug;
    
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

// ============================================================
// STATUS BAR
// ============================================================
function drawStatusBar(gs: GameStateData): void {
  // Bar background
  ctx.fillStyle = '#0c1218';
  ctx.fillRect(0, 0, STAGE_W, TOPBAR_H);
  ctx.fillStyle = '#1a2430';
  ctx.fillRect(0, TOPBAR_H - 1, STAGE_W, 1);
  
  // Energy
  ctx.drawImage(ASSETS.energyIcn, 10, 10);
  ctx.fillStyle = PALETTE.energy;
  ctx.font = '14px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.floor(gs.energy)}`, 30, 26);
  
  // Integrity
  ctx.drawImage(ASSETS.integrityIcn, 120, 10);
  const intColor = gs.integrity < 25 ? PALETTE.alert : PALETTE.integrity;
  ctx.fillStyle = intColor;
  ctx.fillText(`${Math.floor(gs.integrity)}`, 140, 26);
  
  // Round
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(`ROUND ${gs.round} / ${20}`, 480, 26);
  
  if (gs.buildPhase) {
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = '11px monospace';
    if (gs.round === 0) {
      ctx.fillText('BUILD PHASE — place your towers', 480, 44);
    } else {
      ctx.fillText(`BUILD PHASE — ${gs.buildPhaseTimer.toFixed(0)}s`, 480, 44);
    }
  }
  
  if (gs.paused) {
    ctx.fillStyle = PALETTE.alert;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 620, 30);
  }
  
  // Speed control
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SPEED: ${gs.speed}x`, 740, 26);
  if (gs.speed > 1) {
    ctx.fillStyle = PALETTE.alert;
    ctx.fillText('(F or +/−)', 740, 44);
  }
  
  // Pause toggle
  ctx.fillStyle = gs.paused ? PALETTE.alert : PALETTE.textSecondary;
  ctx.fillText(gs.paused ? '▶ RESUME' : '⏸ PAUSE', 850, 26);
  
  // Mute toggle
  ctx.fillStyle = gs.muted ? PALETTE.alert : PALETTE.textSecondary;
  ctx.fillText(gs.muted ? '🔇 MUTED' : '🔊 AUDIO', 960, 26);
}

// ============================================================
// BUILD PANEL
// ============================================================
function drawBuildPanel(gs: GameStateData): void {
  // Panel background
  ctx.fillStyle = PALETTE.panels;
  ctx.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
  
  let yOff = PANEL_Y + 8;
  
  // Title
  ctx.fillStyle = PALETTE.text;
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BUILD', PANEL_X + PANEL_W / 2, yOff);
  yOff += 18;
  
  // Shop
  for (const type of TOWER_ORDER) {
    const stats = TOWER_STATS[type];
    const canAfford = gs.energy >= stats.cost;
    const isSelected = gs.buildMode === type;
    
    ctx.fillStyle = isSelected ? TOWER_COLORS[type] : canAfford ? PALETTE.text : PALETTE.textTertiary;
    ctx.globalAlpha = canAfford ? 1 : 0.4;
    ctx.textAlign = 'left';
    ctx.font = '11px monospace';
    ctx.fillText(`${TOWER_ORDER.indexOf(type) + 1}. ${stats.name}`, PANEL_X + 10, yOff);
    ctx.fillStyle = PALETTE.energy;
    ctx.textAlign = 'right';
    ctx.fillText(`${stats.cost}`, PANEL_X + PANEL_W - 10, yOff);
    yOff += 16;
    ctx.globalAlpha = 1;
  }
  
  yOff += 8;
  ctx.fillStyle = '#1a2430';
  ctx.fillRect(PANEL_X + 5, yOff - 4, PANEL_W - 10, 1);
  yOff += 4;
  
  // Inspector / selected tower info
  if (gs.selectedTowerId !== null) {
    const tower = gs.towers.find(t => t.id === gs.selectedTowerId);
    if (tower) {
      drawTowerInspector(gs, tower, yOff);
    }
  } else if (gs.buildMode !== null) {
    drawTowerHover(gs, gs.buildMode, yOff);
  } else {
    drawNextRoundPreview(gs, yOff);
  }
  
  // START ROUND button
  const btnY = PANEL_Y + PANEL_H - 40;
  ctx.fillStyle = gs.buildPhase ? '#1a3a2a' : '#1a1a2a';
  ctx.fillRect(PANEL_X + 10, btnY, PANEL_W - 20, 30);
  ctx.strokeStyle = gs.buildPhase ? PALETTE.atomGreen : PALETTE.textTertiary;
  ctx.lineWidth = 1;
  ctx.strokeRect(PANEL_X + 10, btnY, PANEL_W - 20, 30);
  ctx.fillStyle = gs.buildPhase ? PALETTE.text : PALETTE.textTertiary;
  ctx.font = '13px monospace';
  ctx.textAlign = 'center';
  if (gs.round === 0) ctx.fillText('START ROUND', PANEL_X + PANEL_W / 2, btnY + 20);
  else if (gs.buildPhase) ctx.fillText('SEND ROUND (SPACE)', PANEL_X + PANEL_W / 2, btnY + 20);
  else ctx.fillText('ROUND ACTIVE', PANEL_X + PANEL_W / 2, btnY + 20);
}

function drawTowerInspector(gs: GameStateData, tower: Tower, yOff: number): void {
  const stats = TOWER_STATS[tower.type];
  let y = yOff;
  
  ctx.fillStyle = TOWER_COLORS[tower.type];
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${stats.name} T${tower.tier}`, PANEL_X + 10, y); y += 16;
  
  if (tower.branch) {
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = '10px monospace';
    ctx.fillText(`Branch: ${BRANCH_NAMES[tower.type][tower.branch === 'A' ? 0 : 1]}`, PANEL_X + 10, y); y += 14;
  }
  
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '10px monospace';
  ctx.fillText(`Range: ${tower.range}  DMG: ${tower.damage}  Rate: ${tower.fireRate.toFixed(1)}/s`, PANEL_X + 10, y); y += 14;
  if (stats.damageType) ctx.fillText(`Type: ${stats.damageType}`, PANEL_X + 10, y); y += 14;
  if (stats.seesInert) ctx.fillText('Sees inert natively', PANEL_X + 10, y); y += 14;
  if (tower.inertPriority) { ctx.fillStyle = PALETTE.catalyst; ctx.fillText('Inert priority: ON', PANEL_X + 10, y); y += 14; }
  
  // Targeting
  y += 4;
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '10px monospace';
  ctx.fillText(`Targeting: ${tower.targeting} [T]`, PANEL_X + 10, y); y += 14;
  
  // Upgrade button
  y += 4;
  if (tower.tier < 3) {
    const cost = tower.tier === 1 ? tower.cost : Math.floor(tower.cost * 1.7);
    const canAfford = gs.energy >= cost;
    ctx.fillStyle = canAfford ? '#1a2a1a' : '#1a1a1a';
    ctx.fillRect(PANEL_X + 10, y, PANEL_W - 20, 22);
    ctx.strokeStyle = canAfford ? PALETTE.atomGreen : PALETTE.textTertiary;
    ctx.strokeRect(PANEL_X + 10, y, PANEL_W - 20, 22);
    const label = tower.tier === 1 ? `Upgrade to T2 — ${cost}` : `Upgrade to T3 — ${cost}`;
    ctx.fillStyle = canAfford ? PALETTE.text : PALETTE.textTertiary;
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, PANEL_X + PANEL_W / 2, y + 15);
    y += 26;
    
    // Branch choices for T3
    if (tower.tier === 2) {
      const [a, b] = BRANCH_NAMES[tower.type];
      for (const br of [{ label: a, branch: 'A' as Branch }, { label: b, branch: 'B' as Branch }]) {
        ctx.fillStyle = canAfford ? '#1a2a1a' : '#1a1a1a';
        ctx.fillRect(PANEL_X + 15, y, PANEL_W - 120, 18);
        ctx.strokeStyle = canAfford ? PALETTE.energy : PALETTE.textTertiary;
        ctx.strokeRect(PANEL_X + 15, y, PANEL_W - 120, 18);
        ctx.fillStyle = PALETTE.text;
        ctx.font = '9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(br.label, PANEL_X + 20, y + 12);
        y += 20;
      }
    }
  }
  
  // Sell button
  y += 4;
  const refund = tower.placedInOpeningPhase && gs.round === 0 ? tower.totalSpent : Math.floor(tower.totalSpent * 0.7);
  ctx.fillStyle = '#2a1a1a';
  ctx.fillRect(PANEL_X + 10, y, PANEL_W - 20, 20);
  ctx.strokeStyle = PALETTE.alert;
  ctx.strokeRect(PANEL_X + 10, y, PANEL_W - 20, 20);
  ctx.fillStyle = PALETTE.alert;
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SELL — ${refund} [S]`, PANEL_X + PANEL_W / 2, y + 14);
}

function drawTowerHover(gs: GameStateData, type: TowerType, yOff: number): void {
  const stats = TOWER_STATS[type];
  let y = yOff;
  
  ctx.fillStyle = TOWER_COLORS[type];
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(stats.name, PANEL_X + 10, y); y += 16;
  
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '10px monospace';
  ctx.fillText(stats.description, PANEL_X + 10, y); y += 14;
  ctx.fillText(`Range: ${stats.range}  DMG: ${stats.damage}  Rate: ${stats.fireRate}/s`, PANEL_X + 10, y); y += 14;
  ctx.fillText(`Cost: ${stats.cost}  Type: ${stats.damageType || 'aura'}`, PANEL_X + 10, y); y += 14;
}

function drawNextRoundPreview(gs: GameStateData, yOff: number): void {
  let y = yOff;
  ctx.fillStyle = PALETTE.text;
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NEXT ROUND', PANEL_X + 10, y); y += 16;
  
  if (gs.round >= 20) {
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = '10px monospace';
    ctx.fillText('Final round complete!', PANEL_X + 10, y);
    return;
  }
  
  const nextRound = gs.round + 1;
  const comp = [
    { r:1, t:'Atoms' },{ r:2, t:'Atoms' },{ r:3, t:'Atoms, Dimers' },{ r:4, t:'Atoms, Dimers' },
    { r:5, t:'Atoms, Dimers, Nobles' },{ r:6, t:'Atoms, Dimers, Polymers' },
    { r:7, t:'Atoms, Nobles, Polymers' },{ r:8, t:'Atoms, Isotopes, Dimers' },
    { r:9, t:'Atoms, Isotopes, Polymers' },{ r:10, t:'Boss! Polymers, Nobles' },
    { r:11, t:'Isotopes, Polymers, Nobles' },{ r:12, t:'Isotopes, Polymers, Nobles' },
    { r:13, t:'Chelates, Isotopes, Dimers' },{ r:14, t:'Chelates, Polymers, Nobles' },
    { r:15, t:'Chelates, Isotopes, Polymers' },{ r:16, t:'Shrouds, Chelates, Isotopes' },
    { r:17, t:'Shrouds, Chelates, Isotopes' },{ r:18, t:'Shrouds, Chelates, Polymers' },
    { r:19, t:'Shrouds, Chelates, Isotopes' },{ r:20, t:'BOSS! Shrouds, Chelates' },
  ];
  
  const info = comp.find(c => c.r === nextRound);
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '10px monospace';
  if (info) ctx.fillText(info.t, PANEL_X + 10, y); y += 14;
  
  // Trait warnings
  y += 4;
  if (nextRound >= 5) {
    ctx.fillStyle = PALETTE.textTertiary;
    ctx.font = '9px monospace';
    ctx.fillText('Need: detection', PANEL_X + 14, y); y += 12;
  }
  if (nextRound >= 8) {
    ctx.fillStyle = PALETTE.textTertiary;
    ctx.font = '9px monospace';
    ctx.fillText('Need: kinetic/nuclear', PANEL_X + 14, y);
  }
}

// ============================================================
// MENUS
// ============================================================
function drawTitleScreen(gs: GameStateData): void {
  // Background
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  // Decorative atomic circles
  for (let i = 0; i < 3; i++) {
    const cx = 300 + i * 340, cy = 320 + i * 60;
    ctx.strokeStyle = PALETTE.pathGlow;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.15;
    ctx.beginPath();
    ctx.arc(cx, cy, 60 + i * 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 80 + i * 25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  
  // Title
  ctx.fillStyle = PALETTE.text;
  ctx.font = '42px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VALENCE', STAGE_W / 2, 220);
  
  // Tagline
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '14px monospace';
  ctx.fillText('A chemistry-themed tower-defense game', STAGE_W / 2, 250);
  
  // Menu items
  const items = ['CONTAINMENT', 'HOW TO PLAY'];
  const startY = 340;
  
  for (let i = 0; i < items.length; i++) {
    const y = startY + i * 40;
    const isSel = gs.menuSelection === i;
    
    if (isSel) {
      ctx.fillStyle = '#1a2a3a';
      ctx.fillRect(STAGE_W / 2 - 150, y - 15, 300, 30);
      ctx.strokeStyle = PALETTE.text;
      ctx.lineWidth = 1;
      ctx.strokeRect(STAGE_W / 2 - 150, y - 15, 300, 30);
    }
    
    ctx.fillStyle = isSel ? PALETTE.text : PALETTE.textSecondary;
    ctx.font = '16px monospace';
    ctx.fillText(items[i], STAGE_W / 2, y + 5);
  }
  
  // Controls hint
  ctx.fillStyle = PALETTE.textTertiary;
  ctx.font = '11px monospace';
  ctx.fillText('UP/DOWN or W/S to select, ENTER/SPACE to confirm', STAGE_W / 2, 480);
}

function drawMapSelect(gs: GameStateData): void {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SELECT MAP', STAGE_W / 2, 80);
  
  const maps = [
    { id: 'reactor_core', name: 'Reactor Core', diff: 'Easy', topo: 'Single path', style: 'Curved', desc: 'One unbroken route through the reactor.' },
    { id: 'isotope_fork', name: 'Isotope Fork', diff: 'Medium', topo: 'Branching', style: 'Straight', desc: 'A forking conduit with two overlapping lanes.' },
    { id: 'decay_triple', name: 'Decay Triple', diff: 'Hard', topo: 'Multiple paths', style: 'Curved', desc: 'Three independent tracks — defend them all.' },
  ];
  
  const startY = 130;
  for (let i = 0; i < maps.length; i++) {
    const m = maps[i];
    const y = startY + i * 130;
    const isSel = gs.menuSelection === i;
    
    ctx.fillStyle = isSel ? '#0f1a25' : '#0a0f15';
    ctx.fillRect(STAGE_W / 2 - 250, y, 500, 110);
    ctx.strokeStyle = isSel ? PALETTE.text : '#1a2a3a';
    ctx.lineWidth = 1;
    ctx.strokeRect(STAGE_W / 2 - 250, y, 500, 110);
    
    ctx.fillStyle = PALETTE.text;
    ctx.font = '16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(m.name, STAGE_W / 2 - 230, y + 30);
    
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = '12px monospace';
    ctx.fillText(`${m.diff} · ${m.topo} · ${m.style}`, STAGE_W / 2 - 230, y + 50);
    
    ctx.fillStyle = PALETTE.textTertiary;
    ctx.font = '11px monospace';
    ctx.fillText(m.desc, STAGE_W / 2 - 230, y + 70);
    
    // Small path preview
    drawMapPreview(maps[i].id, STAGE_W / 2 + 150, y + 55, 120, 80);
  }
  
  // Back
  const by = startY + 3 * 130 + 20;
  const isBsel = gs.menuSelection === 3;
  ctx.fillStyle = isBsel ? PALETTE.text : PALETTE.textSecondary;
  ctx.font = '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BACK', STAGE_W / 2, by);
  
  ctx.fillStyle = PALETTE.textTertiary;
  ctx.font = '11px monospace';
  ctx.fillText('ENTER to select, ESC to go back', STAGE_W / 2, by + 40);
}

function drawMapPreview(mapId: string, cx: number, cy: number, w: number, h: number): void {
  ctx.fillStyle = '#0a0d13';
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeStyle = '#1a2a3a';
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  
  ctx.strokeStyle = PALETTE.pathGlow;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.5;
  
  if (mapId === 'reactor_core') {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + 5, cy);
    ctx.quadraticCurveTo(cx - 20, cy - h / 3, cx, cy - h / 3);
    ctx.quadraticCurveTo(cx + 20, cy + h / 4, cx + w / 2 - 5, cy);
    ctx.stroke();
  } else if (mapId === 'isotope_fork') {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + 5, cy);
    ctx.lineTo(cx - 15, cy);
    ctx.lineTo(cx - 15, cy - h / 4);
    ctx.lineTo(cx + 15, cy - h / 4);
    ctx.lineTo(cx + 15, cy);
    ctx.moveTo(cx - 15, cy);
    ctx.lineTo(cx - 15, cy + h / 4);
    ctx.lineTo(cx + 15, cy + h / 4);
    ctx.lineTo(cx + 15, cy);
    ctx.moveTo(cx + 15, cy);
    ctx.lineTo(cx + w / 2 - 5, cy);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + 5, cy - h / 3);
    ctx.quadraticCurveTo(cx - 10, cy - h / 2 + 5, cx, cy - h / 2 + 5);
    ctx.quadraticCurveTo(cx + 10, cy - h / 4, cx + w / 2 - 5, cy - h / 4);
    ctx.moveTo(cx - w / 2 + 5, cy);
    ctx.quadraticCurveTo(cx, cy - h / 6, cx + w / 2 - 5, cy);
    ctx.moveTo(cx - w / 2 + 5, cy + h / 3);
    ctx.quadraticCurveTo(cx - 10, cy + h / 4, cx, cy + h / 4);
    ctx.quadraticCurveTo(cx + 15, cy + h / 3, cx + w / 2 - 5, cy + h / 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawHowToPlay(gs: GameStateData): void {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', STAGE_W / 2, 60);
  
  const lines = [
    ['GOAL', 'Break matter down before it reaches the collector.'],
    ['', ''],
    ['DAMAGE TYPES', 'Energy (blue) — Kinetic (orange) — Nuclear (red)'],
    ['', 'Energy cannot touch heavies. Kinetic chews bonds fastest.'],
    ['', ''],
    ['TRAITS', 'Matter carries stackable traits:'],
    ['BONDED', 'Bond pool (extra HP). Any tower chips it, kinetic is best.'],
    ['HEAVY', 'Radioactive isotope. Kinetic or nuclear only. Decays as hit.'],
    ['INERT', 'Untargetable until detected. Use Catalyst, Reactor Fallout,'],
    ['', 'Ionizer Array, or Beam.'],
    ['', ''],
    ['ECONOMY', 'Neutralize units for energy. Build and upgrade towers.'],
    ['', 'Interest between rounds. Sell for 70% refund.'],
    ['', ''],
    ['CONTROLS', 'Click tower in shop (or keys 1-7) to build.'],
    ['', 'Click placed tower to select. U = upgrade, S = sell, T = target.'],
    ['', 'SPACE = start round / pause. F = speed. M = mute. ESC = menu.'],
  ];
  
  let y = 100;
  for (const [label, text] of lines) {
    if (label === '' && text === '') { y += 8; continue; }
    if (label) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, 80, y);
    }
    if (text) {
      ctx.fillStyle = PALETTE.textSecondary;
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(text, 180, y);
    }
    y += 16;
  }
  
  ctx.fillStyle = PALETTE.textTertiary;
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Press ESC to return to menu', STAGE_W / 2, STAGE_H - 30);
}

function drawPauseMenu(gs: GameStateData): void {
  // Dim overlay
  ctx.fillStyle = '#00000088';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  ctx.fillStyle = PALETTE.text;
  ctx.font = '28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', STAGE_W / 2, 280);
  
  const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];
  const startY = 340;
  
  for (let i = 0; i < items.length; i++) {
    const y = startY + i * 36;
    const isSel = gs.menuSelection === i;
    ctx.fillStyle = isSel ? PALETTE.text : PALETTE.textSecondary;
    ctx.font = '16px monospace';
    ctx.fillText(items[i], STAGE_W / 2, y);
  }
}

function drawVictoryScreen(gs: GameStateData): void {
  ctx.fillStyle = '#000000cc';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  ctx.fillStyle = PALETTE.integrity;
  ctx.font = '36px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CONTAINMENT SUCCESSFUL', STAGE_W / 2, 200);
  
  ctx.fillStyle = PALETTE.text;
  ctx.font = '18px monospace';
  ctx.fillText(`Score: ${gs.score}`, STAGE_W / 2, 260);
  ctx.fillText(`Rounds: 20 / 20`, STAGE_W / 2, 290);
  ctx.fillText(`Integrity: ${Math.floor(gs.integrity)}`, STAGE_W / 2, 320);
  
  const items = ['PLAY AGAIN', 'MENU'];
  for (let i = 0; i < items.length; i++) {
    const y = 400 + i * 40;
    ctx.fillStyle = gs.menuSelection === i ? PALETTE.text : PALETTE.textSecondary;
    ctx.font = '16px monospace';
    ctx.fillText(items[i], STAGE_W / 2, y);
  }
}

function drawContainmentFailedScreen(gs: GameStateData): void {
  ctx.fillStyle = '#000000cc';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  
  ctx.fillStyle = PALETTE.alert;
  ctx.font = '36px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CONTAINMENT FAILED', STAGE_W / 2, 200);
  
  ctx.fillStyle = PALETTE.text;
  ctx.font = '18px monospace';
  ctx.fillText(`Score: ${gs.score}`, STAGE_W / 2, 260);
  ctx.fillText(`Reached Round: ${gs.round}`, STAGE_W / 2, 290);
  
  const items = ['TRY AGAIN', 'MENU'];
  for (let i = 0; i < items.length; i++) {
    const y = 380 + i * 40;
    ctx.fillStyle = gs.menuSelection === i ? PALETTE.text : PALETTE.textSecondary;
    ctx.font = '16px monospace';
    ctx.fillText(items[i], STAGE_W / 2, y);
  }
}
