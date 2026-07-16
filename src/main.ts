// VALENCE - main entry point

import {
  TOWER_ORDER, TOWER_STATS, TICK_RATE, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  TOWER_RADIUS, MAX_ROUNDS, STAGE_W, STAGE_H,
  type TowerType, type GameState, type Branch,
} from './config';
import { ALL_MAPS, type MapDef, pointOnPath } from './maps';
import {
  type GameStateData, createGameState, type Tower, type Unit,
} from './state';
import { simulateTick, placeTower, upgradeTower, sellTower, sendRound, startGameOnMap } from './simulation';
import { initRenderer, renderFrame, handleResize, canPlaceAt } from './renderer';
import { preloadAudio, playSfx, startMusic, stopMusic, toggleMute, getMuted } from './audio';

// Canvas
const canvas = document.getElementById('game') as HTMLCanvasElement;
initRenderer(canvas);

// State
let gs: GameStateData = createGameState(null);
let lastTime = 0;
let pendingSounds: string[] = [];
let pendingEffects: { type: string; x: number; y: number }[] = [];

// Input state
const keys: Set<string> = new Set();

// ============================================================
// MAIN LOOP
// ============================================================
function gameLoop(timestamp: number): void {
  requestAnimationFrame(gameLoop);
  
  if (lastTime === 0) lastTime = timestamp;
  let rawDt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  
  if (rawDt > 0.1) rawDt = 0.1; // Cap to avoid spiral
  
  const speed = gs.speed;
  const tickDt = 1.0 / TICK_RATE;
  
  // Accumulate and tick
  gs.tickAccum += rawDt * speed;
  while (gs.tickAccum >= tickDt) {
    gs.tickAccum -= tickDt;
    const result = simulateTick(gs, tickDt);
    pendingSounds.push(...result.sounds);
    pendingEffects.push(...result.effects);
  }
  
  // Play sounds
  for (const s of pendingSounds) playSfx(s);
  pendingSounds = [];
  
  // Render
  renderFrame(gs, timestamp / 1000);
  
  // Update mouse HUD region
  updateMouseRegion();
}

function updateMouseRegion(): void {
  // Determine if mouse is over the board
  gs.mouseOnBoard = gs.mouseX >= BOARD_X && gs.mouseX < BOARD_X + BOARD_W &&
                     gs.mouseY >= BOARD_Y && gs.mouseY < BOARD_Y + BOARD_H;
}

// ============================================================
// INPUT HANDLING
// ============================================================
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = STAGE_W / rect.width;
  const sy = STAGE_H / rect.height;
  const mx = (e.clientX - rect.left) * sx;
  const my = (e.clientY - rect.top) * sy;
  
  handleClick(mx, my);
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = STAGE_W / rect.width;
  const sy = STAGE_H / rect.height;
  gs.mouseX = (e.clientX - rect.left) * sx;
  gs.mouseY = (e.clientY - rect.top) * sy;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  gs.buildMode = null;
  gs.selectedTowerId = null;
});

window.addEventListener('keydown', (e) => {
  keys.add(e.key);
  
  handleKeyDown(e.key, e);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key);
});

window.addEventListener('resize', handleResize);

// ============================================================
// CLICK HANDLERS
// ============================================================
function handleClick(mx: number, my: number): void {
  if (gs.state === 'title') handleTitleClick(mx, my);
  else if (gs.state === 'map_select') handleMapSelectClick(mx, my);
  else if (gs.state === 'how_to_play') gs.state = 'title';
  else if (gs.state === 'playing') handlePlayClick(mx, my);
  else if (gs.state === 'paused') handlePauseClick(mx, my);
  else if (gs.state === 'victory') handleEndClick(mx, my, true);
  else if (gs.state === 'containment_failed') handleEndClick(mx, my, false);
}

function handleTitleClick(mx: number, my: number): void {
  const items = ['CONTAINMENT', 'HOW TO PLAY'];
  const startY = 340;
  
  for (let i = 0; i < items.length; i++) {
    const y = startY + i * 40;
    if (mx > STAGE_W / 2 - 150 && mx < STAGE_W / 2 + 150 && my > y - 15 && my < y + 15) {
      if (i === 0) {
        gs.state = 'map_select';
        gs.menuSelection = 0;
      } else {
        gs.state = 'how_to_play';
      }
      return;
    }
  }
}

function handleMapSelectClick(mx: number, my: number): void {
  const startY = 130;
  for (let i = 0; i < ALL_MAPS.length; i++) {
    const y = startY + i * 130;
    if (mx > STAGE_W / 2 - 250 && mx < STAGE_W / 2 + 250 && my > y && my < y + 110) {
      startGameOnMap(gs, ALL_MAPS[i]);
      startMusic();
      return;
    }
  }
  
  // Back
  if (mx > STAGE_W / 2 - 100 && mx < STAGE_W / 2 + 100 && my > startY + 3 * 130 + 10 && my < startY + 3 * 130 + 40) {
    gs.state = 'title';
    gs.menuSelection = 0;
  }
}

function handlePlayClick(mx: number, my: number): void {
  // Board click
  if (mx >= BOARD_X && mx < BOARD_X + BOARD_W && my >= BOARD_Y && my < BOARD_Y + BOARD_H) {
    handleBoardClick(mx, my);
    return;
  }
  
  // Build panel click
  if (mx >= 1000 && my >= 56) {
    handlePanelClick(mx, my);
    return;
  }
  
  // Status bar click
  if (my < 56) {
    handleStatusBarClick(mx);
    return;
  }
}

function handleBoardClick(mx: number, my: number): void {
  // Build mode: place tower
  if (gs.buildMode !== null) {
    if (canPlaceAt(gs, mx, my)) {
      placeTower(gs, gs.buildMode, mx, my);
      playSfx('build_place');
    }
    return;
  }
  
  // Select tower
  for (const tower of gs.towers) {
    const dx = tower.x - mx, dy = tower.y - my;
    if (dx * dx + dy * dy < TOWER_RADIUS * TOWER_RADIUS * 2) {
      gs.selectedTowerId = tower.id;
      return;
    }
  }
  
  // Deselect
  gs.selectedTowerId = null;
}

function handlePanelClick(mx: number, my: number): void {
  const yOff = 56 + 26;
  
  // Shop items
  for (let i = 0; i < TOWER_ORDER.length; i++) {
    const y = yOff + i * 16;
    if (my > y - 7 && my < y + 7) {
      gs.buildMode = TOWER_ORDER[i];
      gs.selectedTowerId = null;
      return;
    }
  }
  
  // Selected tower inspector buttons
  if (gs.selectedTowerId !== null) {
    const tower = gs.towers.find(t => t.id === gs.selectedTowerId);
    if (!tower) return;
    
    const inspY = yOff + TOWER_ORDER.length * 16 + 30;
    let by = inspY;
    
    // Targeting cycle
    if (my > by && my < by + 14) {
      const priorities: any[] = ['first','last','nearest','farthest','strongest','weakest'];
      const idx = priorities.indexOf(tower.targeting);
      tower.targeting = priorities[(idx + 1) % priorities.length];
      return;
    }
    by += 18;
    
    // Inert priority toggle
    if (my > by && my < by + 14) {
      tower.inertPriority = !tower.inertPriority;
      return;
    }
    by += 18;
    
    // Upgrade button
    if (tower.tier < 3) {
      if (my > by && my < by + 22) {
        if (tower.tier === 1) {
          upgradeTower(gs, tower.id);
          playSfx('build_place');
        }
        // Tier 2: check branch clicks below
      }
      by += 26;
      
      if (tower.tier === 2) {
        // Branch A
        if (my > by && my < by + 18) {
          upgradeTower(gs, tower.id, 'A');
          playSfx('build_place');
          return;
        }
        by += 20;
        // Branch B
        if (my > by && my < by + 18) {
          upgradeTower(gs, tower.id, 'B');
          playSfx('build_place');
          return;
        }
        by += 20;
      }
    }
    
    // Sell button
    const sellY = by + 4;
    if (my > sellY && my < sellY + 20) {
      sellTower(gs, tower.id);
      gs.selectedTowerId = null;
      return;
    }
  }
  
  // START ROUND button
  const btnY = 56 + 664 - 40;
  if (my > btnY && my < btnY + 30 && gs.buildPhase) {
    sendRound(gs);
  }
}

function handleStatusBarClick(mx: number): void {
  // Speed toggle
  if (mx > 720 && mx < 800) {
    gs.speed = gs.speed >= 3 ? 1 : gs.speed + 1;
    return;
  }
  
  // Pause toggle
  if (mx > 830 && mx < 920) {
    gs.paused = !gs.paused;
    return;
  }
  
  // Mute toggle
  if (mx > 940 && mx < 1020) {
    gs.muted = toggleMute();
  }
}

function handlePauseClick(mx: number, my: number): void {
  const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];
  const startY = 340;
  
  for (let i = 0; i < items.length; i++) {
    const y = startY + i * 36;
    if (mx > STAGE_W / 2 - 120 && mx < STAGE_W / 2 + 120 && my > y - 12 && my < y + 12) {
      if (i === 0) {
        gs.state = 'playing';
        gs.paused = false;
      } else if (i === 1) {
        if (gs.map) startGameOnMap(gs, gs.map);
      } else {
        stopMusic();
        gs = createGameState(null);
      }
      return;
    }
  }
}

function handleEndClick(mx: number, my: number, won: boolean): void {
  const startY = won ? 400 : 380;
  const items = won ? ['PLAY AGAIN', 'MENU'] : ['TRY AGAIN', 'MENU'];
  
  for (let i = 0; i < items.length; i++) {
    const y = startY + i * 40;
    if (mx > STAGE_W / 2 - 120 && mx < STAGE_W / 2 + 120 && my > y - 12 && my < y + 12) {
      if (i === 0) {
        if (gs.map) startGameOnMap(gs, gs.map);
        startMusic();
      } else {
        stopMusic();
        gs = createGameState(null);
        gs.state = 'title';
      }
      return;
    }
  }
}

// ============================================================
// KEY HANDLERS
// ============================================================
function handleKeyDown(key: string, e: KeyboardEvent): void {
  // Prevent defaults
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', 'f', 'F', 'm', 'M', '+', '-', 'u', 'U', 's', 'S', 't', 'T', 'i', 'I'].includes(key) ||
      /^[1-7]$/.test(key)) {
    e.preventDefault();
  }
  
  if (gs.state === 'title') handleTitleKey(key);
  else if (gs.state === 'map_select') handleMapSelectKey(key);
  else if (gs.state === 'how_to_play') { if (key === 'Escape') gs.state = 'title'; }
  else if (gs.state === 'playing') handlePlayKey(key);
  else if (gs.state === 'paused') handlePausedKey(key);
  else if (gs.state === 'victory' || gs.state === 'containment_failed') handleEndKey(key);
}

function handleTitleKey(key: string): void {
  const items = ['CONTAINMENT', 'HOW TO PLAY'];
  if (key === 'ArrowDown' || key === 's' || key === 'S') {
    gs.menuSelection = (gs.menuSelection + 1) % items.length;
  } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
    gs.menuSelection = (gs.menuSelection - 1 + items.length) % items.length;
  } else if (key === 'Enter' || key === ' ') {
    if (gs.menuSelection === 0) {
      gs.state = 'map_select';
      gs.menuSelection = 0;
    } else {
      gs.state = 'how_to_play';
    }
  }
}

function handleMapSelectKey(key: string): void {
  const totalItems = ALL_MAPS.length + 1; // +1 for BACK
  if (key === 'ArrowDown' || key === 's' || key === 'S') {
    gs.menuSelection = (gs.menuSelection + 1) % totalItems;
  } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
    gs.menuSelection = (gs.menuSelection - 1 + totalItems) % totalItems;
  } else if (key === 'Enter' || key === ' ') {
    if (gs.menuSelection < ALL_MAPS.length) {
      startGameOnMap(gs, ALL_MAPS[gs.menuSelection]);
      startMusic();
    } else {
      gs.state = 'title';
      gs.menuSelection = 0;
    }
  } else if (key === 'Escape') {
    gs.state = 'title';
    gs.menuSelection = 0;
  }
}

function handlePlayKey(key: string): void {
  // Tower hotkeys (1-7)
  const numKey = parseInt(key);
  if (numKey >= 1 && numKey <= 7) {
    gs.buildMode = TOWER_ORDER[numKey - 1];
    gs.selectedTowerId = null;
    return;
  }
  
  // Escape
  if (key === 'Escape') {
    if (gs.buildMode !== null || gs.selectedTowerId !== null) {
      gs.buildMode = null;
      gs.selectedTowerId = null;
    } else {
      gs.state = 'paused';
      gs.paused = true;
      gs.menuSelection = 0;
    }
    return;
  }
  
  // Space
  if (key === ' ') {
    if (gs.buildPhase) {
      sendRound(gs);
    } else {
      gs.paused = !gs.paused;
    }
    return;
  }
  
  // Speed (F)
  if (key === 'f' || key === 'F') {
    gs.speed = gs.speed >= 2 ? 1 : gs.speed + 1;
    return;
  }
  
  // Mute (M)
  if (key === 'm' || key === 'M') {
    gs.muted = toggleMute();
    return;
  }
  
  // Selected tower actions
  if (gs.selectedTowerId !== null) {
    const tower = gs.towers.find(t => t.id === gs.selectedTowerId);
    if (!tower) return;
    
    if (key === 'u' || key === 'U') {
      upgradeTower(gs, tower.id);
      playSfx('build_place');
      return;
    }
    if (key === 's' || key === 'S') {
      sellTower(gs, tower.id);
      gs.selectedTowerId = null;
      return;
    }
    if (key === 't' || key === 'T') {
      const priorities: any[] = ['first','last','nearest','farthest','strongest','weakest'];
      const idx = priorities.indexOf(tower.targeting);
      tower.targeting = priorities[(idx + 1) % priorities.length];
      return;
    }
    if (key === 'i' || key === 'I') {
      tower.inertPriority = !tower.inertPriority;
      return;
    }
  }
}

function handlePausedKey(key: string): void {
  const items = ['RESUME', 'RESTART', 'QUIT TO MENU'];
  if (key === 'ArrowDown' || key === 's' || key === 'S') {
    gs.menuSelection = (gs.menuSelection + 1) % items.length;
  } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
    gs.menuSelection = (gs.menuSelection - 1 + items.length) % items.length;
  } else if (key === 'Enter' || key === ' ') {
    if (gs.menuSelection === 0) {
      gs.state = 'playing';
      gs.paused = false;
    } else if (gs.menuSelection === 1) {
      if (gs.map) startGameOnMap(gs, gs.map);
    } else {
      stopMusic();
      gs = createGameState(null);
    }
  } else if (key === 'Escape') {
    gs.state = 'playing';
    gs.paused = false;
  }
}

function handleEndKey(key: string): void {
  const won = gs.state === 'victory';
  const items = won ? ['PLAY AGAIN', 'MENU'] : ['TRY AGAIN', 'MENU'];
  
  if (key === 'ArrowDown' || key === 's' || key === 'S') {
    gs.menuSelection = (gs.menuSelection + 1) % items.length;
  } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
    gs.menuSelection = (gs.menuSelection - 1 + items.length) % items.length;
  } else if (key === 'Enter' || key === ' ') {
    if (gs.menuSelection === 0) {
      if (gs.map) startGameOnMap(gs, gs.map);
      startMusic();
    } else {
      stopMusic();
      gs = createGameState(null);
      gs.state = 'title';
    }
  }
}

// ============================================================
// STARTUP
// ============================================================
async function init(): Promise<void> {
  try {
    await preloadAudio();
  } catch (e) {
    console.warn('Audio preload failed (expected if offline):', e);
  }
  
  handleResize();
  requestAnimationFrame(gameLoop);
  
  // Unlock audio on first interaction
  canvas.addEventListener('click', () => {}, { once: true });
}

init();
