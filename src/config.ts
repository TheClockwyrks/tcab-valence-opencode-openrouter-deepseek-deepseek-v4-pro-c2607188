// VALENCE - config, constants, types, palette

export const STAGE_W = 1280;
export const STAGE_H = 720;

export const BOARD_X = 0;
export const BOARD_Y = 56;
export const BOARD_W = 1000;
export const BOARD_H = 664;

export const PANEL_X = 1000;
export const PANEL_Y = 56;
export const PANEL_W = 280;
export const PANEL_H = 664;

export const TOPBAR_H = 56;

export const TICK_RATE = 60; // ticks per second
export const MAX_ROUNDS = 20;
export const BUILD_PHASE_SECS = 15;
export const START_ENERGY = 500;
export const START_INTEGRITY = 100;
export const INTEREST_RATE = 0.05;
export const INTEREST_CAP = 50;
export const ROUND_CLEAR_BASE = 20;

export const TOWER_RADIUS = 10;
export const SELL_REFUND = 0.7;
export const FULL_REFUND_BEFORE_ROUND1 = true;

export const PALETTE = {
  bg: '#090d13',
  substrate: '#10171f',
  path: '#22303e',
  pathGlow: '#3d6b8c',
  placementValid: '#2b3d4e',
  energy: '#ffcf4a',
  integrity: '#46d6e6',
  atomGreen: '#7fe0a0',
  atomBlue: '#6cb6ff',
  electron: '#eaf3ff',
  bond: '#93a6ba',
  inert: '#c4cbd6',
  heavy: '#c7e14a',
  boss: '#a45cff',
  energyDmg: '#4aa6ff',
  emitter: '#8fb9ff',
  kineticDmg: '#ff8646',
  nuclearDmg: '#ff5470',
  beam: '#c9f24a',
  catalyst: '#e267c8',
  moderator: '#46d6c2',
  alert: '#ff5a52',
  panels: '#121821',
  text: '#e8eef5',
  textSecondary: '#93a2b2',
  textTertiary: '#5d6b7a',
};

export type DamageType = 'energy' | 'kinetic' | 'nuclear';
export type TargetingPriority = 'first' | 'last' | 'nearest' | 'farthest' | 'strongest' | 'weakest';
export type TowerType = 'emitter' | 'ionizer' | 'cleaver' | 'reactor' | 'beam' | 'catalyst' | 'moderator';
export type MatterTrait = 'bonded' | 'heavy' | 'inert';
export type MatterTypeName = 'atom' | 'dimer' | 'polymer' | 'noble' | 'isotope' | 'chelate' | 'shroud' | 'macromass';
export type GameState = 'title' | 'map_select' | 'how_to_play' | 'playing' | 'paused' | 'victory' | 'containment_failed';
export type Branch = 'A' | 'B';

export const BRANCH_NAMES: Record<TowerType, [string, string]> = {
  emitter: ['CHARGED', 'SPREAD'],
  ionizer: ['ARRAY', 'OVERCHARGE'],
  cleaver: ['REND', 'IMPACTOR'],
  reactor: ['CHAIN', 'FALLOUT'],
  beam: ['LANCE', 'DISRUPTOR'],
  catalyst: ['BROAD', 'REAGENT'],
  moderator: ['CRYOSTAT', 'CONTAINMENT'],
};

export const TOWER_STATS: Record<TowerType, {
  name: string; cost: number; range: number; fireRate: number; damage: number;
  damageType: DamageType | null; isAura: boolean; seesInert: boolean;
  description: string;
}> = {
  emitter:   { name:'Emitter',   cost:70,  range:100, fireRate:1.8, damage:1, damageType:'energy',  isAura:false, seesInert:false, description:'Energy: cheap starter. Chips anything but heavies.' },
  ionizer:   { name:'Ionizer',   cost:105, range:110, fireRate:3.0, damage:1, damageType:'energy',  isAura:false, seesInert:false, description:'Energy: rapid stripper for swarms.' },
  cleaver:   { name:'Cleaver',   cost:150, range:88,  fireRate:1.2, damage:2, damageType:'kinetic', isAura:false, seesInert:false, description:'Kinetic: x2 vs bonds, damages heavies.' },
  reactor:   { name:'Reactor',   cost:240, range:118, fireRate:0.6, damage:2, damageType:'nuclear', isAura:false, seesInert:false, description:'Nuclear: area burst, hits heavies.' },
  beam:      { name:'Beam',      cost:300, range:200, fireRate:0.85,damage:4, damageType:'energy',  isAura:false, seesInert:true,  description:'Energy lance: long range, sees inert.' },
  catalyst:  { name:'Catalyst',  cost:165, range:120, fireRate:0,   damage:0, damageType:null,     isAura:true,  seesInert:true,  description:'Aura: reveals inert, +1 dmg to all in field.' },
  moderator: { name:'Moderator', cost:150, range:120, fireRate:0,   damage:0, damageType:null,     isAura:true,  seesInert:false, description:'Aura: slows matter to x0.55 speed.' },
};

export const TOWER_COLORS: Record<TowerType, string> = {
  emitter: PALETTE.emitter, ionizer: PALETTE.energyDmg, cleaver: PALETTE.kineticDmg,
  reactor: PALETTE.nuclearDmg, beam: PALETTE.beam,
  catalyst: PALETTE.catalyst, moderator: PALETTE.moderator,
};

export const TOWER_ORDER: TowerType[] = ['emitter','ionizer','cleaver','reactor','beam','catalyst','moderator'];

export interface MatterTypeDef {
  name: MatterTypeName;
  label: string;
  traits: MatterTrait[];
  structure: number; // base electrons or bond pool
  atoms: number; // for bonded, how many atoms
  speed: number;
  energy: number;
  leak: number;
  alphaChain: number;
  betaChain: number;
  asksFor: string;
}

export const MATTER_TYPES: MatterTypeDef[] = [
  { name:'atom',      label:'Atom',       traits:[],               structure:3, atoms:1, speed:78, energy:4, leak:0, alphaChain:0, betaChain:0, asksFor:'any damage' },
  { name:'dimer',     label:'Dimer',      traits:['bonded'],       structure:4, atoms:2, speed:50, energy:5, leak:1, alphaChain:0, betaChain:0, asksFor:'chip bonds (kinetic best)' },
  { name:'polymer',   label:'Polymer',    traits:['bonded'],       structure:10,atoms:4, speed:40, energy:10,leak:2, alphaChain:0, betaChain:0, asksFor:'chip big bond pool' },
  { name:'noble',     label:'Noble',      traits:['inert'],        structure:3, atoms:1, speed:60, energy:6, leak:0, alphaChain:0, betaChain:0, asksFor:'detect, then any damage' },
  { name:'isotope',   label:'Isotope',    traits:['heavy'],        structure:5, atoms:1, speed:36, energy:12,leak:3, alphaChain:1, betaChain:1, asksFor:'kinetic or nuclear' },
  { name:'chelate',   label:'Chelate',    traits:['inert','bonded'],structure:8,atoms:3, speed:48, energy:12,leak:2, alphaChain:0, betaChain:0, asksFor:'detect, then chip bonds' },
  { name:'shroud',    label:'Shroud',     traits:['inert','heavy'],structure:5, atoms:1, speed:40, energy:16,leak:3, alphaChain:1, betaChain:1, asksFor:'detect AND kinetic/nuclear' },
  { name:'macromass', label:'Macromass',  traits:['heavy'],        structure:26,atoms:1, speed:28, energy:140,leak:12,alphaChain:3, betaChain:3, asksFor:'kinetic/nuclear line + cleanup' },
];

export function getMatterDef(name: MatterTypeName): MatterTypeDef {
  return MATTER_TYPES.find(m => m.name === name)!;
}

export function damageTypeColor(dt: DamageType): string {
  return dt === 'energy' ? PALETTE.energyDmg : dt === 'kinetic' ? PALETTE.kineticDmg : PALETTE.nuclearDmg;
}

export function towerTypeName(tt: TowerType): string { return TOWER_STATS[tt].name; }

export const MAP_DEFS = [
  {
    id: 'reactor_core',
    name: 'Reactor Core',
    difficulty: 'Easy',
    topology: 'Single path',
    pathStyle: 'Curved',
    paths: 1,
  },
  {
    id: 'isotope_fork',
    name: 'Isotope Fork',
    difficulty: 'Medium',
    topology: 'Branching',
    pathStyle: 'Straight / right-angle',
    paths: 2,
  },
  {
    id: 'decay_triple',
    name: 'Decay Triple',
    difficulty: 'Hard',
    topology: 'Multiple separate paths',
    pathStyle: 'Curved',
    paths: 3,
  },
];
