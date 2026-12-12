/**
 * @file Regression tests of the issues opened on 1.0.0-rc.1: the number input of events ignored the digits
 * typed on the keyboard (#2), and the development log held whole e-mails, password reset links included (#5).
 */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Input } from '../client/engine/input.js';
import type { MessagePayload } from '../shared/protocol.js';
import { createMailer } from '../server/mail.js';

/** Sets a global for the length of a test. */
function stub(t: TestContext, name: 'window' | 'document', value: unknown): void {
  const before = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => (before ? Object.defineProperty(globalThis, name, before) : Reflect.deleteProperty(globalThis, name)));
}

/** Keyboard of a game: presses a key (`repeat`: held down) and tells whether the game kept it from the page. */
function keyboard(t: TestContext) {
  const win = new EventTarget();
  stub(t, 'window', win);
  const input = new Input();
  t.after(() => input.destroy());
  const press = (code: string, key = code, repeat = false): boolean => {
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code, key, repeat, ctrlKey: false, metaKey: false, altKey: false });
    win.dispatchEvent(e);
    return e.defaultPrevented;
  };
  return { input, press };
}

test('the digit keys are typed while a number is asked only, the numpad included (#2)', (t) => {
  const { input, press } = keyboard(t);

  // In game: the top row is left to the action bar, the numpad moves, its 0 cancels.
  assert.equal(press('Digit4', '4'), false);
  press('Numpad8', '8');
  press('Numpad0', '0');
  assert.deepEqual(input.takeTyped(), []);
  assert.equal(input.dir4(), 8);
  assert.ok(input.consume('up') && input.consume('cancel'));
  input.clear();

  input.numberEntry = true;
  assert.equal(press('Digit4', '4'), true);
  press('Digit2', 'é'); // AZERTY, without Shift.
  press('Numpad8', '8');
  press('Numpad0', '0');
  press('Digit7', '7', true); // Held down: typed once, when it was pressed.
  press('Backspace', 'Backspace');
  press('Backspace', 'Backspace', true);
  assert.deepEqual(input.takeTyped(), [4, 2, 8, 0, null, null]);
  assert.deepEqual(input.takeTyped(), [], 'read once');
  assert.equal(input.dir4(), 0, 'the numpad does not move');
  assert.ok(!input.consume('up') && !input.consume('cancel'));

  // Without Num Lock the numpad keeps its arrows, and the other keys their use.
  press('Numpad8', 'ArrowUp');
  press('Enter', 'Enter');
  assert.deepEqual(input.takeTyped(), []);
  assert.ok(input.consume('up') && input.consume('action'));

  press('Digit5', '5');
  input.endFrame();
  assert.deepEqual(input.takeTyped(), [], 'a digit nobody read does not wait for the next question');
});

test('a number asked by an event is typed on the keyboard, erased with Backspace and confirmed with Enter (#2)', async (t) => {
  class Node extends EventTarget {
    className = '';
    textContent = '';
    dataset: Record<string, string> = {};
    children: Node[] = [];
    readonly classList = { add() {}, remove() {}, toggle() {} };
    setAttribute(): void {}
    append(...nodes: Node[]): void { this.children.push(...nodes); }
    replaceChildren(...nodes: Node[]): void { this.children = nodes; }
    querySelectorAll(): Node[] { return []; }
  }
  stub(t, 'document', { createElement: () => new Node(), createTextNode: () => new Node(), getElementById: () => null, querySelector: () => null, documentElement: {} });
  const { input, press } = keyboard(t);
  const { MessageWindow } = await import('../client/ui/message.js');
  const sounds: string[] = [];
  const message = new MessageWindow(new Node() as unknown as HTMLElement, { play: (name: string) => void sounds.push(name) } as never);
  /** One frame of the game. */
  const frame = () => {
    message.update(input);
    input.numberEntry = message.asksNumber;
    input.endFrame();
  };
  const type = (...digits: number[]) => digits.forEach((d) => press(`Digit${d}`, String(d)));
  const ask = (payload: Partial<MessagePayload>) => {
    const answer = message.show({ faceName: '', faceIndex: 0, background: 0, position: 2, speaker: '', text: '', ...payload }, null);
    frame();
    return answer;
  };

  let answer = ask({ numberDigits: 3 });
  assert.equal(message.asksNumber, true);
  type(4, 2);
  frame();
  press('Enter');
  frame();
  assert.equal(await answer, 42, 'digits enter from the right');
  assert.equal(message.asksNumber, false);
  assert.equal(input.numberEntry, false, 'the keys get their usual role back');

  // Every box taken: one more digit is refused, until one is erased. Keys of the same frame keep their order.
  answer = ask({ numberDigits: 2 });
  type(1, 2);
  frame();
  sounds.length = 0;
  type(3);
  frame();
  assert.deepEqual(sounds, ['buzzer']);
  press('Backspace');
  type(5);
  press('Enter');
  frame();
  assert.equal(await answer, 15);

  // The arrows still change the digit under the cursor: the last one after a digit was typed.
  answer = ask({ numberDigits: 2 });
  press('ArrowLeft');
  frame();
  type(7);
  frame();
  press('ArrowUp');
  frame();
  press('Enter');
  frame();
  assert.equal(await answer, 8);

  // Choices are not a number: the digits are not read.
  answer = ask({ choices: ['Yes', 'No'] });
  assert.equal(message.asksNumber, false);
  press('Enter');
  frame();
  assert.equal(await answer, 0);
});

test('without a mail server, the development log holds neither the links nor the addresses of the e-mails (#5)', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'log', (line: string) => void lines.push(line));
  const reset = { to: 'alice@example.com', subject: 'Choose a new password', text: 'Hello Alice,\n\nhttp://localhost:3000/reset?token=secret-token' };
  const notice = { to: 'bob@example.com', subject: 'Address changed', text: 'Hello Bob' };

  const dev = createMailer({ smtpUrl: undefined, mailFrom: undefined, mailLogContent: false, production: false });
  assert.equal(dev.enabled, true);
  await dev.send(reset);
  await dev.send(notice);
  assert.match(lines[0]!, /to a\*\*\*@example\.com, "Choose a new password", with a link \(set MAIL_LOG_CONTENT=1/);
  assert.doesNotMatch(lines[0]!, /alice|secret-token/i);
  assert.match(lines[1]!, /to b\*\*\*@example\.com, "Address changed" \(set/, 'no link announced when there is none');

  // Asked for explicitly: the whole message, to follow its link.
  await createMailer({ smtpUrl: undefined, mailFrom: undefined, mailLogContent: true, production: false }).send(reset);
  assert.match(lines[2]!, /alice@example\.com[^]*secret-token/);

  // In production nothing is written, whatever the option.
  const prod = createMailer({ smtpUrl: undefined, mailFrom: undefined, mailLogContent: true, production: true });
  assert.equal(prod.enabled, false);
  await assert.rejects(prod.send(reset));
  assert.equal(lines.length, 3);
});
