import { createRoot, createSignal, For, onCleanup, Show } from 'solid-js';
import styles from './QualityMenu.module.css';
import { toast } from '../../utils/toast';
import { chooseQuality, getQualityState, onQualityState } from '../../utils/qualityBridge';
import { isHd, pickTargetHeight, qualityLabel, type ChosenQuality } from '../../utils/quality';

export interface QualityMenuHandle {
  toggle(): void;
  destroy(): void;
}

// Video.js can rebuild its control bar (e.g. when the SPA swaps videos), so
// check now and then that the button is still in it.
const ENSURE_MS = 1000;

const GearIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path
      fill="currentColor"
      d="M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.61-.22l-2.49 1a7.3 7.3 0 0 0-1.69-.98l-.38-2.65A.49.49 0 0 0 14 2h-4a.49.49 0 0 0-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1a.5.5 0 0 0-.61.22l-2 3.46a.49.49 0 0 0 .12.64l2.11 1.65c-.04.32-.07.65-.07.98s.03.66.07.98l-2.11 1.65a.5.5 0 0 0-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46a.5.5 0 0 0-.12-.64l-2.11-1.65zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"
    />
  </svg>
);

const QualityMenuToggle = (props: { open: boolean; hd: boolean; onToggle: () => void }) => (
  <button
    type="button"
    class={`vjs-control vjs-button ${styles.button}`}
    title="Quality (q)"
    aria-label="Quality"
    aria-haspopup="menu"
    aria-expanded={props.open}
    // Keep focus where it is, so pressing the button while the menu is
    // open closes it rather than blurring the menu and reopening it.
    on:mousedown={(e) => e.preventDefault()}
    on:click={(e) => {
      e.stopPropagation();
      props.onToggle();
    }}
  >
    <GearIcon />
    <Show when={props.hd}>
      <span class={styles.badge}>HD</span>
    </Show>
  </button>
);

const QualityMenuPanel = (props: {
  open: boolean;
  options: ChosenQuality[];
  checked: ChosenQuality | null;
  noOtherQualities: boolean;
  note: (value: ChosenQuality) => string;
  onChoose: (value: ChosenQuality) => void;
  onFocusOut: (e: FocusEvent) => void;
}) => (
  <div
    class={styles.menu}
    role="menu"
    aria-label="Quality"
    hidden={!props.open}
    on:focusout={props.onFocusOut}
    // Keep clicks from reaching Video.js, which would toggle play.
    on:click={(e) => e.stopPropagation()}
  >
    <div class={styles.title}>Quality</div>
    <For each={props.options}>
      {(value) => (
        <button
          type="button"
          class={styles.item}
          role="menuitemradio"
          tabIndex={-1}
          aria-checked={value === props.checked}
          on:click={() => props.onChoose(value)}
        >
          <span>{qualityLabel(value)}</span>
          <Show when={props.note(value)}>
            <span class={styles.note}>{props.note(value)}</span>
          </Show>
        </button>
      )}
    </For>
    <Show when={props.noOtherQualities}>
      <div class={styles.empty}>No other qualities yet</div>
    </Show>
  </div>
);

export function mountQualityMenu(getContainer: () => HTMLElement | null): QualityMenuHandle {
  return createRoot((dispose) => {
    const [state, setState] = createSignal(getQualityState());
    const [open, setOpen] = createSignal(false);
    onCleanup(onQualityState(setState));

    const target = () => pickTargetHeight(state().heights, state().chosen);
    const checked = (): ChosenQuality | null => {
      const c = state().chosen;
      return typeof c === 'number' ? target() : c;
    };
    const badgeHeight = () => target() ?? state().selectedHeight;
    const options = (): ChosenQuality[] => ['auto', 'highest', ...state().heights];
    const note = (value: ChosenQuality): string => {
      const { heights, selectedHeight } = state();
      const videoHeight = value === 'auto' ? selectedHeight : value === 'highest' ? (heights[0] ?? null) : null;
      if (videoHeight !== null) return `${videoHeight}p`;
      return typeof value === 'number' && isHd(value) ? 'HD' : '';
    };

    const items = () => Array.from(qualityPanel.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));

    const show = () => {
      const container = getContainer();
      if (!container) return;
      if (qualityPanel.parentElement !== container) container.append(qualityPanel);
      setOpen(true);
      (items().find((i) => i.getAttribute('aria-checked') === 'true') ?? items()[0])?.focus();
    };

    const hide = () => {
      setOpen(false);
      // Hand the keyboard back to the player so the other shortcuts work.
      const active = document.activeElement;
      if (active instanceof HTMLElement && qualityPanel.contains(active)) active.blur();
    };

    const toggle = () => (open() ? hide() : show());

    const choose = (value: ChosenQuality) => {
      hide();
      chooseQuality(value);
      toast(`📺 Quality: ${qualityLabel(value)}`);
    };

    const onKeydown = (e: KeyboardEvent) => {
      if (!open() || !qualityPanel.contains(e.target as Node)) return;
      // Everything typed in the menu stays in the menu, so Video.js's own
      // hotkeys and the page's don't fire as well.
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLButtonElement);
      const moves: Record<string, number> = {
        ArrowDown: (i + 1) % list.length,
        ArrowUp: (i - 1 + list.length) % list.length,
        Home: 0,
        End: list.length - 1,
      };
      if (e.key in moves) list[moves[e.key]]?.focus();
      else if (e.key === 'Escape' || e.key.toLowerCase() === 'q') hide();
      // Clicked by hand: the page cancels Space (play/pause) before the button
      // would see it.
      else if (e.key === 'Enter' || e.key === ' ') list[i]?.click();
      else return;
      e.preventDefault();
    };

    // On window, in the capture phase: the page has its own keydown listener
    // on document (arrows, Space) that cancels and swallows the keys before
    // they could reach the panel. Window capture runs ahead of it.
    window.addEventListener('keydown', onKeydown, true);
    onCleanup(() => window.removeEventListener('keydown', onKeydown, true));

    // A click on the video that dismisses the menu shouldn't also play or
    // pause it. Pointerdown comes before the focus change that closes the
    // menu, so it can still see that the menu was open.
    let swallowClick = false;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      swallowClick =
        open() && !qualityPanel.contains(t) && !qualityToggle.contains(t) && !!getContainer()?.contains(t);
    };
    const onClick = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', onClick, true);
    onCleanup(() => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', onClick, true);
    });

    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && (qualityPanel.contains(next) || qualityToggle.contains(next))) return;
      setOpen(false);
    };

    const qualityToggle = (
      <QualityMenuToggle open={open()} hd={isHd(badgeHeight())} onToggle={toggle} />
    ) as HTMLButtonElement;

    const qualityPanel = (
      <QualityMenuPanel
        open={open()}
        options={options()}
        checked={checked()}
        noOtherQualities={state().heights.length === 0}
        note={note}
        onChoose={choose}
        onFocusOut={onFocusOut}
      />
    ) as HTMLDivElement;

    const ensureButton = () => {
      const bar = getContainer()?.querySelector('.vjs-control-bar');
      if (!bar || bar.contains(qualityToggle)) return;
      // Sit just left of fullscreen, where players usually keep settings.
      bar.insertBefore(qualityToggle, bar.querySelector('.vjs-fullscreen-control'));
    };
    ensureButton();
    const timer = setInterval(ensureButton, ENSURE_MS);

    return {
      toggle,
      destroy() {
        clearInterval(timer);
        qualityToggle.remove();
        qualityPanel.remove();
        dispose();
      },
    };
  });
}
