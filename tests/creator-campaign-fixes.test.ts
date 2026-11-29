/**
 * @file Regression tests of the anomalies found by the full "creator then player" campaign run in a browser
 * on a new database (2026-11-29): the language selector of a page shown after a refused form, which led to a
 * "page does not exist" (404), and in the resource manager the folder named by its technical identifier after
 * an upload and the "?×?" size shown for every sound; then, in the map properties, the music and ambience
 * lists squeezed by their "Listen" button until the chosen name was cut. Also the names and settings of the
 * System tab, which the players already in game kept seeing until they reloaded their page. Also the dialogs
 * of the game (report, discard, announcement), shown in a corner without a backdrop to anyone who had not
 * opened the editor; and the owner of an instance, shown on the dashboard as an internal key ("p2"). And the
 * window of a loot roll, which stayed on screen after the roll had ended, its answers doing nothing; and the
 * character sheet, too narrow for its two columns once points are to be spent: the right "+" buttons were cut off.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { resourceMeta, uploadedLine } from '../client/editor/resources-dialog.js';
import { setLocale } from '../client/i18n.js';
import type { ClientToServerEvents, ServerToClientEvents, SystemPayload } from '../shared/protocol.js';
import { RESOURCE_KINDS } from '../shared/resource-formats.js';
import { DEMO_MAPS } from '../server/db/demo-map.js';
import { PATHS } from '../server/paths.js';
import { startTestServer, TestClient, type TestServer } from './helpers/server.js';

let server: TestServer;
before(async () => {
  server = await startTestServer();
});
after(async () => {
  await server.close();
});

/** Registers an account on the test server and returns its browser-like client. */
async function newAccount(name: string): Promise<TestClient> {
  const client = new TestClient(server.url);
  await client.post('/register', { _csrf: await client.csrf('/register'), username: name, email: `${name.toLowerCase()}@example.com`, password: 'secret password', passwordConfirm: 'secret password' });
  return client;
}

/** Page the language selector of an HTML page comes back to. */
function languageTarget(html: string): string {
  const match = /(?:href|action)="\/lang\/en\?next=([^"]*)"/.exec(html);
  assert.ok(match, 'the page has a language selector');
  return decodeURIComponent(match[1]!);
}

test('changing the language of a page shown after a refused form comes back to an existing page', async () => {
  const client = await newAccount('Polyglot');
  await client.post('/characters', { _csrf: await client.csrf('/characters/new'), name: 'Polyglot', classId: '1' });
  const id = server.ctx.characters.listByAccount(server.ctx.accounts.findByUsername('Polyglot')!.id)[0]!.id;
  const csrf = await client.csrf('/account');
  const refused: [string, Record<string, string>, string][] = [
    [`/characters/${id}/delete`, { confirmName: 'somebody else' }, '/characters'],
    ['/characters/999999/play', {}, '/characters'],
    ['/account/password', { current: 'wrong password', password: 'another password', passwordConfirm: 'another password' }, '/account'],
    ['/account/email', { current: 'wrong password', email: 'new@example.com' }, '/account'],
    ['/account/delete', { current: 'wrong password', confirmName: 'Polyglot' }, '/account'],
  ];
  for (const [path, fields, page] of refused) {
    const res = await client.post(path, { _csrf: csrf, ...fields });
    assert.ok(res.status >= 400, `${path} is refused`);
    const target = languageTarget(await res.text());
    assert.equal(target, page, `the language selector of ${path} comes back to ${page}`);
    // What the browser does after the language change: it reads that page.
    assert.equal((await client.request(target)).status, 200, `${target} exists`);
  }
});

test('changing the language during a password reset keeps the link of the e-mail', async () => {
  await newAccount('Forgetful');
  const { token } = server.ctx.auth.createPasswordReset('Forgetful')!;
  const visitor = new TestClient(server.url);
  const csrf = await visitor.csrf(`/reset-password?token=${token}`);
  const res = await visitor.post('/reset-password', { _csrf: csrf, token, password: 'a new password', passwordConfirm: 'not the same one' });
  assert.equal(res.status, 400);
  const target = languageTarget(await res.text());
  const again = await visitor.request(target);
  assert.equal(again.status, 200);
  assert.match(await again.text(), /name="passwordConfirm"/, 'the form is still there, not "this link is no longer valid"');
});

test('changing the language of the page of an expired form leads to an existing page', async () => {
  const client = await newAccount('Sleeper');
  const res = await client.post('/account/password', { _csrf: 'x'.repeat(32), current: 'secret password', password: 'another password', passwordConfirm: 'another password' });
  assert.equal(res.status, 403);
  const target = languageTarget(await res.text());
  assert.equal((await client.request(target)).status, 200, `${target} exists`);
});

/** Runs `action` with the interface of the client in French, outside a browser. */
async function inFrench(action: () => void): Promise<void> {
  const realFetch = globalThis.fetch;
  const realDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.fetch = (async (url: string) => {
    const file = /\/locales\/(\w+)\.json/.exec(url)?.[1];
    return new Response(file ? readFileSync(join(PATHS.locales, `${file}.json`), 'utf8') : '{}');
  }) as typeof fetch;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { querySelector: () => null, documentElement: {} } });
  try {
    await setLocale('fr');
    action();
  } finally {
    globalThis.fetch = realFetch;
    if (realDocument) Object.defineProperty(globalThis, 'document', realDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

test('an uploaded file is announced with the name of its folder, in the language of the creator', async () => {
  await inFrench(() => {
    assert.equal(uploadedLine({ name: 'carillon', kind: 'se', format: 'audio' }), 'carillon → Effets sonores (Audio)');
    assert.equal(uploadedLine({ name: 'Embleme', kind: 'pictures', format: 'image' }), 'Embleme → Images (Image)');
    for (const kind of RESOURCE_KINDS) assert.doesNotMatch(uploadedLine({ name: 'x', kind, format: 'audio' }), /editor\.resources/, `${kind} has a name`);
  });
});

test('the list of files gives the size of an image, and no size for a sound', async () => {
  await inFrench(() => {
    assert.equal(resourceMeta({ width: null, height: null, format: 'audio' }), 'Audio');
    assert.equal(resourceMeta({ width: 480, height: 96, format: 'image' }), '480×96 · Image');
  });
});

test('the list of sounds keeps room for the chosen name: "Listen" goes under it when the column is narrow', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'editor.css'), 'utf8');
  const rule = (selector: string) => new RegExp(`^${selector.replace('.', '\.')} \{([^}]*)\}`, 'm').exec(css)?.[1] ?? '';
  assert.match(rule('.with-listen'), /flex-wrap: wrap/, 'the button may move under the list');
  const basis = /flex: 1 1 (\d+)px/.exec(rule('.with-listen select'))?.[1];
  assert.ok(Number(basis) >= 120, 'the list keeps a readable width');
});

/** Enters the game with a new account and keeps the System settings the server sends afterwards. */
async function enterGame(name: string) {
  const client = await newAccount(name);
  await client.post('/characters', { _csrf: await client.csrf('/characters/new'), name, classId: '1' });
  const id = server.ctx.social.findByName(name)!.id;
  await client.post(`/characters/${id}/play`, { _csrf: await client.csrf('/characters') });
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(server.url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie: client.cookieHeader() } });
  const updates: SystemPayload[] = [];
  socket.on('systemUpdate', (system) => updates.push(system));
  const entered = await new Promise<SystemPayload>((resolve, reject) => {
    socket.on('enterWorld', (payload) => resolve(payload.system));
    socket.on('connect_error', reject);
  });
  return { client, socket, entered, updates, session: server.ctx.world.player(id)! };
}

test('saving the System tab sends the new names and settings to the players already in game', async () => {
  const player = await enterGame('Shopper');
  const account = server.ctx.accounts.findByUsername('Shopper')!;
  server.ctx.accounts.setRole(account.id, 'admin');
  const csrf = await player.client.csrf('/characters');
  assert.notEqual(player.entered.currencyName, 'Crowns');
  const save = await player.client.request('/api/editor/system', {
    method: 'PUT',
    headers: { 'x-csrf-token': csrf, 'content-type': 'application/json' },
    body: JSON.stringify({ system: { currencyName: 'Crowns', bagSize: 60, sellRate: 25, guildCreationCost: 7, terms: { level: 'Rank', hp: 'Life', params: { atk: 'Might' } } } }),
  });
  assert.equal(save.status, 200);
  for (let i = 0; i < 300 && player.updates.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  const update = player.updates.at(-1);
  assert.ok(update, 'the player in game is told');
  assert.deepEqual(
    [update.currencyName, update.bagSize, update.sellRate, update.guildCreationCost, update.level, update.hp, update.params.atk],
    ['Crowns', 60, 25, 7, 'Rank', 'Life', 'Might'],
  );
  player.socket.close();
});

test('the dialogs of the game are centred over a dimmed screen without the style sheet of the editor', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'game.css'), 'utf8');
  const rule = (selector: string) => css.split('\n').find((line) => line.startsWith(`${selector} {`)) ?? '';
  const backdrop = rule('.modal-backdrop.game-dialog-backdrop');
  for (const expected of ['position: fixed', 'inset: 0', 'display: grid', 'place-items: center', 'background:']) assert.ok(backdrop.includes(expected), `the backdrop has ${expected}`);
  assert.match(rule('.game-dialog .modal-title'), /color: var\(--accent\)/, 'the title stands out');
  assert.match(rule('.game-dialog .modal-buttons'), /display: flex/, 'the buttons are laid out');
});

test('the dashboard names the owner of each instance: a character alone, or the party and its leader', async () => {
  const world = server.ctx.world;
  const [leader, friend] = [await enterGame('Captain'), await enterGame('Sailor')];
  server.ctx.accounts.setRole(server.ctx.accounts.findByUsername('Captain')!.id, 'admin');
  for (const p of [leader, friend]) p.session.level = 99;
  world.party.invite(leader.session, friend.session.characterId);
  world.party.respond(friend.session, true);
  for (const p of [leader, friend]) assert.ok(world.transfer(p.session, DEMO_MAPS.dungeon, 12, 19, 8));
  const owners = async () => {
    const res = await leader.client.request('/api/admin/dashboard');
    assert.equal(res.status, 200);
    return ((await res.json()) as { instances: { owner: unknown }[] }).instances.map((i) => i.owner);
  };
  assert.deepEqual(await owners(), [{ party: true, name: 'Captain' }]);

  // The party ends: its instance stays a while, and a player entering alone has one of its own.
  world.party.leave(friend.session);
  assert.ok(world.transfer(friend.session, DEMO_MAPS.village, 20, 17, 2));
  assert.ok(world.transfer(friend.session, DEMO_MAPS.dungeon, 12, 19, 8));
  assert.deepEqual(await owners(), [{ party: true, name: null }, { party: false, name: 'Sailor' }]);
  for (const p of [leader, friend]) p.socket.close();
});

test('the question of a loot roll leaves the screen when the roll is over', async (t) => {
  class Node extends EventTarget {
    className = '';
    textContent = '';
    title = '';
    style = { setProperty() {} };
    children: Node[] = [];
    private readonly attributes = new Map<string, string>();
    readonly classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
    getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
    append(...nodes: Node[]): void { this.children.push(...nodes); }
    replaceChildren(...nodes: Node[]): void { this.children = nodes; }
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => new Node(), querySelector: () => null, documentElement: {} } });
  t.after(() => (before ? Object.defineProperty(globalThis, 'document', before) : Reflect.deleteProperty(globalThis, 'document')));
  const { ChoiceWindow } = await import('../client/ui/social.js');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });

  // Stands in for the window manager of the game: opens and closes, nothing is drawn.
  const open = new Set<unknown>();
  const manager = {
    audio: { play() {} },
    isOpen: (w: unknown) => open.has(w),
    open: (w: InstanceType<typeof ChoiceWindow>) => { open.add(w); w.attach(manager as never); w.onOpen(); },
    close: (w: InstanceType<typeof ChoiceWindow>) => { if (open.delete(w)) w.onClose(); },
  };
  const choice = new ChoiceWindow('choice');
  const title = () => (choice.element as unknown as Node).getAttribute('aria-label');
  const dismissed: string[] = [];
  const ask = (name: string, options: { ttlMs?: number; now?: boolean } = {}) => {
    choice.ask(name, '', [{ label: 'Yes' }], () => dismissed.push(name), options);
    manager.open(choice);
  };

  // A question that arrived meanwhile takes the place of the roll once it is over.
  ask('Loot', { ttlMs: 20_000 });
  ask('Party');
  t.mock.timers.tick(19_999);
  assert.equal(title(), 'Loot', 'still open while the roll lasts');
  t.mock.timers.tick(1);
  t.mock.timers.tick(1);
  assert.equal(title(), 'Party', 'the roll is over: the next question is shown');
  assert.deepEqual(dismissed, [], 'nothing was answered in the place of the player');
  // A question without a time limit waits as long as it takes.
  t.mock.timers.tick(600_000);
  assert.ok(manager.isOpen(choice));
  choice.close();
  assert.deepEqual(dismissed, ['Party']);

  // The time of a roll closed by the player does not close the question asked after it.
  ask('Loot', { ttlMs: 20_000 });
  choice.close();
  ask('Trade');
  t.mock.timers.tick(30_000);
  assert.ok(manager.isOpen(choice), 'the later question stays');
  assert.equal(title(), 'Trade');
  choice.close();

  // Nor does it close a menu the player opened over it; and the roll, over, does not come back after it.
  ask('Loot', { ttlMs: 20_000 });
  ask('Player menu', { now: true });
  t.mock.timers.tick(30_000);
  assert.equal(title(), 'Player menu');
  assert.ok(manager.isOpen(choice));
  choice.close();
  t.mock.timers.tick(1);
  assert.ok(!manager.isOpen(choice), 'nothing is left to show');

  // A roll nobody else interrupts simply leaves the screen.
  ask('Loot', { ttlMs: 20_000 });
  t.mock.timers.tick(20_000);
  assert.ok(!manager.isOpen(choice));
});

test('the character sheet is wide enough for its two columns and their point buttons', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'game.css'), 'utf8');
  const width = /^\.status-window \{ width: min\(94vw, (\d+)px\); \}/m.exec(css)?.[1];
  // Measured in the browser: a column with equipment bonus and both buttons needs 235 px (257 with huge values).
  assert.ok(Number(width) >= 560, `two columns of 257 px, their gap and the margins need 560 px (now ${width})`);
  assert.match(css, /@media \(max-width: 720px\) \{\s*\.status-params \{ grid-template-columns: 1fr; \}/, 'one column on narrow screens');
});
