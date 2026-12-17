// Sets the video player's stream quality. Reports the qualities the video
// offers to the extension and locks the player to the chosen one by disabling
// every other quality level. Injected by utils/qualityBridge.ts into the
// site's own JS world, as the content script can't see the Video.js player.

import {
  pickTargetHeight,
  uniqueHeights,
  QUALITY_MSG_FROM_EXT,
  QUALITY_MSG_FROM_MAIN,
  type ExtToMainMessage,
  type MainToExtMessage,
  type ChosenQuality,
} from './utils/quality';

interface QualityLevel {
  height?: number;
  enabled: boolean;
}

interface QualityLevelList {
  length: number;
  selectedIndex: number;
  [index: number]: QualityLevel;
  on(event: string, fn: () => void): void;
}

interface Player {
  qualityLevels?: () => QualityLevelList;
  isDisposed?: () => boolean;
  el?: () => Element | null;
}

interface VideoJs {
  getPlayers?: () => Record<string, Player | null | undefined>;
}

// The height to lock to, or 'auto' (null)
let chosen: ChosenQuality | null = null;
const hooked = new WeakSet<QualityLevelList>();
const restrictedLists = new WeakSet<QualityLevelList>();
let lastReport = '';
let mainList: QualityLevelList | null = null;

function post(message: MainToExtMessage): void {
  window.postMessage(message, window.location.origin);
}

type QualityPlayer = Player & { qualityLevels: () => QualityLevelList };

function findPlayers(): QualityPlayer[] {
  const players = new Set<Player>();
  for (const el of document.querySelectorAll('.video-js')) {
    const p = (el as HTMLElement & { player?: Player }).player;
    if (p) players.add(p);
  }
  const vjs = (window as unknown as { videojs?: VideoJs }).videojs;
  for (const p of Object.values(vjs?.getPlayers?.() ?? {})) {
    if (p) players.add(p);
  }
  return [...players].filter(
    (p): p is QualityPlayer => typeof p.qualityLevels === 'function' && !p.isDisposed?.(),
  );
}

function levelsOf(q: QualityLevelList): QualityLevel[] {
  return Array.from({ length: q.length }, (_, i) => q[i]).filter(Boolean);
}

function apply(q: QualityLevelList): void {
  if (chosen === null || q.length === 0) return;
  const levels = levelsOf(q);
  const target = pickTargetHeight(levels.map((l) => l.height), chosen);

  if (target === null) {
    if (!restrictedLists.has(q)) return;
    for (const l of levels) if (!l.enabled) l.enabled = true;
    restrictedLists.delete(q);
    return;
  }

  restrictedLists.add(q);
  for (const l of levels) {
    const want = l.height === target;
    if (l.enabled !== want) l.enabled = want;
  }
}

function area(p: Player): number {
  try {
    const r = p.el?.()?.getBoundingClientRect();
    return r ? r.width * r.height : 0;
  } catch {
    return 0;
  }
}

function report(q: QualityLevelList): void {
  if (q !== mainList) return;
  const levels = levelsOf(q);
  const heights = uniqueHeights(levels.map((l) => l.height));
  const selectedHeight = q[q.selectedIndex]?.height ?? null;
  const key = JSON.stringify([heights, selectedHeight]);
  if (key === lastReport) return;
  lastReport = key;
  post({ source: QUALITY_MSG_FROM_MAIN, type: 'levels', heights, selectedHeight });
}

function sync(q: QualityLevelList): void {
  apply(q);
  report(q);
}

function scan(): void {
  const lists: QualityLevelList[] = [];
  let main: QualityLevelList | null = null;
  let mainArea = -1;
  for (const player of findPlayers()) {
    let q: QualityLevelList;
    try {
      q = player.qualityLevels();
    } catch {
      continue; // A half-built or disposed player; try again next scan.
    }
    if (!q) continue;
    lists.push(q);
    const a = area(player);
    if (a > mainArea) {
      main = q;
      mainArea = a;
    }
  }
  if (main !== mainList) {
    mainList = main;
    lastReport = '';
  }

  for (const q of lists) {
    if (!hooked.has(q)) {
      hooked.add(q);
      // Levels arrive late (after the manifest loads) and can be replaced when
      // the SPA swaps videos without a page reload.
      q.on('addqualitylevel', () => sync(q));
      q.on('removequalitylevel', () => sync(q));
      q.on('change', () => report(q));
    }
    sync(q);
  }
}

window.addEventListener('message', (e: MessageEvent) => {
  const data = e.data as ExtToMainMessage | undefined;
  if (data?.source !== QUALITY_MSG_FROM_EXT || data.type !== 'set') return;
  chosen = data.chosen;
  scan();
});

// How often (ms) to rescan for players.
setInterval(scan, 1000);
post({ source: QUALITY_MSG_FROM_MAIN, type: 'ready' });
