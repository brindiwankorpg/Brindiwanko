/**
 * @file Regression tests for the bugs found during the Debug ROOM browser campaign:
 * - Page switch during an Action dialogue must keep the new page's direction instead
 *   of restoring the old page's pre-talk facing in `finally`.
 * - Inserting a compound command block (`If`, `Loop`, `ShowChoices`) places the cursor
 *   inside the first inner branch slot instead of after `: End`.
 * - `ControlSwitches` / `ControlVariables` keep the range end synced when changing the
 *   starting id in single-entry mode or moving past the end.
 * - `ShowChoices` cancel list covers all 6 choices, `SetRespawn` hides cell inputs in
 *   "current position" mode, `GetLocationInfo` / pictures / page conditions have clear
 *   distinct labels, and locked maps allow inspecting existing events read-only.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { choicesBlock, ifBlock, loopBlock } from '../shared/command-blocks.js';
import { Cmd, Trigger, createPage, type EventCommand, type EventView, type GameEvent } from '../shared/events.js';
import { lookup, type Dictionary } from '../shared/i18n.js';
import type { ClientToServerEvents, EventUpdate, ServerToClientEvents } from '../shared/protocol.js';
import { syncRangeEnd } from '../client/editor/command-specs.js';
import { insertedSelection } from '../client/editor/event-editor.js';
import { DEMO_MAPS } from '../server/db/demo-map.js';
import { PATHS } from '../server/paths.js';
import { startTestServer, TestClient, type TestServer } from './helpers/server.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(check: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout');
    await wait(10);
  }
}

let server: TestServer;
before(async () => {
  server = await startTestServer();
});
after(async () => {
  await server.close();
});

async function enterPlayer(name: string) {
  const client = new TestClient(server.url);
  await client.post('/register', {
    _csrf: await client.csrf('/register'),
    username: name,
    email: `${name.toLowerCase()}@example.com`,
    password: 'secret password',
    passwordConfirm: 'secret password',
  });
  await client.post('/characters', { _csrf: await client.csrf('/characters/new'), name, classId: '1' });
  const id = server.ctx.social.findByName(name)!.id;
  await client.post(`/characters/${id}/play`, { _csrf: await client.csrf('/characters') });
  const socket: ClientSocket = connect(server.url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie: client.cookieHeader() } });
  const updates: EventUpdate[] = [];
  const changes: EventView[] = [];
  socket.on('eventUpdate', (u) => updates.push(u));
  socket.on('eventsChanged', ({ views }) => changes.push(...views));
  await new Promise<void>((resolve, reject) => {
    socket.on('enterWorld', () => resolve());
    socket.on('connect_error', reject);
  });
  const session = server.ctx.world.player(id)!;
  return { client, socket, session, updates, changes };
}

test('switching page mid-dialogue preserves the new page direction instead of restoring prelock', async () => {
  const world = server.ctx.world;
  const runtime = world.mapRuntime(DEMO_MAPS.village)!;
  const eventId = runtime.map.events.length;

  const page1 = createPage();
  page1.image.characterName = 'People1';
  page1.image.direction = 2; // Down
  page1.directionFix = false;
  page1.trigger = Trigger.Action;
  page1.list = [
    { code: Cmd.ShowText, indent: 0, parameters: ['', 0, 0, 2, ''] },
    { code: Cmd.TextLine, indent: 0, parameters: ['Choose page:'] },
    { code: Cmd.ShowChoices, indent: 0, parameters: [['Page 2', 'Page 3'], 1, 0, 2, 0] },
    { code: Cmd.When, indent: 0, parameters: [0, 'Page 2'] },
    { code: Cmd.ControlSelfSwitch, indent: 1, parameters: ['A', 0] },
    { code: Cmd.End, indent: 1, parameters: [] },
    { code: Cmd.When, indent: 0, parameters: [1, 'Page 3'] },
    { code: Cmd.ControlSwitches, indent: 1, parameters: [20, 20, 0] },
    { code: Cmd.ControlVariables, indent: 1, parameters: [20, 20, 0, 0, 10] },
    { code: Cmd.End, indent: 1, parameters: [] },
    { code: Cmd.ChoicesEnd, indent: 0, parameters: [] },
    { code: Cmd.End, indent: 0, parameters: [] },
  ];

  const page2 = createPage();
  page2.conditions.selfSwitchValid = true;
  page2.conditions.selfSwitchCh = 'A';
  page2.image.characterName = 'People1';
  page2.image.characterIndex = 3;
  page2.image.direction = 4; // Left
  page2.directionFix = true;
  page2.stepAnime = true;
  page2.trigger = Trigger.Action;
  page2.list = [
    { code: Cmd.ControlSelfSwitch, indent: 0, parameters: ['A', 1] },
    { code: Cmd.End, indent: 0, parameters: [] },
  ];

  const page3 = createPage();
  page3.conditions.switch1Valid = true;
  page3.conditions.switch1Id = 20;
  page3.conditions.variableValid = true;
  page3.conditions.variableId = 20;
  page3.conditions.variableValue = 10;
  page3.image.characterName = 'People1';
  page3.image.characterIndex = 4;
  page3.image.direction = 8; // Up
  page3.image.pattern = 2;
  page3.directionFix = false;
  page3.trigger = Trigger.Action;
  page3.list = [{ code: Cmd.End, indent: 0, parameters: [] }];

  const ev: GameEvent = { id: eventId, name: 'PageTurnTest', note: '', x: 18, y: 14, pages: [page1, page2, page3] };
  runtime.map.events.push(ev);

  const player = await enterPlayer('PageTester');
  let nextChoice = 0;
  player.socket.on('showMessage', (_payload, ack) => ack(nextChoice));
  try {
    assert.ok(world.transfer(player.session, DEMO_MAPS.village, 18, 15, 8));
    await wait(50);
    const inst = player.session.events.get(eventId)!;
    assert.equal(inst.pageIndex, 0);
    assert.equal(inst.direction, 2);

    // Trigger Page 1 -> Page 2 via ShowText + ShowChoices + self switch A (talking from below).
    nextChoice = 0;
    player.updates.length = 0;
    player.changes.length = 0;
    player.socket.emit('action');
    await until(() => inst.pageIndex === 1 && !player.session.busy);
    await wait(50);

    assert.equal(inst.direction, 4, 'server keeps Page 2 direction (Left)');
    assert.equal(inst.directionFix, true, 'server keeps Page 2 directionFix');
    assert.equal(
      player.updates.filter((u) => u.id === eventId && u.direction === 2).length,
      0,
      'no trailing eventUpdate clobbers Page 2 direction back to Down',
    );
    assert.equal(player.changes.filter((v) => v.id === eventId).at(-1)?.image.direction, 4, 'client receives Left direction');

    // Reset Page 2 -> Page 1, then trigger Page 1 -> Page 3 via choice 1 (switch #20 + variable #20 = 10).
    player.socket.emit('action');
    await until(() => inst.pageIndex === 0 && !player.session.busy);
    await wait(50);
    assert.equal(inst.direction, 2, 'reset back to Page 1 faces Down');

    nextChoice = 1;
    player.updates.length = 0;
    player.changes.length = 0;
    player.socket.emit('action');
    await until(() => inst.pageIndex === 2 && !player.session.busy);
    await wait(50);

    assert.equal(inst.direction, 8, 'server keeps Page 3 direction (Up)');
    assert.equal(
      player.updates.filter((u) => u.id === eventId && u.direction !== 8).length,
      0,
      'no trailing eventUpdate clobbers Page 3 direction',
    );
    assert.equal(player.changes.filter((v) => v.id === eventId).at(-1)?.image.direction, 8, 'client receives Up direction');

    // Talking to Page 3 from the right (without switching pages) still turns and restores prelock (Up = 8).
    assert.ok(world.transfer(player.session, DEMO_MAPS.village, 19, 14, 4));
    await wait(50);
    const instAfter = player.session.events.get(eventId)!;
    assert.equal(instAfter.pageIndex, 2);
    assert.equal(instAfter.direction, 8);
    player.updates.length = 0;
    player.socket.emit('action');
    await until(() => player.updates.some((u) => u.id === eventId && u.direction === 8) && !player.session.busy);
    assert.equal(instAfter.direction, 8, 'non-page-switching dialogue still restores prelock direction');
  } finally {
    player.socket.close();
    runtime.map.events.pop();
  }
});

test('insertedSelection lands inside compound blocks and after simple commands', () => {
  const ifCmds = ifBlock([0, 1, 0], true);
  assert.equal(insertedSelection(3, ifCmds), 4, 'If lands on the inner empty row');
  const loopCmds = loopBlock();
  assert.equal(insertedSelection(2, loopCmds), 3, 'Loop lands on the inner empty row');
  const choiceCmds = choicesBlock([['A', 'B'], -2, 0, 2, 0]);
  assert.equal(insertedSelection(1, choiceCmds), 3, 'ShowChoices lands on the first branch empty row');
  const simple: EventCommand[] = [{ code: Cmd.Wait, indent: 0, parameters: [60] }];
  assert.equal(insertedSelection(5, simple), 6, 'simple command keeps cursor right after it');
});

test('syncRangeEnd aligns range end for single-entry edits and prevents inverted ranges', () => {
  const listeners: (() => void)[] = [];
  const makeSelect = (value: string) =>
    ({
      value,
      addEventListener: (_event: string, fn: () => void) => listeners.push(fn),
    }) as unknown as HTMLSelectElement;

  const from = makeSelect('1');
  const to = makeSelect('1');
  syncRangeEnd(from, to);

  // Single-entry mode: moving from 1 -> 21 moves to -> 21.
  from.value = '21';
  listeners[0]!();
  assert.equal(to.value, '21');

  // Explicit range: user widens to -> 25, moving from 21 -> 23 preserves 25.
  to.value = '25';
  from.value = '23';
  listeners[0]!();
  assert.equal(to.value, '25');

  // Moving from past to (23 -> 28) clamps to -> 28 instead of showing 28..25.
  from.value = '28';
  listeners[0]!();
  assert.equal(to.value, '28');
});

test('editor regression fixes: locales, 6 cancel choices, SetRespawn sync, and read-only event view', () => {
  for (const locale of ['en', 'fr'] as const) {
    const dict = JSON.parse(readFileSync(join(PATHS.locales, `${locale}.json`), 'utf8')) as Dictionary;
    for (const key of ['ev.field.switch_1', 'ev.field.switch_2', 'ev.field.cell_from_variables', 'ev.field.position_from_variables', 'ev.ko_short']) {
      assert.ok(lookup(dict, key), `${locale}.json defines ${key}`);
    }
  }
  const specs = readFileSync(join(PATHS.root, 'client', 'editor', 'command-specs.ts'), 'utf8');
  assert.match(specs, /length:\s*6[\s\S]*ev\.cancel\.choice/, 'ShowChoices cancel offers choices 1..6');
  assert.match(specs, /MmoCmd\.SetRespawn[\s\S]*cell\.classList\.toggle\('hidden',\s*mode\.value !== '1'\)/, 'SetRespawn hides cell fields when using current position');
  const editor = readFileSync(join(PATHS.root, 'client', 'editor', 'editor.ts'), 'utf8');
  assert.match(editor, /if\s*\(this\.readOnly\)[\s\S]*openEventEditor\(look,\s*x,\s*y,\s*existing,\s*\(\)\s*=>\s*undefined,\s*true,\s*true\)/, 'locked maps open existing events in read-only mode');
});
