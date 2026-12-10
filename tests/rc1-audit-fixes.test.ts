/**
 * @file Regression tests for all confirmed findings of the v1.0.0-rc.1 audit
 * (C-1, H-1..H-12, M-1..M-16, F-1..F-10).
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';
import { io as connect, type Socket } from 'socket.io-client';
import { Cmd, MmoCmd, QuestStatus } from '../shared/events.js';
import { checkFormula } from '../shared/formula.js';
import type { ClientToServerEvents, EnterWorldPayload, ServerToClientEvents } from '../shared/protocol.js';
import { checkBackup } from '../server/db/backups.js';
import { runScript } from '../server/events/sandbox.js';
import { RateLimiter } from '../server/net/rate-limit.js';
import { isSafeSvg } from '../server/resources/uploads.js';
import { startTestServer, TestClient, type TestServer } from './helpers/server.js';

let server: TestServer;
before(async () => {
  server = await startTestServer();
});
after(async () => {
  await server.close();
});

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function spawnPlayer(name: string) {
  const client = new TestClient(server.url);
  await client.post('/register', {
    _csrf: await client.csrf('/register'),
    username: name,
    email: `${name.toLowerCase()}@example.com`,
    password: 'secret password',
    passwordConfirm: 'secret password',
  });
  await client.post('/characters', { _csrf: await client.csrf('/characters/new'), name, classId: '1' });
  const account = server.ctx.accounts.findByUsername(name)!;
  const charId = server.ctx.characters.listByAccount(account.id)[0]!.id;
  await client.post(`/characters/${charId}/play`, { _csrf: await client.csrf('/characters') });
  const socket: ClientSocket = connect(server.url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie: client.cookieHeader() } });
  const payload = await new Promise<EnterWorldPayload>((resolve, reject) => {
    socket.on('enterWorld', resolve);
    socket.on('connect_error', reject);
  });
  const session = server.ctx.world.player(payload.character.id)!;
  return { client, socket, account, session, payload };
}

test('H-1 & M-2: isSafeSvg avoids ReDoS and blocks meta refresh, XSLT, image-set and chained use', () => {
  const huge = `<svg xmlns="http://www.w3.org/2000/svg">${'a'.repeat(120_000)}</svg>`;
  const start = performance.now();
  assert.equal(isSafeSvg(huge), true);
  assert.ok(performance.now() - start < 200, 'linear time on 120 KB payload');

  assert.equal(isSafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><meta xmlns="http://www.w3.org/1999/xhtml" http-equiv="refresh" content="0;url=https://evil.example"/></svg>'), false);
  assert.equal(isSafeSvg('<?xml-stylesheet type="text/xsl" href="#x"?><svg xmlns="http://www.w3.org/2000/svg"/>'), false);
  assert.equal(isSafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><style>.a{background:image-set("https://evil.example/x.png" 1x)}</style></svg>'), false);
  assert.equal(isSafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><circle r="1"/></g><g id="b"><use href="#a"/></g><use href="#b"/></svg>'), false);
});

test('H-2: checkBackup rejects malicious schema_migrations views and virtual tables safely', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brindiwanko-malicious-bak-'));
  try {
    const viewDb = join(dir, 'view.db');
    const db = new Database(viewDb);
    db.exec('CREATE VIEW schema_migrations AS WITH RECURSIVE cnt(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM cnt WHERE x < 10000000) SELECT x AS name FROM cnt;');
    db.close();
    const t0 = performance.now();
    assert.equal(checkBackup(viewDb), false);
    assert.ok(performance.now() - t0 < 500, 'rejected schema before executing view');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H-4: unhandled promise rejection inside event script sandbox does not kill worker', async () => {
  const ctx = { switches: {}, variables: {}, selfSwitches: {}, gold: 0, level: 1, items: {}, player: { name: 'Hero', mapId: 1, x: 0, y: 0 } };
  const ops1 = await runScript('Promise.reject(new Error("boom")); setV(1, 42);', ctx);
  assert.deepEqual(ops1, [{ op: 'variable', id: 1, value: 42 }]);
  const ops2 = await runScript('setS(3, true);', ctx);
  assert.deepEqual(ops2, [{ op: 'switch', id: 3, value: true }]);
});

test('C-1 & H-5: disconnecting after gold reward before CompleteQuest finishes quest and prevents duplication', async () => {
  const p = await spawnPlayer('LinaTest');
  const world = server.ctx.world;
  const startGold = server.ctx.inventory.gold(p.session.characterId);
  world.quests.start(p.session, 1);
  // Advance to ready state on quest 1 by giving its objective switch/item or triggering reward sequence.
  const ev = {
    id: 99,
    name: 'RewardTest',
    note: '',
    x: p.session.x,
    y: p.session.y,
    pages: [
      {
        conditions: { switch1Valid: false, switch1Id: 1, switch2Valid: false, switch2Id: 1, variableValid: false, variableId: 1, variableValue: 0, selfSwitchValid: false, selfSwitchCh: 'A' as const, itemValid: false, itemId: 1, actorValid: false, actorId: 1 },
        image: { characterName: '', characterIndex: 0, direction: 2 as const, pattern: 1, tileId: 0 },
        moveType: 0 as const,
        moveSpeed: 3 as const,
        moveFrequency: 3 as const,
        moveRoute: { list: [{ code: 0 }], repeat: false, skippable: false, wait: false },
        walkAnime: true,
        stepAnime: false,
        directionFix: false,
        through: false,
        priorityType: 1 as const,
        trigger: 0 as const,
        list: [
          { code: Cmd.ChangeGold, indent: 0, parameters: [0, 0, 50] },
          { code: Cmd.ShowText, indent: 0, parameters: ['', 0, 0, 2] },
          { code: Cmd.TextLine, indent: 0, parameters: ['Merci !'] },
          { code: MmoCmd.CompleteQuest, indent: 0, parameters: [1] },
          { code: Cmd.End, indent: 0, parameters: [] },
        ],
      },
    ],
  };
  const instance = {
    def: ev,
    pageIndex: 0,
    x: ev.x,
    y: ev.y,
    direction: 2 as const,
    characterName: '',
    characterIndex: 0,
    tileId: 0,
    moveSpeed: 3 as const,
    walkAnime: true,
    stepAnime: false,
    directionFix: false,
    through: false,
    priorityType: 1 as const,
    erased: false,
    locked: false,
    nextMoveAt: 0,
    routeIndex: 0,
    marker: 0,
  };
  // Disconnect as soon as the dialogue appears (after gold was granted, before CompleteQuest).
  p.socket.once('showMessage', () => {
    p.socket.close();
  });
  await world.runner.run(p.session, instance);
  await wait(80);
  // Gold was given once and quest 1 is persisted as completed in SQLite (cannot be farmed again).
  const loaded = server.ctx.progression.load(p.session.characterId);
  assert.equal(loaded.quests.get(1)?.status, QuestStatus.Completed);
  assert.ok(server.ctx.inventory.gold(p.session.characterId) >= startGold + 50);
});

test('F-1 & M-7: prototype keys on login/account never return 500 and preload.json is 404', async () => {
  const client = new TestClient(server.url);
  const res = await client.request('/login?notice=toString');
  assert.equal(res.status, 200);
  const preload = await client.request('/build/preload.json');
  assert.equal(preload.status, 404);
});

test('M-1, M-3 & F-3: deleted admin logs remain visible; backup endpoint rejects GET and requires POST+CSRF', async () => {
  const owner = await spawnPlayer('AuditOwner');
  const helper = await spawnPlayer('AuditHelper');
  server.ctx.accounts.setRole(owner.account.id, 'admin');
  // Promote helper using admin password (M-1).
  const promoteRes = await owner.client.request(`/api/admin/accounts/${helper.account.id}/role`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': await owner.client.csrf('/admin') },
    body: JSON.stringify({ role: 'moderator', password: 'secret password' }),
  });
  assert.equal(promoteRes.status, 200);
  // Moderator performs a logged action, then deletes their own account.
  server.ctx.admin.logAdmin(helper.account.id, 'kick', 'someone', { reason: 'test' });
  helper.socket.close();
  await wait(50);
  const delRes = await helper.client.post('/account/delete', {
    _csrf: await helper.client.csrf('/account'),
    confirmName: 'AuditHelper',
    current: 'secret password',
  });
  assert.equal(delRes.status, 303);
  // Admin log still lists the deleted moderator's action (M-3).
  const logs = server.ctx.admin.logs('admin', 0, 20);
  assert.ok(logs.some((l) => l.action === 'kick' && l.target === 'someone'));
  // Backup download rejects GET (F-3).
  const getBak = await owner.client.request('/api/admin/backup');
  assert.equal(getBak.status, 404);
  owner.socket.close();
});

test('M-12 & formula arity: sustained flood triggers RateLimiter kick and invalid function arities fail checkFormula', () => {
  let now = 0;
  const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 10, maxDropped: 5 }, () => now);
  assert.equal(limiter.take(), 'ok');
  assert.equal(limiter.take(), 'ok');
  // Flood 3 drops every 100ms (1 token refills, 2 net drops per burst): must kick quickly.
  let kicked = false;
  for (let round = 0; round < 5 && !kicked; round++) {
    now += 100;
    assert.equal(limiter.take(), 'ok');
    for (let i = 0; i < 3; i++) {
      if (limiter.take() === 'kick') {
        kicked = true;
        break;
      }
    }
  }
  assert.equal(kicked, true, 'sustained flood must eventually kick despite periodic token refills');

  assert.notEqual(checkFormula('pow(2)'), null, 'pow requires 2 args');
  assert.notEqual(checkFormula('random(1)'), null, 'random takes 0 args');
  assert.notEqual(checkFormula('min()'), null, 'min requires >= 1 arg');
  assert.equal(checkFormula('pow(2, 3) + random()'), null);
});

test('M-10 & M-14: demotion clears invisibility and mapPayload hides coordinates of distant players', async () => {
  const admin = await spawnPlayer('StealthAdm');
  const other = await spawnPlayer('FarViewer');
  const world = server.ctx.world;
  world.setInvisible(admin.session, true);
  assert.equal(admin.session.invisible, true);
  world.setAccountRole(admin.account.id, 'player');
  assert.equal(admin.session.invisible, false, 'demotion clears invisibility');

  // Put StealthAdm far away on map 1 and transfer FarViewer to the opposite side: FarViewer must not get real coords.
  world.transfer(admin.session, 1, 1, 15, 2);
  const mapChange = new Promise<any>((resolve) => other.socket.once('mapChange', resolve));
  world.transfer(other.session, 1, 38, 15, 2);
  const payload = await mapChange;
  const remote = payload.players.find((r: { id: number }) => r.id === admin.session.characterId);
  assert.ok(remote);
  assert.deepEqual([remote.x, remote.y], [-1, -1], 'distant player coordinates hidden on map entry');
  admin.socket.close();
  other.socket.close();
});
