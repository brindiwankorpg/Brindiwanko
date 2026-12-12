/**
 * @file Unified input layer.
 *
 * Keyboard, mouse and touch all produce the same abstract actions, so the rest
 * of the engine never needs to know which device is used:
 * - a held direction (`dir4()`: 2, 4, 6, 8 or 0), the most recent one winning;
 * - edge-triggered buttons: `action`, `cancel`, `menu`, `up`, `down`, `left`,
 *   `right` (the last four for navigating windows), read with `consume()`.
 *
 * Keyboard mapping: arrows or the physical W/A/S/D keys (Z/Q/S/D on AZERTY)
 * move; Enter, Space or the physical Z key (QWERTY) confirm; Escape or X cancel.
 * Movement uses physical key codes so both layouts work without settings.
 *
 * While a number is asked (`numberEntry`), the digit keys and Backspace are read
 * with `takeTyped()`; the numpad then types digits instead of moving.
 */
import type { Direction } from '../../shared/settings.js';

/** Abstract buttons. */
export type Button = 'action' | 'cancel' | 'menu' | 'up' | 'down' | 'left' | 'right';

const MOVE_CODES: Record<string, Direction> = {
  ArrowUp: 8, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 6,
  KeyW: 8, KeyS: 2, KeyA: 4, KeyD: 6,
  Numpad8: 8, Numpad2: 2, Numpad4: 4, Numpad6: 6,
};
const ACTION_CODES = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ']);
const CANCEL_CODES = new Set(['Escape', 'KeyX', 'Numpad0']);
const NAV_BUTTON: Record<Direction, Button> = { 8: 'up', 2: 'down', 4: 'left', 6: 'right' };

/**
 * Digit typed by a key, or `null`. The numpad gives digits with Num Lock on only (arrows otherwise); the top
 * row gives them without Shift too, where the layout prints other characters (AZERTY).
 */
function digitOf(e: KeyboardEvent): number | null {
  const digit = /^\d$/.exec(e.key)?.[0] ?? /^Digit(\d)$/.exec(e.code)?.[1];
  return digit === undefined ? null : Number(digit);
}

/** Collects input from every device. */
export class Input {
  private readonly heldKeys: Direction[] = [];
  private readonly pressed = new Set<Button>();
  private readonly heldButtons = new Set<Button>();
  /** Direction from the virtual joystick (0 when idle). */
  touchDirection: Direction | 0 = 0;
  /**
   * Direction key pressed since the last frame. A very short tap can be released
   * before the next update runs; remembering it for one frame makes it count.
   */
  private tapped: Direction | 0 = 0;
  /** A number is asked: digits are typed (see `takeTyped()`) instead of moving (numpad). */
  numberEntry = false;
  /** Digits typed since the last frame, `null` standing for Backspace. */
  private typed: (number | null)[] = [];
  /** When `true`, keys are ignored (typing in a text field). */
  private suspended = false;
  /** Removes the window listeners once the game is over. */
  private readonly listening = new AbortController();

  constructor() {
    const { signal } = this.listening;
    window.addEventListener('keydown', (e) => this.onKeyDown(e), { signal });
    window.addEventListener('keyup', (e) => this.onKeyUp(e), { signal });
    window.addEventListener('blur', () => this.clear(), { signal });
  }

  /**
   * Stops listening to the keyboard. Left behind, the listeners kept cancelling Enter and Space on the page shown
   * after a kick or a lost connection, so its "Back to character selection" link could not be followed from the keyboard.
   */
  destroy(): void {
    this.listening.abort();
    this.clear();
  }

  private isTyping(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.suspended || this.isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.numberEntry) {
      const digit = digitOf(e);
      if (digit !== null || e.code === 'Backspace') {
        // Only Backspace repeats: a digit key held a little long must not fill every box.
        if (digit === null || !e.repeat) this.typed.push(digit);
        e.preventDefault();
        return;
      }
    }
    const d = MOVE_CODES[e.code];
    if (d) {
      if (!e.repeat) {
        const i = this.heldKeys.indexOf(d);
        if (i >= 0) this.heldKeys.splice(i, 1);
        this.heldKeys.push(d);
        this.tapped = d;
      }
      this.press(NAV_BUTTON[d], e.repeat);
      e.preventDefault();
    } else if (ACTION_CODES.has(e.code)) {
      if (!e.repeat) this.press('action');
      this.heldButtons.add('action');
      e.preventDefault();
    } else if (CANCEL_CODES.has(e.code)) {
      if (!e.repeat) {
        this.press('cancel');
        this.press('menu');
      }
      e.preventDefault();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    const d = MOVE_CODES[e.code];
    if (d) {
      const i = this.heldKeys.indexOf(d);
      if (i >= 0) this.heldKeys.splice(i, 1);
    }
    if (ACTION_CODES.has(e.code)) this.heldButtons.delete('action');
  }

  /**
   * Registers a button press (from any device).
   * @param button - Button.
   * @param repeat - Key auto-repeat (only navigation buttons repeat).
   */
  press(button: Button, repeat = false): void {
    if (repeat && button !== 'up' && button !== 'down' && button !== 'left' && button !== 'right') return;
    this.pressed.add(button);
  }

  /** Marks a button as held or released (touch buttons). */
  hold(button: Button, down: boolean): void {
    if (down) this.heldButtons.add(button);
    else this.heldButtons.delete(button);
  }

  /** Tells whether a button is currently held. */
  isHeld(button: Button): boolean {
    return this.heldButtons.has(button);
  }

  /** Returns and clears a pending button press. */
  consume(button: Button): boolean {
    const had = this.pressed.has(button);
    this.pressed.delete(button);
    return had;
  }

  /** Returns and clears the digits typed while a number is asked, in order (`null`: Backspace). */
  takeTyped(): (number | null)[] {
    const typed = this.typed;
    this.typed = [];
    return typed;
  }

  /** Drops pending presses (called once per frame after the UI and the map had their turn). */
  endFrame(): void {
    this.pressed.clear();
    this.typed = [];
    this.tapped = 0;
  }

  /** Current held direction, keyboard first then joystick. */
  dir4(): Direction | 0 {
    return this.heldKeys.at(-1) ?? (this.touchDirection || this.tapped);
  }

  /** Releases everything (window lost focus, window opened...). */
  clear(): void {
    this.heldKeys.length = 0;
    this.pressed.clear();
    this.typed = [];
    this.heldButtons.clear();
    this.touchDirection = 0;
    this.tapped = 0;
  }

  /** Ignores the keyboard while a text field is focused elsewhere (chat). */
  setSuspended(value: boolean): void {
    this.suspended = value;
    if (value) this.clear();
  }
}
