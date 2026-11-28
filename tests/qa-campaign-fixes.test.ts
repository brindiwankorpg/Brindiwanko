/**
 * @file Regression tests of the anomalies found by the browser test campaign of 1.0.0-beta.2: a file uploaded
 * in the editor that the players already in game never received (3.6), the empty HP bar of another player
 * in the target frame (6.2), the damage numbers shown to an attacker while its target was still under the
 * arrival protection (6.2), the jerky walk of the other players (seen by the author in multiplayer), the enemy
 * of the "Try in game" button that left at once while the editor was open (9.1), the untranslated label
 * of the skill types list (9.1), and three faults of a 390 x 844 screen (9.3): the overlapping game frames
 * and hidden menu buttons without touch controls, the editor menus cut under the map name and a condition
 * field split from its label, and the link of the page shown after a kick, which neither a click nor Enter followed.
 * Also the folded "Page settings" of an event, which did not look like something to tap (seen by the author).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { FOLLOW_DELAY_FRAMES, FOLLOW_MAX_QUEUE, MapCharacter } from '../client/engine/character.js';
import { Input } from '../client/engine/input.js';
import type { DamageView } from '../shared/combat.js';
import { lookup, type Dictionary } from '../shared/i18n.js';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.js';
import { DEMO_MAPS } from '../server/db/demo-map.js';
import { STEP_MS, TICK_HZ, type PlayerSession } from '../server/game/world.js';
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

interface Player {
  client: TestClient;
  csrf: string;
  socket: ClientSocket;
  session: PlayerSession;
  /** Hits and heals this player was shown. */
  damage: DamageView[];
  /** Times the server said the resources changed. */
  resourcesChanged: number;
}

/** Registers an account (the first one of the server is its administrator), creates a character and enters the game. */
async function newPlayer(name: string): Promise<Player> {
  const client = new TestClient(server.url);
  await client.post('/register', { _csrf: await client.csrf('/register'), username: name, email: `${name.toLowerCase()}@example.com`, password: 'secret password', passwordConfirm: 'secret password' });
  await client.post('/characters', { _csrf: await client.csrf('/characters/new'), name, classId: '1' });
  const id = server.ctx.social.findByName(name)!.id;
  await client.post(`/characters/${id}/play`, { _csrf: await client.csrf('/characters') });
  const csrf = await client.csrf('/characters');
  const socket: ClientSocket = connect(server.url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie: client.cookieHeader() } });
  const player = { client, csrf, socket, damage: [], resourcesChanged: 0 } as unknown as Player;
  socket.on('damage', (views) => player.damage.push(...views));
  socket.on('resourcesChanged', () => player.resourcesChanged++);
  await new Promise<void>((resolve, reject) => {
    socket.on('enterWorld', () => resolve());
    socket.on('connect_error', reject);
  });
  player.session = server.ctx.world.player(id)!;
  return player;
}

test('a file uploaded or deleted in the editor reaches the players already in game (QA 3.6)', async () => {
  const maker = await newPlayer('Maker');
  const walker = await newPlayer('Walker');
  assert.equal(server.ctx.accounts.findByUsername('Maker')!.role, 'admin', 'the first account is the administrator');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#c33"/></svg>';
  const upload = await maker.client.request('/api/editor/resources?kind=pictures&name=QaBadge', {
    method: 'POST',
    headers: { 'x-csrf-token': maker.csrf, 'content-type': 'image/svg+xml' },
    body: svg,
  });
  assert.equal(upload.status, 200);
  await until(() => walker.resourcesChanged > 0);
  // What the client then reads again lists the new file.
  const { resources } = (await (await walker.client.request('/api/resources')).json()) as { resources: { id: string }[] };
  assert.ok(resources.some((r) => r.id === 'pictures/QaBadge'), 'the manifest lists the uploaded picture');

  const told = walker.resourcesChanged;
  const removed = await maker.client.request('/api/editor/resources/pictures/QaBadge', { method: 'DELETE', headers: { 'x-csrf-token': maker.csrf } });
  assert.equal(removed.status, 200);
  await until(() => walker.resourcesChanged > told);
  for (const p of [maker, walker]) p.socket.close();
});

test('a hidden gauge is not drawn: the target frame of another player shows no empty HP bar (QA 6.2)', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'game.css'), 'utf8');
  // `.gauge { display: grid }` wins over the browser's own rule for `[hidden]` unless the style sheet says otherwise.
  assert.match(css, /\.gauge\[hidden\]\s*\{\s*display:\s*none;?\s*\}/);
});

test('on a PvP map, a player under the arrival protection is missed: no damage number, no state (QA 6.2)', async () => {
  const world = server.ctx.world;
  const [ann, cal] = [await newPlayer('Striker'), await newPlayer('Newcomer')];
  const [a, c] = [ann.session, cal.session];
  const map = world.mapRuntime(DEMO_MAPS.forest)!.map;
  map.mmo.pvp = true;
  try {
    for (const p of [a, c]) assert.ok(world.transfer(p, DEMO_MAPS.forest, 14, 28, 8));
    a.combat.protectedUntil = 0;
    c.combat.protectedUntil = Date.now() + 60_000;
    [c.x, c.y] = [a.x, a.y - 1];
    a.direction = 8;
    // The attacker must see the target to be shown the results.
    await wait(150);
    const onCal = () => ann.damage.filter((v) => v.target.kind === 'player' && v.target.id === c.characterId);
    const hp = c.hp;
    for (let i = 0; i < 8; i++) {
      a.combat.nextAttackAt = 0;
      a.combat.globalReadyAt = 0;
      world.combat.attack(a);
    }
    a.combat.globalReadyAt = 0;
    world.combat.useSkill(a, 1);
    await until(() => onCal().length >= 9);
    assert.equal(c.hp, hp, 'no HP lost');
    assert.ok(
      onCal().every((v) => v.kind === 'miss' && v.amount === 0),
      'every blow is shown as missed',
    );
    assert.equal(c.combat.states.size, 0, 'no state added');

    // Once the protection is over, the same blows hurt and show their damage.
    c.combat.protectedUntil = 0;
    for (let i = 0; i < 20 && c.hp === hp; i++) {
      a.combat.nextAttackAt = 0;
      a.combat.globalReadyAt = 0;
      world.combat.attack(a);
    }
    assert.ok(c.hp < hp, 'hurt after the protection');
    await until(() => onCal().some((v) => v.kind === 'hp_damage' && v.amount > 0));
  } finally {
    map.mmo.pvp = false;
    for (const p of [ann, cal]) p.socket.close();
  }
});

/**
 * Plays the positions of another player walking right as the server sends them (one step every `STEP_MS`, sent at
 * the next tick of the world, then delayed by the network) on a client drawing at 60 frames a second, and returns
 * the drawn position after each frame.
 */
function walkSeenByAnotherPlayer(steps: number, jitterMs: (step: number) => number): number[] {
  const c = new MapCharacter();
  c.locate(0, 0);
  const tickMs = 1000 / TICK_HZ;
  const arrivals = [...Array(steps).keys()].map((k) => ({ at: Math.ceil((k * STEP_MS) / tickMs) * tickMs + jitterMs(k), x: k + 1 }));
  const drawn: number[] = [];
  for (let frame = 0; frame < 600 && (drawn.at(-1) ?? 0) < steps; frame++) {
    const now = (frame * 1000) / 60;
    while (arrivals.length && arrivals[0]!.at <= now) c.follow(arrivals.shift()!.x, 0, 6, (fx, fy, tx, ty) => Math.abs(tx - fx) + Math.abs(ty - fy) === 1);
    c.update();
    drawn.push(c.realX);
  }
  return drawn;
}

test('another player walks smoothly: positions sent at uneven times are chained without jumps nor stops (multiplayer)', () => {
  const perFrame = new MapCharacter().distancePerFrame();
  // Network delay that changes from one message to the next (0 to 40 ms), always the same for the test.
  for (const jitter of [() => 0, (k: number) => (k * 37) % 41]) {
    const drawn = walkSeenByAnotherPlayer(12, jitter);
    assert.equal(drawn.at(-1), 12, 'the walk reaches the last cell');
    const start = drawn.findIndex((x) => x > 0);
    assert.ok(start <= FOLLOW_DELAY_FRAMES + 2, 'the walk starts a few frames after the first position');
    const moves = drawn.slice(start).map((x, i, all) => x - (i === 0 ? 0 : all[i - 1]!));
    // Before: a position arriving early made the drawn player jump to the end of its step, one arriving late stopped it.
    assert.ok(moves.every((d) => d > 0), 'never stops in the middle of the walk');
    assert.ok(moves.every((d) => d <= perFrame * 1.5 + 1e-9), 'never jumps');
  }
});

test('another player who teleports, turns or falls far behind is shown where the server says', () => {
  const isStep = (fx: number, fy: number, tx: number, ty: number) => Math.abs(tx - fx) + Math.abs(ty - fy) === 1;
  const c = new MapCharacter();
  c.locate(5, 5);
  // A teleport is shown at once.
  c.follow(9, 9, 2, isStep);
  assert.deepEqual([c.x, c.y, c.realX, c.realY, c.direction], [9, 9, 9, 9, 2]);
  // A turn on the spot comes after the steps still to walk.
  c.follow(10, 9, 6, isStep);
  c.follow(10, 9, 8, isStep);
  assert.equal(c.direction, 2, 'not turned before the step');
  for (let i = 0; i < 40; i++) c.update();
  assert.deepEqual([c.x, c.realX, c.direction], [10, 10, 8], 'stepped right, then turned up');
  // Far behind (a hidden tab, a long freeze): the player is put on the last position instead of running after it.
  for (let i = 1; i <= FOLLOW_MAX_QUEUE + 1; i++) c.follow(10 + i, 9, 6, isStep);
  assert.equal(c.queuedSteps, 0);
  assert.deepEqual([c.x, c.realX], [10 + FOLLOW_MAX_QUEUE + 1, 10 + FOLLOW_MAX_QUEUE + 1]);
});

test('an enemy tried from the database waits next to the administrator while the editor is open, then attacks (QA 9.1)', async () => {
  const world = server.ctx.world;
  const combat = world.combat;
  const tamer = await newPlayer('Tamer');
  const p = tamer.session;
  // The database is only reached from the map editor: the character is "editing" when the button is pressed.
  p.socket.data.role = 'admin';
  tamer.socket.emit('editing', true);
  await until(() => p.editing === true);
  const before = new Set(combat.views(p.mapId, p.instance).map((v) => v.id));
  assert.ok(combat.ambush(p, 2), 'what the "Try in game" button calls');
  const id = combat.views(p.mapId, p.instance).find((v) => !before.has(v.id))!.id;
  const m = combat.monster(p.mapId, id, p.instance)!;
  const hp = p.hp;
  const attacked = () => tamer.damage.some((v) => v.target.kind === 'player' && v.target.id === p.characterId);
  try {
    // Before: it gave up at its first AI step and, already home, left the map at the next one.
    for (let i = 0; i < 10; i++) {
      [m.nextMoveAt, m.nextActionAt] = [0, 0];
      combat.tick();
    }
    await wait(150);
    assert.equal(combat.monster(p.mapId, id, p.instance), m, 'still on the map');
    assert.deepEqual([m.dead, m.mode, m.targetId], [false, 'chase', p.characterId], 'still after the administrator');
    assert.equal(p.hp, hp, 'no blow while the editor is open');
    assert.equal(attacked(), false);

    // The editor is closed: the enemy comes and attacks.
    tamer.socket.emit('editing', false);
    await until(() => p.editing === false);
    for (let i = 0; i < 200 && !attacked(); i++) {
      combat.tick();
      await wait(20);
    }
    assert.ok(attacked(), 'it attacks once the editor is closed');
  } finally {
    m.dead = true;
    m.respawnAt = Number.MAX_SAFE_INTEGER;
    tamer.socket.close();
  }
});

test('the lines of the numbered lists of the System tab are named in the player language (QA 9.1)', () => {
  const source = readFileSync(join(PATHS.root, 'client', 'editor', 'database-editor.ts'), 'utf8');
  const lists = [...source.matchAll(/listEditor\('(\w+)'\)/g)].map((found) => found[1]!);
  assert.deepEqual(lists, ['elements', 'weaponTypes', 'armorTypes', 'skillTypes']);
  // Each line is named after its list's title: the field label `db.field.skillTypes` did not exist.
  assert.ok(source.includes("'aria-label': `${tDynamic(`db.list_title.${key}`)} ${i}`"), 'line label built from the list title');
  for (const file of ['en.json', 'fr.json']) {
    const dict = JSON.parse(readFileSync(join(PATHS.locales, file), 'utf8')) as Dictionary;
    for (const key of lists) assert.equal(typeof lookup(dict, `db.list_title.${key}`), 'string', `${file}: db.list_title.${key}`);
  }
});

/** The `@media` block of a style sheet that holds `marker`: its query, its rules, and where it starts. */
function mediaBlockWith(css: string, marker: string): { query: string; rules: string; at: number } {
  const found = css.indexOf(marker);
  assert.ok(found >= 0, `${marker} is in the style sheet`);
  const at = css.lastIndexOf('@media', found);
  const open = css.indexOf('{', at);
  let depth = 0;
  let end = open;
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++;
    else if (css[end] === '}' && --depth === 0) break;
  }
  assert.ok(found < end, `${marker} is inside a @media block`);
  return { query: css.slice(at + '@media'.length, open).trim(), rules: css.slice(open + 1, end), at };
}

/** A number read from a rule of a style sheet (the first capture of `pattern`). */
function cssNumber(css: string, pattern: RegExp): number {
  const m = pattern.exec(css);
  assert.ok(m, `${pattern} is in the style sheet`);
  return Number(m[1]);
}

test('on a 390 px screen without touch controls, the game frames do not overlap and every menu button shows (QA 9.3)', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'game.css'), 'utf8');
  const { query, rules } = mediaBlockWith(css, 'body:not(.touch-mode) .hud-player');
  assert.equal(query, '(max-width: 500px)');
  // Before: a 280 px player frame (10 to 290) under a 176 px minimap (204 to 380).
  const playerRight = 10 + cssNumber(rules, /\.hud-player \{ width: (\d+)px/) * cssNumber(rules, /\.hud-player \{[^}]*scale\(([\d.]+)\)/);
  const minimapLeft = 390 - 10 - (cssNumber(rules, /\.minimap \{ width: (\d+)px/) + 2 * cssNumber(css, /^\.minimap \{[^}]*border-width: (\d+)px/m));
  assert.ok(playerRight < minimapLeft, `player frame (right edge ${playerRight}) left of the minimap (left edge ${minimapLeft})`);
  // The target frame started at 306 px, past the right edge: it goes under the player frame.
  assert.match(rules, /\.hud-target \{ top: calc\(110px[^}]*left: calc\(10px/);
  // Before: the buttons kept their 40 px and the last ones were out of sight. Now they share the bar.
  assert.match(rules, /\.menu-bar \{ width: calc\(100vw - 20px\)/);
  assert.match(rules, /\.menu-button \{ flex: 1 1 0; min-width: 0;/);
  const gap = cssNumber(rules, /\.menu-bar \{[^}]*gap: (\d+)px/);
  const padding = cssNumber(rules, /\.menu-bar \{[^}]*padding: (\d+)px/);
  const border = 2;
  // An administrator has 11 buttons, each with a 24 px icon.
  const perButton = (390 - 20 - 2 * padding - 2 * border - 10 * gap) / 11;
  assert.ok(perButton >= 24, `${perButton.toFixed(1)} px per button`);
});

test('on a 390 px screen, the editor menus wrap instead of hiding under the map name, and a condition keeps its label beside its field (QA 9.3)', () => {
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'editor.css'), 'utf8');
  const menus = mediaBlockWith(css, '.mbar-menus { display: flex; flex-wrap: wrap;');
  assert.equal(menus.query, '(max-width: 500px)');
  assert.match(menus.rules, /\.mbar-fill \{ display: none; \}/);
  assert.match(menus.rules, /overflow-x: visible; mask-image: none;/);
  // After the touch rules (44 px titles), so that its narrower padding wins.
  assert.ok(menus.at > css.indexOf('.mbar-title { min-height: 44px; padding: 8px 12px; }'), 'written after the touch rules');
  // "Step ≥" and "≥" wrap with their number field.
  assert.match(css, /\.cond-pair \{ display: inline-flex;[^}]*min-width: 0;/);
  assert.match(css, /\.cond-pair > span \{ white-space: nowrap; \}/);
  const editor = readFileSync(join(PATHS.root, 'client', 'editor', 'event-editor.ts'), 'utf8');
  assert.ok(editor.includes("pair('≥', bind(numberInput(c.variableValue"), 'variable condition');
  assert.ok(editor.includes("pair(`${t('ev.field.step')} ≥`, bind(numberInput(c.questStep"), 'quest condition');
});

test('the page shown after a kick: its link is followed with a click or with Enter (QA 9.3)', () => {
  // Enter on the focused link: the keyboard listeners of the game, left behind once it was over, cancelled it.
  const win = new EventTarget();
  const globals = globalThis as { window?: EventTarget };
  globals.window = win;
  try {
    const input = new Input();
    const enter = () => {
      const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Enter', key: 'Enter', repeat: false, ctrlKey: false, metaKey: false, altKey: false });
      win.dispatchEvent(e);
      return e.defaultPrevented;
    };
    assert.equal(enter(), true, 'in game, Enter is a button of the game');
    input.destroy();
    assert.equal(enter(), false, 'once the game is over, Enter is left to the page');
  } finally {
    delete globals.window;
  }
  const game = readFileSync(join(PATHS.root, 'client', 'game.ts'), 'utf8');
  assert.match(game, /\n {2}destroy\(\): void \{[^}]*this\.input\.destroy\(\);/, 'the game stops its input when it is over');
  // A click: inline, the link wrapped on two lines left a gap between them, where a click aimed at its middle
  // reached the message box instead.
  const css = readFileSync(join(PATHS.root, 'client', 'styles', 'game.css'), 'utf8');
  assert.match(css, /\.boot-message a \{ display: inline-block;/);
});

test('a folded section of the editor reads as a button: an arrow and a "Show" / "Hide" label (author feedback)', () => {
  // On a phone, the conditions of an event page are folded under "Page settings", whose bare title looked like a heading.
  const read = (...path: string[]) => readFileSync(join(PATHS.root, ...path), 'utf8');
  assert.match(read('client', 'editor', 'dialogs.ts'), /export function foldSummary\(title: string\)[\s\S]*?t\('editor\.fold_show'\)[\s\S]*?t\('editor\.fold_hide'\)/);
  assert.ok(read('client', 'editor', 'event-editor.ts').includes("foldSummary(t('ev.page_settings'))"), 'event page settings');
  assert.ok(read('client', 'editor', 'tileset-editor.ts').includes("foldSummary(t('editor.tileset_sheets'"), 'tileset image sheets');
  const css = read('client', 'styles', 'editor.css');
  // The look of the editor buttons, the browser's own marker replaced by an arrow that turns once open.
  assert.match(css, /\.page-settings-fold > summary, \.tileset-sheets > summary \{[^}]*background: linear-gradient\([^}]*list-style: none;/);
  assert.match(css, /\.page-settings-fold > summary::before, \.tileset-sheets > summary::before \{ content: '▶';/);
  assert.match(css, /\.page-settings-fold\[open\] > summary::before, \.tileset-sheets\[open\] > summary::before \{ transform: rotate\(90deg\); \}/);
  // "Show" while folded, "Hide" while open.
  assert.ok(css.includes('details[open] > .fold-summary > .fold-show, details:not([open]) > .fold-summary > .fold-hide { display: none; }'));
});
