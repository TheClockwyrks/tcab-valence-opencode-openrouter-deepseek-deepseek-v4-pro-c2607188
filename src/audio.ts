// VALENCE - audio manager

const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
let masterGain: GainNode;
let isMuted = false;
let musicSource: AudioBufferSourceNode | null = null;
let musicBuffer: AudioBuffer | null = null;
const sfxCache: Map<string, AudioBuffer> = new Map();

async function initAudio(): Promise<void> {
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 1;
  masterGain.connect(audioCtx.destination);
}

async function loadSound(name: string): Promise<AudioBuffer> {
  if (sfxCache.has(name)) return sfxCache.get(name)!;
  
  const resp = await fetch(new URL(`../assets/audio/${name}.wav`, import.meta.url).href);
  const buffer = await audioCtx.decodeAudioData(await resp.arrayBuffer());
  sfxCache.set(name, buffer);
  return buffer;
}

export async function preloadAudio(): Promise<void> {
  await initAudio();
  const names = ['shot_strip','bond_snap','nuclear_crack','neutralize_chime','build_place','leak_alarm','reveal_blip'];
  await Promise.all(names.map(n => loadSound(n)));
  
  // Load music
  const resp = await fetch(new URL(`../assets/audio/music_bed.wav`, import.meta.url).href);
  musicBuffer = await audioCtx.decodeAudioData(await resp.arrayBuffer());
}

function resumeCtx() {
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

export function playSfx(name: string): void {
  if (isMuted) return;
  resumeCtx();
  const buf = sfxCache.get(name);
  if (!buf) return;
  
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  
  const gain = audioCtx.createGain();
  gain.gain.value = name === 'leak_alarm' ? 0.6 : 0.35;
  
  src.connect(gain);
  gain.connect(masterGain);
  src.start(audioCtx.currentTime);
}

export function startMusic(): void {
  if (isMuted) return;
  resumeCtx();
  if (!musicBuffer) return;
  
  stopMusic();
  musicSource = audioCtx.createBufferSource();
  musicSource.buffer = musicBuffer;
  musicSource.loop = true;
  
  const gain = audioCtx.createGain();
  gain.gain.value = 0.25;
  
  musicSource.connect(gain);
  gain.connect(masterGain);
  musicSource.start(audioCtx.currentTime);
}

export function stopMusic(): void {
  if (musicSource) {
    try { musicSource.stop(); } catch(e) {}
    musicSource = null;
  }
}

export function toggleMute(): boolean {
  isMuted = !isMuted;
  if (isMuted) {
    masterGain.gain.value = 0;
  } else {
    masterGain.gain.value = 1;
    if (musicSource) startMusic();
  }
  return isMuted;
}

export function getMuted(): boolean { return isMuted; }
