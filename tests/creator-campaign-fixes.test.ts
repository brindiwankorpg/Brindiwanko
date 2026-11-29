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
 * Last, the quests and items edited in the database, whose old names and rewards stayed in the journal and the bag
 * of the players already in game. And the hairstyle thumbnails of the creation page, one step behind: the
 * highlighted face was not the hairstyle of the character. Then, found on a phone: "1 lines" and "1 minutes"
 * in the administration panel, the labels of link buttons stuck to the top of their button, and the pages of
 * graphics widened by the animated sheets of the bosses. Last, the guild creation form and the rank boxes, whose
 * layout was only in the style sheet of the editor, like the dialogs before them. And on a phone, in the editor:
 * resource names cut down to a few letters, folders of the resource manager without their arrow, and the button
 * of the list of entries kept on the database tabs that have none. And on a phone held sideways, the list of
 * entries of the database drawn over the form, and the language selector of the site drawn over "Log out".
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { resourceMeta, uploadedLine } from '../client/editor/resources-dialog.js';
import { setLocale, tCount } from '../client/i18n.js';
import type { ClientToServerEvents, InventoryPayload, ServerToClientEvents, SystemPayload } from '../shared/protocol.js';
import type { QuestJournalPayload } from '../shared/quests.js';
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

test('saving a quest or an item sends the new names and rewards to the players already in game', async () => {
  const player = await enterGame('Reader');
  server.ctx.accounts.setRole(server.ctx.accounts.findByUsername('Reader')!.id, 'admin');
  const csrf = await player.client.csrf('/characters');
  let journal: QuestJournalPayload | undefined;
  let bag: InventoryPayload | undefined;
  player.socket.on('quests', (payload) => (journal = payload));
  player.socket.on('inventory', (payload) => (bag = payload));
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 300 && !done(); i++) await new Promise((r) => setTimeout(r, 10));
  };
  server.ctx.world.changeItems(player.session, 'item', 1, 1);
  assert.ok(server.ctx.world.quests.start(player.session, 1));
  await until(() => !!journal?.quests.length && !!bag?.entries.length);
  const api = async (path: string, body?: unknown) => {
    const res = await player.client.request(`/api/editor${path}`, { method: body ? 'PUT' : 'GET', headers: { 'x-csrf-token': csrf, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    assert.equal(res.status, 200, path);
    return (await res.json()) as { records: Record<string, unknown>[] };
  };
  const record = async (type: string) => (await api(`/db/${type}`)).records.find((r) => r.id === 1)!;

  await api('/db/quest/1', { record: { ...(await record('quest')), name: 'A new title', description: 'A new story.', rewardGold: 777 } });
  await until(() => journal?.quests[0]?.name === 'A new title');
  assert.deepEqual(
    [journal?.quests[0]?.name, journal?.quests[0]?.description, journal?.quests[0]?.rewards.gold],
    ['A new title', 'A new story.', 777],
  );

  await api('/db/item/1', { record: { ...(await record('item')), name: 'Renamed potion', price: 321 } });
  const entry = () => bag?.entries.find((e) => e.kind === 'item' && e.id === 1);
  await until(() => entry()?.name === 'Renamed potion');
  assert.deepEqual([entry()?.name, entry()?.price], ['Renamed potion', 321]);
  player.socket.close();
});

test('the highlighted hairstyle of the creation page is the one of the character, whatever the class', async (t) => {
  class Node {
    className = '';
    title = '';
    width = 0;
    height = 0;
    children: Node[] = [];
    dataset: Record<string, string> = {};
    style = { setProperty() {} };
    private readonly attributes = new Map<string, string>();
    readonly classList = {
      toggle: (name: string, on: boolean) => {
        const names = this.className.split(' ').filter((n) => n && n !== name);
        this.className = (on ? [...names, name] : names).join(' ');
      },
    };
    setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
    getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
    append(...nodes: Node[]): void { this.children.push(...nodes); }
    replaceChildren(...nodes: Node[]): void { this.children = nodes; }
    addEventListener(): void {}
    getContext() { return { putImageData() {}, drawImage() {}, clearRect() {}, imageSmoothingEnabled: false }; }
  }
  // The creation form: two classes with their own default look, and the hairstyle list.
  const look = (outfit: string, hair: string) => ({ body: 'male', skin: 0, hair, hairColor: 1, outfit, outfitColor: 0 });
  const classes = [['1', look('warrior', 'spiky')], ['2', look('mage', 'long')]].map(([value, appearance], i) => ({
    name: 'classId', value: value as string, checked: i === 0, dataset: { appearance: JSON.stringify(appearance), outfit: (appearance as { outfit: string }).outfit },
  }));
  const fields: Record<string, string> = { body: 'male', skin: '0', hairColor: '1', outfitColor: '0' };
  const hair = { name: 'hair', value: 'short', options: ['short', 'spiky', 'long'].map((value) => ({ value, text: value })), dispatchEvent() {} };
  const listeners: ((event: { target: unknown }) => void)[] = [];
  const form = {
    addEventListener: (_type: string, listener: (event: { target: unknown }) => void) => void listeners.push(listener),
    querySelectorAll: () => [],
    querySelector: (selector: string) => (selector.includes(':checked') ? classes.find((c) => c.checked) : null),
    elements: { namedItem: () => hair },
  };
  const thumbs = new Node();
  const byId: Record<string, unknown> = { 'create-form': form, preview: new Node(), 'hair-thumbs': thumbs };
  const stubs: Record<string, unknown> = {
    document: { createElement: () => new Node(), getElementById: (id: string) => byId[id] ?? null, querySelector: () => null },
    window: { setInterval: () => 1, clearInterval() {} },
    ImageData: class { data: Uint8ClampedArray; constructor(w: number, h: number) { this.data = new Uint8ClampedArray(w * h * 4); } },
    FormData: class { get(name: string) { return name === 'hair' ? hair.value : (fields[name] ?? null); } },
  };
  const saved = Object.keys(stubs).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(stubs)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.after(() => {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  const highlighted = () => thumbs.children.filter((c) => c.className.includes('selected')).map((c) => c.title);

  await import('../client/pages/character-new.js');
  assert.equal(hair.value, 'spiky', 'the first class gives its look');
  assert.deepEqual(highlighted(), ['spiky'], 'on opening the page');
  for (const [index, expected] of [[1, 'long'], [0, 'spiky']] as const) {
    classes.forEach((c, i) => (c.checked = i === index));
    for (const listener of listeners) listener({ target: classes[index] });
    assert.equal(hair.value, expected);
    assert.deepEqual(highlighted(), [expected], 'after choosing a class');
  }
});

test('the administration panel says "1 line" and "1 minute", in the singular', async () => {
  await inFrench(() => {
    assert.equal(tCount('admin_panel.log_end_one', 'admin_panel.log_end', 1), '1 ligne : tout le journal est affiché.');
    assert.equal(tCount('admin_panel.log_end_one', 'admin_panel.log_end', 2), '2 lignes : tout le journal est affiché.');
    assert.equal(tCount('admin_panel.duration_words_minute_one', 'admin_panel.duration_words_minutes', 1), '1 minute');
    assert.equal(tCount('admin_panel.duration_words_minute_one', 'admin_panel.duration_words_minutes', 90), '90 minutes');
  });
  const page = readFileSync(join(PATHS.root, 'client', 'pages', 'admin.ts'), 'utf8');
  assert.match(page, /tCount\('admin_panel\.log_end_one', 'admin_panel\.log_end', lines\.length\)/, 'the end of a log');
  assert.match(page, /tCount\('admin_panel\.duration_words_minute_one', 'admin_panel\.duration_words_minutes', m\)/, 'a duration typed in minutes');
});

test('on a touch screen the label of a link button stays in the middle of its button', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'site.css'), 'utf8').replaceAll('\r\n', '\n');
  const touch = /@media \(pointer: coarse\), \(max-width: 1024px\) \{\n([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
  assert.match(touch, /a\.button \{ display: inline-flex; align-items: center; justify-content: center; \}/);
});

test('a wide animated sheet scrolls inside its card instead of widening the page of the graphics', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'site.css'), 'utf8');
  const rule = /^\.dev-item \{([^}]*)\}/m.exec(css)?.[1] ?? '';
  assert.match(rule, /min-width: 0/, 'the card may be narrower than its sheet');
  assert.match(rule, /overflow-x: auto/, 'the sheet scrolls in it');
});

test('no part of the game interface counts on the style sheet of the editor', () => {
  const sheet = (name: string) => readFileSync(join(PATHS.root, 'client', 'styles', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = (css: string) => [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim()));
  const classes = (list: string[]) => new Set(list.flatMap((s) => [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]!)));
  // Rules of the editor sheet that also reach elements outside the editor.
  const shared = classes(selectors(sheet('editor.css')).filter((s) => !s.startsWith('.editor')));
  const game = classes(selectors(sheet('game.css')));
  const ui = join(PATHS.root, 'client', 'ui');
  const files = [...readdirSync(ui).map((f) => join(ui, f)), join(PATHS.root, 'client', 'game.ts')];
  const used = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/className(?::| =)\s*(['"`])(.*?)\1/g)]
    .flatMap((m) => m[2]!.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/).filter(Boolean))));
  assert.deepEqual([...used].filter((c) => shared.has(c) && !game.has(c)).sort(), []);
  assert.match(sheet('game.css'), /\.guild-window \.form-row \{ display: grid;/, 'a label and its field are apart');
  assert.match(sheet('game.css'), /\.guild-window \.inline-check \{ display: inline-flex; align-items: center;/, 'a box and its name are aligned');
});

const editorCss = () => readFileSync(join(PATHS.root, 'client', 'styles', 'editor.css'), 'utf8').replaceAll('\r\n', '\n');

test('on a phone the name of a resource stays whole, its size and format under it', () => {
  const narrow = /@media \(max-width: 560px\) \{\n(  \.resource-group[\s\S]*?)\n\}/.exec(editorCss())?.[1] ?? '';
  assert.match(narrow, /\.resource-group li > \.resource-name \{ grid-column: 2; white-space: normal; overflow-wrap: anywhere; \}/);
  assert.match(narrow, /\.resource-group li > \.resource-meta:nth-child\(3\) \{ grid-column: 2; grid-row: 2; \}/);
});

test('on a touch screen a folder of the resource manager keeps its arrow', () => {
  const css = editorCss();
  const general = css.indexOf('.editor .modal summary { display: flex;');
  const folder = css.indexOf('.editor .modal .resource-group summary { display: list-item;');
  assert.ok(general >= 0 && folder > general, 'after the rule of the other folding sections, the folders stay list items: the arrow of the browser shows');
});

test('the database tabs without a list of entries do not offer to unfold one', () => {
  const source = readFileSync(join(PATHS.root, 'client', 'editor', 'database-editor.ts'), 'utf8');
  const showTab = /private async showTab\(tab: Tab\)[\s\S]*?await this\.loadLookups\(\);/.exec(source)?.[0] ?? '';
  assert.match(showTab, /this\.listToggle\.classList\.toggle\('hidden', isSettingsTab\(tab\)\);/);
});

test('on a phone held sideways the database scrolls from its list to its form, nothing drawn over the other', () => {
  const short = /@media \(max-width: 800px\) and \(max-height: 500px\) \{\n([\s\S]*?)\n\}/.exec(editorCss())?.[1] ?? '';
  assert.match(short, /\.db-main \{ display: block; overflow-y: auto; \}/, 'one column that scrolls as a whole');
  assert.match(short, /\.db-main > \.db-form-host \{ overflow: visible; \}/, 'the form takes its height, below the list');
});

test('on a screen too narrow for both, the account bar goes under the language selector', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'site.css'), 'utf8').replaceAll('\r\n', '\n');
  // Measured in the browser: the bar of an administrator is 523 px wide, the selector 145 px.
  // Under 561 px the bar of an administrator takes two lines: the phone rule leaves room for both.
  assert.match(css, /@media \(max-width: 560px\) \{\n[\s\S]*?body\.site:has\(\.account-bar\) \{ padding-top: 156px; \}/);
  const middle = /@media \(min-width: 561px\) and \(max-width: (\d+)px\) \{\n([\s\S]*?)\n\}/.exec(css);
  assert.ok(Number(middle?.[1]) >= 700, 'every width where they would meet');
  assert.match(middle![2]!, /\.account-bar \{ top: calc\(54px \+ env\(safe-area-inset-top\)\); right: max\(10px, env\(safe-area-inset-right\)\); flex-wrap: wrap;/, 'a row of its own');
  assert.match(middle![2]!, /body\.site:has\(\.account-bar\) \{ padding-top: \d+px; \}/, 'the page starts under it');
});
