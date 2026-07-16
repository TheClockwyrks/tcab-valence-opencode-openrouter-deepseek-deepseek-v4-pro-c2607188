// VALENCE - map path definitions

import { BOARD_X, BOARD_Y, TOWER_RADIUS } from './config';

export interface Vec2 { x: number; y: number; }

export interface MapPath {
  points: Vec2[]; // waypoints defining the path
}

export interface MapDef {
  id: string;
  name: string;
  difficulty: string;
  topology: string;
  pathStyle: string;
  paths: MapPath[];
  inlets: Vec2[];
  collectors: Vec2[];
}

function adjustForBoard(pts: Vec2[]): Vec2[] {
  return pts.map(p => ({ x: p.x + BOARD_X, y: p.y + BOARD_Y }));
}

// ===== EASY: Reactor Core - single curved path =====
const reactorCorePath: Vec2[] = [
  { x: 0, y: 332 },
  { x: 80, y: 332 },
  { x: 160, y: 250 },
  { x: 220, y: 150 },
  { x: 280, y: 100 },
  { x: 350, y: 150 },
  { x: 400, y: 300 },
  { x: 450, y: 450 },
  { x: 520, y: 520 },
  { x: 620, y: 480 },
  { x: 720, y: 380 },
  { x: 800, y: 300 },
  { x: 880, y: 332 },
  { x: 1000, y: 332 },
];

const INLET_POS: Vec2 = { x: 0, y: 332 };
const OUTLET_POS: Vec2 = { x: 1000, y: 332 };

export const EASY_MAP: MapDef = {
  id: 'reactor_core',
  name: 'Reactor Core',
  difficulty: 'Easy',
  topology: 'Single path',
  pathStyle: 'Curved',
  paths: [{
    points: adjustForBoard(reactorCorePath),
  }],
  inlets: [INLET_POS],
  collectors: [OUTLET_POS],
};

// ===== MEDIUM: Isotope Fork - branching straight/right-angle paths =====
// Shared trunk leads to a fork; two lanes then rejoin at a shared final run
const trunkStart: Vec2[] = [
  { x: 0, y: 332 },
  { x: 100, y: 332 },
  { x: 200, y: 332 },
  { x: 300, y: 332 },
];
const branch1: Vec2[] = [
  { x: 300, y: 200 },
  { x: 400, y: 200 },
  { x: 500, y: 200 },
  { x: 600, y: 200 },
];
const branch2: Vec2[] = [
  { x: 300, y: 464 },
  { x: 400, y: 464 },
  { x: 500, y: 464 },
  { x: 600, y: 464 },
];
const trunkEnd: Vec2[] = [
  { x: 600, y: 200 }, // rejoin point (we handle overlap in code)
  { x: 700, y: 332 },
  { x: 800, y: 332 },
  { x: 900, y: 332 },
  { x: 1000, y: 332 },
];

export const MEDIUM_MAP: MapDef = {
  id: 'isotope_fork',
  name: 'Isotope Fork',
  difficulty: 'Medium',
  topology: 'Branching',
  pathStyle: 'Straight / right-angle',
  paths: [
    { points: adjustForBoard([...trunkStart, ...branch1, { x: 600, y: 332 }, ...trunkEnd.slice(1)]) },
    { points: adjustForBoard([...trunkStart, { x: 300, y: 350 }, ...branch2, { x: 600, y: 350 }, ...trunkEnd.slice(1)]) },
  ],
  inlets: [{ x: 0, y: 332 }],
  collectors: [{ x: 1000, y: 332 }],
};

// ===== HARD: Decay Triple - 3 separate curved paths =====
const triplePath1: Vec2[] = [
  { x: 0, y: 100 },
  { x: 150, y: 100 },
  { x: 250, y: 180 },
  { x: 320, y: 300 },
  { x: 400, y: 400 },
  { x: 550, y: 480 },
  { x: 700, y: 500 },
  { x: 850, y: 450 },
  { x: 1000, y: 400 },
];
const triplePath2: Vec2[] = [
  { x: 0, y: 332 },
  { x: 100, y: 332 },
  { x: 200, y: 332 },
  { x: 300, y: 332 },
  { x: 400, y: 300 },
  { x: 500, y: 250 },
  { x: 600, y: 332 },
  { x: 700, y: 332 },
  { x: 800, y: 332 },
  { x: 1000, y: 332 },
];
const triplePath3: Vec2[] = [
  { x: 0, y: 564 },
  { x: 150, y: 564 },
  { x: 250, y: 500 },
  { x: 350, y: 450 },
  { x: 500, y: 380 },
  { x: 650, y: 350 },
  { x: 800, y: 300 },
  { x: 1000, y: 264 },
];

export const HARD_MAP: MapDef = {
  id: 'decay_triple',
  name: 'Decay Triple',
  difficulty: 'Hard',
  topology: 'Multiple separate paths',
  pathStyle: 'Curved',
  paths: [
    { points: adjustForBoard(triplePath1) },
    { points: adjustForBoard(triplePath2) },
    { points: adjustForBoard(triplePath3) },
  ],
  inlets: [{ x: 0, y: 100 }, { x: 0, y: 332 }, { x: 0, y: 564 }],
  collectors: [{ x: 1000, y: 400 }, { x: 1000, y: 332 }, { x: 1000, y: 264 }],
};

export const ALL_MAPS: MapDef[] = [EASY_MAP, MEDIUM_MAP, HARD_MAP];

// Distance from a point to a path's polyline, for placement collision
export function distToPath(path: Vec2[], px: number, py: number): number {
  let minDist = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    const abx = b.x - a.x, aby = b.y - a.y;
    const apx = px - a.x, apy = py - a.y;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / (abx * abx + aby * aby)));
    const nearX = a.x + abx * t, nearY = a.y + aby * t;
    const dx = px - nearX, dy = py - nearY;
    minDist = Math.min(minDist, dx * dx + dy * dy);
  }
  return Math.sqrt(minDist);
}

export function pointOnPath(path: Vec2[], px: number, py: number, clearance: number): boolean {
  return distToPath(path, px, py) < clearance + 8;
}

// Get the arc-length position along a path and total length
export function getPathLength(path: Vec2[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i-1].x, dy = path[i].y - path[i-1].y;
    len += Math.sqrt(dx*dx + dy*dy);
  }
  return len;
}

export function positionOnPath(path: Vec2[], t: number): Vec2 {
  if (t <= 0) return { ...path[0] };
  const totalLen = getPathLength(path);
  let targetLen = t * totalLen;
  if (targetLen >= totalLen) return { ...path[path.length - 1] };
  
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i-1].x, dy = path[i].y - path[i-1].y;
    const segLen = Math.sqrt(dx*dx + dy*dy);
    if (acc + segLen >= targetLen) {
      const frac = (targetLen - acc) / segLen;
      return { x: path[i-1].x + dx * frac, y: path[i-1].y + dy * frac };
    }
    acc += segLen;
  }
  return { ...path[path.length - 1] };
}
