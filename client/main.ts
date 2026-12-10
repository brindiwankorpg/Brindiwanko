/**
 * @file Entry point of the game client (page `/game`).
 *
 * Boot sequence: load the resource manifest, apply the window skin and icon
 * sheet, connect to the server with socket.io (the session cookie authenticates
 * the connection and designates the played character), then wait for
 * `enterWorld` and start the game.
 */
import { io, type Socket } from 'socket.io-client';
import { PROTOCOL_VERSION, type ClientToServerEvents, type EnterWorldPayload, type ServerToClientEvents } from '../shared/protocol.js';
import { AssetStore } from './engine/assets.js';
import { Game } from './game.js';
import { t, tDynamic } from './i18n.js';
import { applyIconSet, applyWindowSkin } from './ui/skin.js';

/** Typed client socket. */
export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const root = document.getElementById('game-root')!;
let game: Game | null = null;

function showMessage(text: string, withBackLink = false): void {
  const box = document.createElement('div');
  box.className = 'boot-message';
  box.textContent = text;
  if (withBackLink) {
    const link = document.createElement('a');
    link.href = '/characters';
    link.textContent = t('game.back_to_characters');
    box.append(document.createElement('br'), link);
  }
  if (game) root.append(box);
  else root.replaceChildren(box);
}

async function boot(): Promise<void> {
  const assets = new AssetStore();
  await assets.init();
  const skin = await assets.image('system', 'Window');
  if (skin) applyWindowSkin(skin);
  const iconUrl = assets.url('system', 'IconSet');
  if (iconUrl) applyIconSet(iconUrl);

  // Automatic reconnection after network drops; the server keeps the session, so
  // it simply sends `enterWorld` again and the game resynchronises. On reconnect,
  // send the expected character id so switching character in another tab stops cleanly.
  let expectedCharacterId: number | null = null;
  let bootToken = 0;
  const teardown = () => {
    bootToken++;
    game?.destroy();
    game = null;
  };
  const socket: GameSocket = io({
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    reconnection: true,
    reconnectionAttempts: 20,
    reconnectionDelayMax: 5000,
    auth: (cb) => cb(expectedCharacterId === null ? {} : { characterId: expectedCharacterId }),
  });
  socket.on('connect_error', (err) => {
    // Authentication problems are final; network errors are retried by socket.io.
    if (err.message.startsWith('error.')) {
      teardown();
      socket.disconnect();
      showMessage(tDynamic(err.message, (err as { data?: Record<string, string> }).data), true);
    }
  });
  // The server explains why before it closes a connection (kick, ban, same character
  // opened elsewhere): the last explanation is shown instead of a generic message.
  let lastNotice: { key: string; params?: Record<string, string | number>; at: number } | null = null;
  const onErrorMessage: ServerToClientEvents['errorMessage'] = (e) => {
    lastNotice = { ...e, at: Date.now() };
    if (!game) showMessage(tDynamic(e.key, e.params), true);
  };
  socket.on('errorMessage', onErrorMessage);
  socket.on('disconnect', (reason) => {
    // The server closed the connection on purpose (replaced session, kick): no retry.
    if (reason !== 'io server disconnect') return;
    teardown();
    const notice = lastNotice && Date.now() - lastNotice.at < 5000 ? lastNotice : null;
    showMessage(notice ? tDynamic(notice.key, notice.params) : t('game.disconnected'), true);
  });
  // A tab left open across a server update would speak an outdated protocol:
  // reload it to fetch the new client.
  const onWelcome: ServerToClientEvents['welcome'] = (w) => {
    if (w.protocol !== PROTOCOL_VERSION) location.reload();
  };
  socket.on('welcome', onWelcome);
  const bootListeners = new Set<unknown>([onErrorMessage, onWelcome]);
  socket.io.on('reconnect_failed', () => {
    teardown();
    showMessage(t('game.disconnected'), true);
  });
  // Events sent right after `enterWorld` (inventory, journal, skills, first
  // effects) arrive while the map is still loading, before the game listens:
  // keep them and hand them to the game once it is ready.
  const early: [string, unknown[]][] = [];
  const keepEarly = (event: string, ...args: unknown[]) => {
    if (!game && event !== 'enterWorld') early.push([event, args]);
  };
  socket.onAny(keepEarly);
  socket.on('enterWorld', (payload: EnterWorldPayload) => {
    if (expectedCharacterId === null) expectedCharacterId = payload.character.id;
    if (game) {
      void game.reenter(payload).catch((err: unknown) => {
        console.error(err);
        showMessage(t('game.load_error'), true);
      });
      return;
    }
    const token = ++bootToken;
    early.length = 0;
    Game.start(root, socket, assets, payload)
      .then((g) => {
        if (token !== bootToken) {
          g.destroy();
          return;
        }
        game = g;
        socket.offAny(keepEarly);
        for (const [event, args] of early.splice(0)) {
          for (const listener of socket.listeners(event as 'inventory')) {
            if (!bootListeners.has(listener)) (listener as (...a: unknown[]) => void)(...args);
          }
        }
      })
      .catch((err: unknown) => {
        if (token !== bootToken) return;
        console.error(err);
        showMessage(t('game.load_error'), true);
      });
  });
}

boot().catch((err: unknown) => {
  console.error(err);
  showMessage(t('game.load_error'), true);
});
