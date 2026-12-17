// Content-script side of stream-quality selection. The default quality
// applies to each video as it starts; a menu pick overrides it for that
// video only.

import qualityMainWorldScript from '../qualityMainWorld?script&iife';
import ext from './browser';
import { log } from './logger';
import { getDefaultQuality } from './settings';
import { parseJwMediaId } from './videoMeta';
import { QUALITY_KEY } from '../constants';
import {
  parseDefaultQuality,
  uniqueHeights,
  QUALITY_MSG_FROM_EXT,
  QUALITY_MSG_FROM_MAIN,
  type ChosenQuality,
  type DefaultQuality,
  type ExtToMainMessage,
} from './quality';

export interface QualityState {
  heights: number[];
  selectedHeight: number | null;
  chosen: ChosenQuality;
}

type Listener = (state: QualityState) => void;

let started = false;
let defaultQuality: DefaultQuality = 'auto';
const state: QualityState = { heights: [], selectedHeight: null, chosen: defaultQuality };
const listeners = new Set<Listener>();
let picked: ChosenQuality | null = null;
let videoId: string | null = null;

function post(message: ExtToMainMessage): void {
  window.postMessage(message, window.location.origin);
}

function emit(): void {
  for (const fn of listeners) fn(getQualityState());
}

function chosenQuality(): ChosenQuality {
  return picked ?? defaultQuality;
}

// Recompute the chosen quality, tell the main-world script if it changed, and update the menu.
function update(): void {
  const chosen = chosenQuality();
  if (chosen !== state.chosen) {
    state.chosen = chosen;
    post({ source: QUALITY_MSG_FROM_EXT, type: 'set', chosen });
  }
  emit();
}

export function getQualityState(): QualityState {
  return { ...state, heights: [...state.heights] };
}

export function onQualityState(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function checkVideoChange(): void {
  const id = parseJwMediaId(window.location.href);
  if (id === videoId) return;
  videoId = id;
  picked = null;
}

export function startQualityBridge(): void {
  if (started) return;
  started = true;

  window.addEventListener('message', (e: MessageEvent) => {
    // Anything on the page can post here, so trust only the expected shape
    const data = e.data as Record<string, unknown> | null;
    if (!data || typeof data !== 'object' || data.source !== QUALITY_MSG_FROM_MAIN) return;
    if (data.type === 'ready') {
      post({ source: QUALITY_MSG_FROM_EXT, type: 'set', chosen: state.chosen });
    } else if (data.type === 'levels' && Array.isArray(data.heights)) {
      checkVideoChange();
      state.heights = uniqueHeights(data.heights.map(Number));
      const sel = Number(data.selectedHeight);
      state.selectedHeight = Number.isFinite(sel) && sel > 0 ? sel : null;
      log('quality levels', state.heights, 'selected', state.selectedHeight);
      update();
    }
  });

  window.navigation?.addEventListener('navigatesuccess', () => {
    checkVideoChange();
    update();
  });

  // A new default from the popup applies to the video playing now too,
  // replacing any pick. Use the new value directly: re-reading storage could
  // return an older one.
  ext.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[QUALITY_KEY]) return;
    defaultQuality = parseDefaultQuality(changes[QUALITY_KEY].newValue);
    picked = null;
    update();
  });

  // Don't wait on the main-world script's 'ready' to learn the stored default.
  videoId = parseJwMediaId(window.location.href);
  void getDefaultQuality().then((quality) => {
    defaultQuality = quality;
    update();
  });

  const script = document.createElement('script');
  script.src = ext.runtime.getURL(qualityMainWorldScript);
  script.onload = () => script.remove();
  (document.head ?? document.documentElement).append(script);
}

export function chooseQuality(quality: ChosenQuality): void {
  videoId = parseJwMediaId(window.location.href);
  picked = quality;
  update();
}
