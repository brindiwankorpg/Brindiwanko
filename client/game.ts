/**
 * @file The running game: owns the canvas, the main loop, the map scene, the
 * player controller and the interface, and connects them to the server.
 *
 * Main loop: fixed 60 Hz updates (movement and animations are frame-based, so
 * they run at the same speed on every screen) and one render per display frame.
 * Each update routes input in priority order: message window, then the top
 * interface window, then the map (menu key, movement, action).
 *
 * Rendering: the canvas covers the whole viewport at device resolution; the
 * zoom (automatic or chosen in the options) is an integer factor so pixel art
 * stays sharp, and image smoothing is disabled.
 */
import type { EffectPayload, EnterWorldPayload, EventUpdate, MapChangePayload, MapPayload, MessagePayload, PlayerCharacterInfo, ServerToClientEvents, SystemPayload } from '../shared/protocol.js';
import type { Direction } from '../shared/settings.js';
import type { AssetStore } from './engine/assets.js';
import { UiAudio } from './engine/audio.js';
import { MusicPlayer } from './engine/music.js';
import { PictureLayer } from './engine/pictures.js';
import { Weather } from './engine/weather.js';
import { Input } from './engine/input.js';
import { PlayerController } from './engine/player-controller.js';
import { SceneChanges } from './engine/scene-changes.js';
import { MapScene } from './engine/scene.js';
import { onLocaleChange, setGameTerms, t, tDynamic } from './i18n.js';
import type { GameSocket } from './main.js';
import { GUILD_DIRECTORY_PAGE } from '../shared/guild.js';
import { noticeDialog, promptDialog } from './ui/dialog.js';
import { el, retranslate } from './ui/dom.js';
import { Hud, type HotbarDrop, type MenuButton, type TargetInfo } from './ui/hud.js';
import { BagWindow } from './ui/bag.js';
import { AdminWindow, MainMenu, MapWindow, OptionsWindow, type MenuHost } from './ui/menus.js';
import { EquipmentWindow, StatusWindow } from './ui/character.js';
import { BankWindow, ShopWindow } from './ui/commerce.js';
import type { SheetPayload } from '../shared/character.js';
import type { EquipSlot, ParamName } from '../shared/database.js';
import { MessageWindow } from './ui/message.js';
import { QuestLog, QuestTracker, QuestWindow } from './ui/quests.js';
import { SkillsWindow } from './ui/skills.js';
import { ChatBox } from './ui/chat.js';
import { ChoiceWindow, FriendsWindow, InspectWindow, TradeWindow } from './ui/social.js';
import { GuildWindow, PartyWindow } from './ui/guild.js';
import { HOTBAR_SIZE, type HotbarSlot, type SkillsPayload } from '../shared/combat.js';
import { MAX_REPORT_LENGTH } from '../shared/social.js';
import type { InventoryPayload } from '../shared/protocol.js';
import { TouchControls, fullscreenSupported, isFullscreen, toggleFullscreen } from './ui/mobile.js';
import { OptionsStore, audibleVolume } from './ui/options.js';
import { WindowManager, setWindowStorageKey } from './ui/windows.js';

const FRAME_MS = 1000 / 60;
/**
 * Delay before reading the resource manifest again after the editor changed it, plus a random spread: several
 * uploads in a row make one request, and the players do not all ask at the same moment.
 */
const RESOURCES_REFRESH_MS = 500;
const RESOURCES_REFRESH_SPREAD_MS = 1000;

/** The editor's style sheet, added to the page the first time the editor opens. */
let editorStyle: Promise<void> | null = null;

/**
 * Loads the map editor's styles (kept out of the game's style sheet: players never need them).
 * A sheet that fails to load does not keep the editor closed: it would only look plain.
 */
function loadEditorStyle(): Promise<void> {
  editorStyle ??= new Promise<void>((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/build/editor-style.css';
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => {
      editorStyle = null;
      link.remove();
      resolve();
    }, { once: true });
    document.head.append(link);
  });
  return editorStyle;
}

/**
 * Splits a text into lines no wider than `maxWidth` (the context's current font), cutting at spaces
 * (or inside a word that is too long). What does not fit in `maxLines` ends with an ellipsis.
 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  const flush = () => {
    lines.push(line);
    line = '';
  };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word;
    while (ctx.measureText(rest).width > maxWidth) {
      // A word wider than a line: cut it where it still fits.
      let cut = rest.length - 1;
      while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxWidth) cut--;
      if (line) flush();
      line = rest.slice(0, cut);
      flush();
      rest = rest.slice(cut);
    }
    const candidate = line ? `${line} ${rest}` : rest;
    if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
    else {
      flush();
      line = rest;
    }
  }
  if (line || lines.length === 0) flush();
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1]!;
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

/** The game client once the world has been entered. */
export class Game implements MenuHost {
  private readonly canvas: HTMLCanvasElement;
  /** Black overlay used for map transitions. */
  private readonly fade: HTMLDivElement;
  /** The screen was faded out by an event and stays black until it fades in again. */
  private screenFaded = false;
  /** Screen tone layers (darkening and lightening) and flash layer. */
  private readonly tintDark: HTMLDivElement;
  private readonly tintLight: HTMLDivElement;
  private readonly flash: HTMLDivElement;
  /** Screen shake in progress. */
  private shake: { until: number; power: number; speed: number } | null = null;
  private readonly questLog: QuestLog;
  /** Known skills and hotbar (from the server). */
  private skills: SkillsPayload = { skills: [], hotbar: [], cooldowns: {} };
  /** Time each skill is ready again, and its full cooldown (for the gauges). */
  private readonly cooldowns = new Map<number, { end: number; total: number }>();
  private inventory: InventoryPayload = { gold: 0, entries: [] };
  /** Knocked-out veil while waiting to reappear. */
  private deathOverlay: HTMLElement | null = null;
  private lastAttack = 0;
  private readonly chat: ChatBox;
  /** Chat bubbles above characters: character id → text and end time. */
  private readonly bubbles = new Map<number, { text: string; until: number }>();
  /** A map change is loading: the player cannot move. */
  private transferring = false;
  /** The server is running a non-parallel event for the player: movement prediction is frozen. */
  private serverBusy = false;
  /** Map-content updates received while a new scene is loading. */
  private readonly sceneChanges = new SceneChanges();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input = new Input();
  private readonly audio = new UiAudio();
  /** Music, ambience and jingles of the maps and the events. */
  private readonly music: MusicPlayer;
  /** Pictures shown by events over the map. */
  private readonly pictures: PictureLayer;
  private readonly weather = new Weather();
  /** Timer started by an event: when it ends (performance time), and its display. */
  private timerEnd: number | null = null;
  private readonly timerBox: HTMLDivElement;
  /** The player's own sprite is hidden by an event (kept across maps). */
  private playerHidden = false;
  private readonly windows: WindowManager;
  private readonly hud: Hud;
  private readonly message: MessageWindow;
  private readonly touch: TouchControls;
  private readonly options: OptionsStore;
  private readonly controller: PlayerController;
  private readonly menus: {
    main: MainMenu; status: StatusWindow; map: MapWindow; options: OptionsWindow; admin: AdminWindow; bag: BagWindow; quests: QuestWindow; skills: SkillsWindow;
    equipment: EquipmentWindow; shop: ShopWindow; bank: BankWindow;
    friends: FriendsWindow; trade: TradeWindow; choice: ChoiceWindow; inspect: InspectWindow; party: PartyWindow; guild: GuildWindow;
  };
  private guildTag = '';
  /** Members of the player's party / guild, to hide invitations that make no sense. */
  private partyIds = new Set<number>();
  private guildIds: Set<number> | null = null;
  /** Monster or player selected (target frame). */
  private target: { kind: 'monster' | 'player'; id: number } | null = null;
  private sheet: SheetPayload | null = null;
  private friendNames: string[] = [];
  private system: SystemPayload;
  private currencyName: string;
  private character: PlayerCharacterInfo;
  private role: EnterWorldPayload['role'];
  /** Start of the current connection (the stored play time is added to it). */
  private startedAt = Date.now();
  private zoom = 1;
  private dpr = 1;
  private accumulator = 0;
  private lastTime = 0;
  /** Time of the last animation frame callback, for the stall watchdog. */
  private lastRaf = 0;
  private readonly lifecycle = new AbortController();
  private readonly socketOffs: (() => void)[] = [];
  private readonly unlistenLocale: () => void;
  private readonly fallbackTimer: number;
  private resourcesTimer = 0;
  private deathTimer = 0;
  private rafId = 0;

  private constructor(
    root: HTMLElement,
    private readonly socket: GameSocket,
    private readonly assets: AssetStore,
    private scene: MapScene,
    payload: EnterWorldPayload,
  ) {
    this.character = payload.character;
    this.role = payload.role;
    this.currencyName = payload.system.currencyName;
    this.system = payload.system;
    setGameTerms(payload.system);
    this.guildTag = payload.character.guildTag ?? '';
    setWindowStorageKey(this.character.id);
    this.options = new OptionsStore(this.character.id);

    this.music = new MusicPlayer((kind, name) => assets.url(kind, name));
    this.pictures = new PictureLayer((name) => assets.image('pictures', name));
    this.timerBox = el('div', { className: 'game-timer hidden', attrs: { role: 'timer', 'aria-label': t('game.timer') } });
    this.canvas = el('canvas', { className: 'game-canvas', attrs: { 'aria-label': t('game.canvas_label') } });
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    const uiLayer = el('div', { className: 'ui-layer' });
    const windowLayer = el('div', { className: 'window-layer' });
    this.fade = el('div', { className: 'fade-overlay' });
    this.tintDark = el('div', { className: 'screen-tint dark' });
    this.tintLight = el('div', { className: 'screen-tint light' });
    this.flash = el('div', { className: 'screen-flash' });
    root.replaceChildren(this.canvas, this.tintDark, this.tintLight, this.flash, uiLayer, this.fade);
    this.questLog = new QuestLog(this.character.id);
    this.questLog.abandon = (id) => this.socket.emit('questAbandon', id);

    this.hud = new Hud(uiLayer, () => this.openMap());
    this.message = new MessageWindow(uiLayer, this.audio);
    this.touch = new TouchControls(uiLayer, this.input, {
      onMenu: () => this.toggleMainMenu(),
      onFullscreen: () => this.toggleFullscreen(),
      onChat: () => this.chat.toggle(),
      onModeChange: () => {
        if (!document.body.classList.contains('touch-mode') && !this.chat.typing) this.chat.close();
        this.windows.refreshLayout();
        this.resize();
      },
    }, this.lifecycle.signal);
    this.chat = new ChatBox(uiLayer, {
      send: (text, channel) => this.socket.emit('chat', text, channel),
      emote: (balloon) => this.socket.emit('emote', balloon),
      typing: (active) => this.input.setSuspended(active),
      knownNames: () => [...new Set([...[...this.scene.remotes.values()].map((r) => r.info.name), ...this.friendNames])],
      addFriend: (name) => this.socket.emit('friendAdd', name),
      ignore: (name) => this.socket.emit('ignore', name),
      trade: (id) => this.socket.emit('tradeRequest', id),
      inviteParty: (id) => this.socket.emit('partyInvite', id),
      inviteGuild: (id) => this.socket.emit('guildInvite', id),
      canInviteParty: (id) => this.canInviteParty(id),
      canInviteGuild: (id) => this.canInviteGuild(id),
      inspect: (id) => this.socket.emit('inspect', id),
      report: (id, name) => this.reportPlayer(id, name),
      selfId: () => this.character.id,
    });
    uiLayer.append(this.timerBox, windowLayer);
    this.windows = new WindowManager(windowLayer, this.audio, () => this.refreshFreeze());
    this.menus = {
      main: new MainMenu(this),
      status: new StatusWindow(this.sheetHost()),
      map: new MapWindow(
        () => this.hud.bigMap({ x: this.scene.player.x, y: this.scene.player.y }, [...this.scene.events.values()].filter((e) => e.character.sprite).map((e) => ({ x: e.character.x, y: e.character.y }))),
        () => this.scene.map.displayName,
        () => ({ x: this.scene.player.x, y: this.scene.player.y }),
      ),
      options: new OptionsWindow(this.options, this, () => this.refreshLanguage()),
      admin: new AdminWindow(() => void this.openEditor(), () => this.isAdmin()),
      bag: new BagWindow({
        use: (id) => this.socket.emit('useItem', id),
        equip: (e) => e.slot && this.socket.emit('equip', e.slot, e.id),
        discard: (e, n) => this.socket.emit('discard', e.kind, e.id, n),
        currencyName: () => this.currencyName,
        paramName: (p) => this.paramName(p),
        sellRate: () => this.system.sellRate,
        bagSize: () => this.system.bagSize,
        linkInChat: (name) => {
          this.windows.closeAll();
          this.chat.insert(`[${name}]`);
        },
        placeOnHotbar: (e) => {
          this.windows.open(this.menus.skills);
          this.menus.skills.place({ kind: 'item', id: e.id }, e.name);
        },
      }, this.lifecycle.signal),
      equipment: new EquipmentWindow(this.sheetHost()),
      shop: new ShopWindow(this.commerceHost()),
      bank: new BankWindow(this.commerceHost()),
      friends: new FriendsWindow({
        whisper: (name) => this.chat.focus(`/w ${name} `),
        addFriend: (name) => this.socket.emit('friendAdd', name),
        removeFriend: (id) => this.socket.emit('friendRemove', id),
        unignore: (id) => this.socket.emit('unignore', id),
        nearby: () => [...this.scene.remotes.values()].map((r) => ({ id: r.info.id, name: r.info.name, guild: r.info.guild })),
        inviteParty: (id) => this.socket.emit('partyInvite', id),
        canInviteParty: (id) => this.canInviteParty(id),
      }),
      trade: new TradeWindow({
        inventory: () => this.inventory,
        currencyName: () => this.currencyName,
        offer: (items, gold) => this.socket.emit('tradeOffer', { items, gold }),
        lock: () => this.socket.emit('tradeLock'),
        confirm: () => this.socket.emit('tradeConfirm'),
        cancel: () => this.socket.emit('tradeCancel'),
      }),
      choice: new ChoiceWindow('choice'),
      inspect: new InspectWindow(),
      party: new PartyWindow({
        selfId: () => this.character.id,
        inviteByName: (name) => this.socket.emit('chat', `/invite ${name}`, 'map'),
        leave: () => this.socket.emit('partyLeave'),
        kick: (id) => this.socket.emit('partyKick', id),
        promote: (id) => this.socket.emit('partyPromote', id),
        loot: (mode) => this.socket.emit('partyLoot', mode),
        raid: (raid) => this.socket.emit('partyRaid', raid),
      }),
      guild: new GuildWindow({
        selfId: () => this.character.id,
        inventory: () => this.inventory,
        currencyName: () => this.currencyName,
        creationCost: () => this.system.guildCreationCost,
        create: (name, tag, emblem) => this.socket.emit('guildCreate', name, tag, emblem),
        inviteByName: (name) => this.socket.emit('chat', `/ginvite ${name}`, 'map'),
        leave: () => this.socket.emit('guildLeave'),
        kick: (id) => this.socket.emit('guildKick', id),
        setRank: (id, rank) => this.socket.emit('guildSetRank', id, rank),
        editRank: (rank, name, permissions) => this.socket.emit('guildEditRank', rank, name, permissions),
        motd: (text) => this.socket.emit('guildMotd', text),
        bank: (kind, id, quantity, deposit) => this.socket.emit('guildBank', kind, id, quantity, deposit),
        gold: (amount) => this.socket.emit('guildGold', amount),
        // An empty directory when the server does not answer in time (connection lost...).
        directory: (search, page) => new Promise((resolve) => {
          const empty = { guilds: [], total: 0, page: 0, pageSize: GUILD_DIRECTORY_PAGE };
          const timer = window.setTimeout(() => resolve(empty), 5000);
          this.socket.emit('guildDirectory', { search, page }, (result) => {
            window.clearTimeout(timer);
            resolve(result && Array.isArray(result.guilds) ? result : empty);
          });
        }),
        whisper: (name) => this.chat.focus(`/w ${name} `),
      }),
      quests: new QuestWindow(this.questLog),
      skills: new SkillsWindow({
        skills: () => this.skills,
        inventory: () => this.inventory,
        setHotbar: (slots) => this.saveHotbar(slots),
        useSkill: (id) => this.useSkill(id),
      }),
    };
    this.hud.addSidePanel(new QuestTracker(this.questLog, () => this.openQuests()).element);
    this.controller = new PlayerController(scene, this.input, {
      move: (d, epoch) => this.socket.emit('move', d, epoch),
      turn: (d) => this.socket.emit('turn', d),
      action: () => this.socket.emit('action'),
    });

    this.buildMenuBar();
    this.hud.setPlayer(this.character);
    this.enterScene(scene);
    this.bindSocket();
    this.bindPointer();
    this.bindShortcuts();
    this.options.onChange((o) => {
      this.audio.volume = audibleVolume(o.volume, o);
      this.music.volume = audibleVolume(o.musicVolume, o);
      this.touch.apply(o);
      this.chat.applyOptions(o);
      this.resize();
    });
    this.audio.volume = audibleVolume(this.options.values.volume, this.options.values);
    this.music.volume = audibleVolume(this.options.values.musicVolume, this.options.values);
    this.touch.apply(this.options.values);
    this.chat.applyOptions(this.options.values);
    this.unlistenLocale = onLocaleChange(() => this.refreshLanguage());
    window.addEventListener('resize', () => this.resize(), { signal: this.lifecycle.signal });
    this.resize();
    const unlock = () => {
      this.audio.unlock();
      this.music.unlock();
    };
    window.addEventListener('keydown', unlock, { once: true, signal: this.lifecycle.signal });
    window.addEventListener('pointerdown', unlock, { once: true, signal: this.lifecycle.signal });
    this.rafId = requestAnimationFrame((time) => this.loop(time));
    // Some browsers stop animation frames in occluded windows or embedded views;
    // keep the simulation (and its server intents) ticking with a timer then. A hidden
    // tab is not drawn: nobody sees it, and drawing the whole scene there is wasted work.
    this.fallbackTimer = window.setInterval(() => {
      const now = performance.now();
      if (now - this.lastRaf > 200) this.frame(now, document.visibilityState !== 'hidden');
    }, 50);
  }

  /**
   * Loads the first map and starts the game.
   * @param root - Container element.
   * @param socket - Connected socket.
   * @param assets - Asset store (manifest loaded).
   * @param payload - `enterWorld` payload.
   */
  static async start(root: HTMLElement, socket: GameSocket, assets: AssetStore, payload: EnterWorldPayload): Promise<Game> {
    const scene = await Game.loadScene(assets, payload, payload.character.appearance);
    return new Game(root, socket, assets, scene, payload);
  }

  /** Loads a map scene with its events, the other players and the monsters. */
  private static async loadScene(assets: AssetStore, payload: MapPayload, appearance: PlayerCharacterInfo['appearance']): Promise<MapScene> {
    // The images of the previous maps may be dropped from the cache from now on, not those of this one.
    assets.beginScene();
    const scene = await MapScene.load(assets, payload.map, payload.tileset, payload.events, appearance, 48);
    for (const remote of payload.players) scene.addRemote(remote);
    await Promise.all(payload.monsters.map((m) => scene.addMonster(m)));
    return scene;
  }

  private enterScene(scene: MapScene, announce = true): void {
    this.scene = scene;
    const c = this.character;
    scene.player.locate(Math.min(c.x, scene.map.width - 1), Math.min(c.y, scene.map.height - 1));
    scene.player.direction = c.direction;
    // Only the part of the map around the player is drawn ahead: a whole large map would not fit in a phone's memory.
    scene.renderer.warmUp(scene.player.x, scene.player.y);
    this.controller.setScene(scene);
    scene.playerHidden = this.playerHidden;
    this.playMapMusic(scene);
    this.hud.setMinimapMap(scene);
    if (announce) this.hud.showMapName(scene.map.displayName);
    this.resize();
  }

  /**
   * Starts the music and the ambience a map asks for; a map that asks for
   * nothing keeps what is playing (an inside map goes on with the music of the village).
   */
  private playMapMusic(scene: MapScene): void {
    const map = scene.map;
    if (map.autoplayBgm) this.music.play('bgm', map.bgm);
    if (map.autoplayBgs) this.music.play('bgs', map.bgs);
  }

  /**
   * Switches to another map (teleport) with a fade to black.
   * @param payload - New map, position and movement epoch.
   */
  private async changeMap(payload: MapChangePayload): Promise<void> {
    const load = this.sceneChanges.begin();
    this.transferring = true;
    this.refreshFreeze();
    const fade = payload.fade !== 2;
    this.fade.classList.toggle('white', payload.fade === 1);
    if (fade) {
      this.fade.classList.add('visible');
      await new Promise((r) => window.setTimeout(r, 220));
    }
    try {
      const sameMap = payload.map.id === this.scene.map.id;
      const scene = sameMap ? this.scene : await Game.loadScene(this.assets, payload, this.character.appearance);
      if (!this.sceneChanges.isLatest(load)) return;
      this.character = { ...this.character, mapId: payload.map.id, x: payload.x, y: payload.y, direction: payload.direction };
      if (sameMap) {
        this.scene.clearOthers();
        for (const remote of payload.players) this.scene.addRemote(remote);
        await Promise.all(payload.monsters.map((m) => this.scene.addMonster(m)));
        if (!this.sceneChanges.isLatest(load)) return;
      } else {
        this.enterScene(scene);
      }
      this.controller.reject(payload.x, payload.y, payload.direction, payload.epoch);
    } finally {
      this.sceneChanges.release(load);
      if (this.sceneChanges.isLatest(load)) {
        this.setDead(0);
        // A screen faded out by an event stays black until the event fades it in.
        if (!this.screenFaded) this.fade.classList.remove('visible');
        this.transferring = false;
        this.refreshFreeze();
      }
    }
  }

  /**
   * Re-synchronises after a reconnection (the server sends `enterWorld` again).
   * @param payload - Fresh world state.
   */
  async reenter(payload: EnterWorldPayload): Promise<void> {
    this.character = payload.character;
    this.applySystem(payload.system);
    this.startedAt = Date.now();
    this.screenFaded = false;
    this.applyTint([0, 0, 0, 0], 0);
    // A new session on the server: what events had put on the screen is gone.
    this.pictures.clear();
    this.weather.clear();
    this.setTimer(null);
    this.playerHidden = false;
    this.hud.setPlayer(this.character);
    await this.changeMap({ ...payload, x: payload.character.x, y: payload.character.y, direction: payload.character.direction, epoch: 0, fade: 2 });
    this.hud.notify(t('game.reconnected'), 'check');
  }

  // --- MenuHost -------------------------------------------------------------

  player(): PlayerCharacterInfo {
    return { ...this.character, x: this.scene.player.x, y: this.scene.player.y, direction: this.scene.player.direction };
  }

  playTimeSeconds(): number {
    // Time stored for the character plus this session.
    return (this.character.playTime ?? 0) + Math.floor((Date.now() - this.startedAt) / 1000);
  }

  openBag(): void {
    this.windows.open(this.menus.bag);
  }

  openQuests(): void {
    this.windows.open(this.menus.quests);
  }

  openSkills(): void {
    this.windows.open(this.menus.skills);
  }

  currency(): string {
    return this.currencyName;
  }

  openEquipment(): void {
    this.windows.open(this.menus.equipment);
  }

  /** Name of a parameter (System terms). */
  private paramName(p: string): string {
    return this.system.params[p as ParamName] || p.toUpperCase();
  }

  private sheetHost() {
    return {
      player: () => this.player(),
      sheet: () => this.sheet,
      inventory: () => this.inventory,
      paramName: (p: string) => this.paramName(p),
      pointGains: () => this.system.statPointGains,
      allocate: (p: ParamName) => this.socket.emit('allocate', p),
      equip: (slot: EquipSlot, id: number) => this.socket.emit('equip', slot, id),
      openEquipment: () => this.openEquipment(),
    };
  }

  private commerceHost() {
    return {
      inventory: () => this.inventory,
      sheet: () => this.sheet,
      currencyName: () => this.currencyName,
      paramName: (p: string) => this.paramName(p),
      buy: (index: number, quantity: number) => this.socket.emit('shopBuy', index, quantity),
      sell: (e: { kind: 'item' | 'weapon' | 'armor'; id: number }, quantity: number) => this.socket.emit('shopSell', e.kind, e.id, quantity),
      bankMove: (e: { kind: 'item' | 'weapon' | 'armor'; id: number }, quantity: number, toBank: boolean) => this.socket.emit('bankMove', e.kind, e.id, quantity, toBank),
      bankGold: (amount: number) => this.socket.emit('bankGold', amount),
    };
  }

  openStatus(): void {
    this.windows.open(this.menus.status);
  }

  openOptions(): void {
    this.windows.open(this.menus.options);
  }

  openMap(): void {
    this.windows.open(this.menus.map);
  }

  openWindow(id: 'friends' | 'guild' | 'party' | 'admin'): void {
    this.hud.setBadge(id, false);
    this.windows.open(this.menus[id]);
  }

  isAdmin(): boolean {
    return this.role === 'admin';
  }

  /** Administrators and moderators both get an entry for the administration panel. */
  isStaff(): boolean {
    return this.role === 'admin' || this.role === 'moderator';
  }

  logout(): void {
    this.destroy();
    this.socket.disconnect();
    window.location.href = '/characters';
  }

  /** Stops timers, audio, animation frames, socket listeners and global listeners owned by this game instance. */
  destroy(): void {
    if (this.lifecycle.signal.aborted) return;
    this.lifecycle.abort();
    for (const off of this.socketOffs.splice(0)) off();
    this.input.destroy();
    this.unlistenLocale();
    window.clearInterval(this.fallbackTimer);
    window.clearTimeout(this.resourcesTimer);
    window.clearInterval(this.deathTimer);
    cancelAnimationFrame(this.rafId);
    this.music.stopAll();
    this.audio.stopFiles();
    this.deathOverlay?.remove();
    this.deathOverlay = null;
    this.menus.choice.destroy();
    this.windows.destroy();
    this.chat.destroy();
  }

  /** Opens the map editor over the game (administrators only; the server checks every request). */
  private async openEditor(): Promise<void> {
    if (this.role !== 'admin' || document.body.classList.contains('editor-open')) return;
    this.windows.closeAll();
    this.input.setSuspended(true);
    // Monsters and other players leave the character alone while the editor covers the game.
    this.socket.emit('editing', true);
    const closed = () => {
      this.input.setSuspended(false);
      this.socket.emit('editing', false);
    };
    try {
      const [{ MapEditorApp }] = await Promise.all([import('./editor/editor.js'), loadEditorStyle()]);
      await MapEditorApp.open({
        container: document.getElementById('game-root')!,
        csrf: document.getElementById('game-root')!.dataset.csrf ?? '',
        assets: this.assets,
        startMapId: this.scene.map.id,
        onClose: closed,
      });
    } catch (err) {
      console.error(err);
      closed();
      this.hud.notify(t('game.load_error'), 'info');
    }
  }

  isFullscreen(): boolean {
    return isFullscreen();
  }

  toggleFullscreen(): void {
    toggleFullscreen(() => this.hud.notify(t('touch.ios_hint'), 'info'));
  }

  // --- Interface ------------------------------------------------------------

  private toggleMainMenu(): void {
    if (this.message.active) return;
    if (this.windows.hasOpen) this.windows.closeAll();
    else this.windows.open(this.menus.main);
    this.audio.play(this.windows.hasOpen ? 'ok' : 'cancel');
  }

  private buildMenuBar(): void {
    const buttons: MenuButton[] = [
      { id: 'bag', icon: 'bag', labelKey: 'hud.menu.bag', shortcut: 'I', enabled: true, onClick: () => this.windows.toggle(this.menus.bag) },
      { id: 'character', icon: 'character', labelKey: 'hud.menu.character', shortcut: 'C', enabled: true, onClick: () => this.windows.toggle(this.menus.status) },
      { id: 'equipment', icon: 'armor', labelKey: 'hud.menu.equipment', shortcut: 'U', enabled: true, onClick: () => this.windows.toggle(this.menus.equipment) },
      { id: 'skills', icon: 'skills', labelKey: 'hud.menu.skills', shortcut: 'K', enabled: true, onClick: () => this.windows.toggle(this.menus.skills) },
      { id: 'quests', icon: 'quests', labelKey: 'hud.menu.quests', shortcut: 'J', enabled: true, onClick: () => this.windows.toggle(this.menus.quests) },
      { id: 'friends', icon: 'friends', labelKey: 'hud.menu.friends', shortcut: 'L', enabled: true, onClick: () => this.windows.toggle(this.menus.friends) },
      { id: 'guild', icon: 'guild', labelKey: 'hud.menu.guild', shortcut: 'G', enabled: true, onClick: () => this.windows.toggle(this.menus.guild) },
      { id: 'party', icon: 'party', labelKey: 'hud.menu.party', shortcut: 'P', enabled: true, onClick: () => this.windows.toggle(this.menus.party) },
      { id: 'map', icon: 'map', labelKey: 'hud.menu.map', shortcut: 'M', enabled: true, onClick: () => this.windows.toggle(this.menus.map) },
      { id: 'options', icon: 'options', labelKey: 'hud.menu.options', shortcut: 'O', enabled: true, onClick: () => this.windows.toggle(this.menus.options) },
    ];
    if (this.role === 'admin' || this.role === 'moderator') {
      buttons.push({ id: 'admin', icon: 'admin', labelKey: this.role === 'admin' ? 'hud.menu.admin' : 'hud.menu.moderation', enabled: true, onClick: () => this.windows.toggle(this.menus.admin) });
    }
    // Opening a window clears the badge of its button.
    for (const b of buttons) {
      const click = b.onClick;
      b.onClick = () => {
        this.hud.setBadge(b.id, false);
        click?.();
      };
    }
    this.hud.setMenu(buttons);
  }

  /** New names and settings of the System tab, saved in the editor while this page is open. */
  private applySystem(system: SystemPayload): void {
    this.system = system;
    this.currencyName = system.currencyName;
    setGameTerms(system);
    this.hud.refreshLabels();
    this.hud.setPlayer(this.character);
    this.menus.shop.setSellRate(system.sellRate);
    this.windows.refreshOpen();
    this.refreshHotbar();
  }

  private refreshLanguage(): void {
    this.hud.refreshLabels();
    this.chat.refreshLabels();
    this.hud.setPlayer(this.character);
    this.buildMenuBar();
    this.canvas.setAttribute('aria-label', t('game.canvas_label'));
    // Static labels, tooltips and accessible names (chat, touch controls, hotbar, minimap...).
    retranslate();
  }

  private refreshFreeze(): void {
    const dialogue = this.message.active;
    this.controller.frozen = this.windows.hasOpen || dialogue || this.transferring || this.serverBusy || Boolean(this.deathOverlay);
    this.hud.setDimmed(dialogue);
    document.body.classList.toggle('dialogue-active', dialogue);
    // An event dialogue hides the chat box: release focus from its input so keyboard controls can advance the dialogue.
    if (dialogue) {
      const active = document.activeElement as HTMLElement | null;
      if (active && typeof active.blur === 'function' && active.closest?.('.chat-box')) active.blur();
    }
  }

  // --- Network --------------------------------------------------------------

  private bindSocket(): void {
    const on = <E extends keyof ServerToClientEvents>(event: E, fn: ServerToClientEvents[E]): void => {
      this.socket.on(event, fn as never);
      this.socketOffs.push(() => this.socket.off(event, fn as never));
    };
    const onMeta = <E extends 'connect' | 'disconnect'>(event: E, fn: (...args: never[]) => void): void => {
      this.socket.on(event, fn as never);
      this.socketOffs.push(() => this.socket.off(event, fn as never));
    };
    on('busy', (busy) => {
      this.serverBusy = busy;
      this.refreshFreeze();
    });
    on('moveRejected', ({ x, y, direction, epoch }) => {
      this.sceneChanges.apply(() => this.controller.reject(x, y, direction, epoch));
    });
    on('eventUpdate', (u: EventUpdate) => {
      this.sceneChanges.apply(() => {
        if (u.view === null) {
          this.scene.removeEvent(u.id);
          return;
        }
        if (u.view) {
          void this.scene.updateEvent(u.view);
          return;
        }
        const e = this.scene.events.get(u.id);
        if (!e) return;
        if (u.direction) e.character.direction = u.direction;
        if (u.x !== undefined && u.y !== undefined) {
          this.scene.moveCharacter(e.character, u.x, u.y);
          e.view = { ...e.view, x: u.x, y: u.y };
        }
      });
    });
    on('eventsChanged', ({ views, removed }) => {
      this.sceneChanges.apply(() => {
        for (const id of removed) this.scene.removeEvent(id);
        for (const view of views) void this.scene.updateEvent(view);
      });
    });
    on('forceMove', ({ x, y, direction, epoch }) => {
      this.sceneChanges.apply(() => this.controller.force(x, y, direction, epoch));
    });
    on('effect', (effect) => {
      this.sceneChanges.apply(() => void this.playEffect(effect));
    });
    on('showMessage', (payload: MessagePayload, ack) => {
      void this.showMessage(payload).then((answer) => ack(answer));
    });
    on('quests', (journal) => this.questLog.set(journal));
    on('inventory', (inventory) => {
      this.character = { ...this.character, gold: inventory.gold };
      this.inventory = inventory;
      this.menus.bag.setInventory(inventory);
      this.refreshHotbar();
      this.menus.skills.refresh();
      this.menus.equipment.refresh();
      this.menus.shop.refresh();
      this.menus.bank.update();
      this.menus.guild.refresh();
    });
    on('sheet', (sheet) => {
      this.sheet = sheet;
      this.menus.status.refresh();
      this.menus.equipment.refresh();
    });
    on('shopOpen', (payload, ack) => {
      this.menus.shop.show(payload, () => ack());
      this.windows.open(this.menus.shop);
    });
    on('bankOpen', (payload, ack) => {
      this.menus.bank.show(payload, () => ack());
      this.windows.open(this.menus.bank);
    });
    on('bank', (payload) => this.menus.bank.update(payload));
    on('windowsClosed', () => {
      this.windows.close(this.menus.shop);
      this.windows.close(this.menus.bank);
    });
    on('chat', (message) => {
      this.chat.add(message);
      // Map messages also appear as bubbles above the writer.
      if (message.channel === 'map' && message.from && !message.action) this.bubbles.set(message.from.id, { text: message.text, until: performance.now() + 4000 + message.text.length * 40 });
      if (message.channel === 'private' && message.from?.id !== this.character.id) {
        this.audio.play('ok');
        this.hud.setBadge('friends', true);
      }
    });
    on('inspect', (data) => {
      this.menus.inspect.set(data);
      this.windows.open(this.menus.inspect);
    });
    on('friends', (data) => {
      this.friendNames = data.friends.map((f) => f.name);
      this.menus.friends.set(data);
    });
    on('friendPresence', (friend) => this.menus.friends.update(friend));
    on('emote', ({ id, balloon }) => {
      this.sceneChanges.apply(() => {
        const who = this.scene.combatant({ kind: 'player', id }, this.character.id);
        if (who) this.scene.showBalloon(-1, balloon, who);
      });
    });
    on('tradeRequest', ({ id, name }) => {
      this.menus.choice.ask(t('trade.title'), t('trade.request', { name }), [
        // Each answer names the player it is for: a newer request that came meanwhile is not answered by mistake.
        { label: t('trade.accept'), icon: 'check', onSelect: () => this.socket.emit('tradeRespond', true, id) },
        { label: t('trade.decline'), icon: 'close', onSelect: () => this.socket.emit('tradeRespond', false, id) },
        // Closing the window (cross, Escape) declines: the other player is not left waiting.
      ], () => this.socket.emit('tradeRespond', false, id));
      this.windows.open(this.menus.choice);
    });
    on('party', (view) => {
      this.menus.party.set(view);
      this.partyIds = new Set(view?.members.map((m) => m.id) ?? []);
      this.hud.setParty(view, this.character.id);
    });
    on('guild', (view) => {
      this.menus.guild.set(view);
      this.guildIds = view ? new Set(view.members.map((m) => m.id)) : null;
      this.guildTag = view?.tag ?? '';
    });
    on('playerGuild', ({ id, tag }) => {
      if (id === this.character.id) this.guildTag = tag;
      this.sceneChanges.apply(() => {
        const remote = this.scene.remotes.get(id);
        if (remote) remote.info = { ...remote.info, guild: tag || undefined };
      });
    });
    // An invitation also lights the badge of its menu button until it is answered.
    const invitation = (badge: string, title: string, text: string, answer: (accept: boolean) => void) => {
      this.hud.setBadge(badge, true);
      const reply = (accept: boolean) => {
        this.hud.setBadge(badge, false);
        answer(accept);
      };
      this.menus.choice.ask(title, text, [
        { label: t('trade.accept'), icon: 'check', onSelect: () => reply(true) },
        { label: t('trade.decline'), icon: 'close', onSelect: () => reply(false) },
        // Closing the window (cross, Escape) counts as declining: the badge goes out and the sender is told.
      ], () => reply(false));
      this.windows.open(this.menus.choice);
    };
    on('partyInvite', ({ id, name }) => invitation('party', t('party.title'), t('party.invited_by', { name }), (a) => this.socket.emit('partyRespond', a, id)));
    on('guildInvite', ({ id, name, guild }) => invitation('guild', t('guild.title'), t('guild.invited_by', { name, guild }), (a) => this.socket.emit('guildRespond', a, id)));
    on('telegraph', ({ x, y, radius, ms }) => {
      this.sceneChanges.apply(() => {
        this.scene.showTelegraph(x, y, radius, ms);
        this.audio.play('buzzer');
      });
    });
    on('lootRoll', ({ id, name, count, seconds }) => {
      const choose = (choice: 'need' | 'greed' | 'pass') => this.socket.emit('lootChoice', id, choice);
      this.menus.choice.ask(t('loot.title'), t('loot.question', { item: name, count, seconds }), [
        { label: t('loot.need'), icon: 'check', onSelect: () => choose('need') },
        { label: t('loot.greed'), icon: 'gold', onSelect: () => choose('greed') },
        { label: t('loot.pass'), icon: 'close', onSelect: () => choose('pass') },
        // Closing the window passes; a roll still waiting when it ends is dropped from the queue.
      ], () => choose('pass'), { ttlMs: seconds * 1000 });
      this.windows.open(this.menus.choice);
    });
    on('trade', (view) => {
      if (view && !this.windows.isOpen(this.menus.trade)) {
        this.menus.trade.set(view);
        this.windows.open(this.menus.trade);
      } else {
        this.menus.trade.set(view);
      }
    });
    on('playerUpdate', (update) => {
      this.character = { ...this.character, ...update };
      this.hud.setPlayer(this.character);
      if (update.mp !== undefined) this.refreshHotbar();
      this.menus.status.refresh();
    });
    on('roleChanged', ({ role }) => {
      this.role = role;
      // The administration window and its menu entries follow the new role.
      if (role !== 'admin' && role !== 'moderator' && this.windows.isOpen(this.menus.admin)) this.windows.close(this.menus.admin);
      this.buildMenuBar();
      this.hud.notify(t('notify.role_changed', { role: tDynamic(`auth.role.${role}`) }));
      this.audio.play('ok');
    });
    on('systemUpdate', (system) => this.applySystem(system));
    on('resourcesChanged', () => {
      // A file uploaded in the editor after this page loaded: an event may show or play it now.
      window.clearTimeout(this.resourcesTimer);
      this.resourcesTimer = window.setTimeout(() => void this.assets.refresh().catch(() => undefined), RESOURCES_REFRESH_MS + Math.random() * RESOURCES_REFRESH_SPREAD_MS);
    });
    on('skills', (payload) => {
      this.skills = payload;
      const now = performance.now();
      for (const [id, ms] of Object.entries(payload.cooldowns)) {
        const skill = payload.skills.find((s) => s.id === Number(id));
        this.cooldowns.set(Number(id), { end: now + ms, total: Math.max(ms, (skill?.cooldown ?? 0) * 1000) });
      }
      this.refreshHotbar();
      this.menus.skills.refresh();
    });
    on('cooldown', ({ skillId, ms }) => this.cooldowns.set(skillId, { end: performance.now() + ms, total: ms }));
    on('monsterSpawned', (m) => {
      this.sceneChanges.apply(() => void this.scene.addMonster(m));
    });
    on('monsterRemoved', ({ id, died }) => {
      this.sceneChanges.apply(() => this.scene.removeMonster(id, died));
    });
    on('monstersMoved', (moves) => {
      this.sceneChanges.apply(() => {
        for (const [id, x, y, d] of moves) this.scene.moveMonster(id, x, y, d);
      });
    });
    on('combatAction', (action) => {
      this.sceneChanges.apply(() => {
        const user = this.scene.combatant(action.actor, this.character.id);
        if (!user) return;
        this.autoTarget(action.actor, action.targets);
        if (action.actor.kind !== 'player' || action.actor.id !== this.character.id) user.direction = action.direction;
        if (action.animation) {
          const target = action.targets[0] ?? { x: user.x, y: user.y };
          void this.playEffect({ kind: 'animation', target: -1, ...action.animation }, { realX: target.x, realY: target.y });
        } else {
          this.scene.showAction(user, action);
          this.audio.play(action.skillId ? 'ok' : 'cursor');
        }
      });
    });
    on('damage', (views) => {
      this.sceneChanges.apply(() => {
        for (const view of views) {
          const who = this.scene.combatant(view.target, this.character.id);
          if (who) this.scene.showDamage(who, view, t('combat.miss'), this.options.values.showDamage);
          if (view.kind === 'hp_damage' && view.target.kind === 'player' && view.target.id === this.character.id) this.audio.play('buzzer');
        }
      });
    });
    on('playerDied', ({ seconds }) => this.setDead(seconds));
    on('notify', (n) => {
      this.hud.notify(tDynamic(n.key, n.params), n.icon);
      this.audio.play(n.key.startsWith('error.') ? 'buzzer' : 'ok');
    });
    // An announcement the player must see (a restart soon...): a window to close.
    on('announcement', ({ text }) => {
      if (typeof text !== 'string') return;
      this.audio.play('ok');
      void noticeDialog({ title: t('notify.announce_title'), message: text });
    });
    on('playerJoined', (remote) => {
      this.sceneChanges.apply(() => this.scene.addRemote(remote));
    });
    on('playerLeft', ({ id }) => {
      this.sceneChanges.apply(() => this.scene.removeRemote(id));
    });
    on('playersMoved', (moves) => {
      this.sceneChanges.apply(() => {
        for (const [id, x, y, d] of moves) if (id !== this.character.id) this.scene.moveRemote(id, x, y, d);
      });
    });
    on('outOfSight', (ids) => {
      this.sceneChanges.apply(() => this.scene.outOfSight(ids));
    });
    on('mapChange', (payload) => {
      void this.changeMap(payload).catch((err: unknown) => {
        console.error(err);
        this.hud.notify(t('game.load_error'), 'info');
      });
    });
    // Live edit from the editor: rebuild the map in place, at the position the
    // server gives (it moves players left outside a shrunk map) and with its epoch.
    on('mapUpdated', (payload) => {
      const load = this.sceneChanges.begin();
      void Game.loadScene(this.assets, payload, this.character.appearance)
        .then((scene) => {
          if (!this.sceneChanges.isLatest(load)) return;
          this.character = { ...this.character, x: payload.x, y: payload.y, direction: payload.direction };
          this.enterScene(scene, false);
          this.controller.reject(payload.x, payload.y, payload.direction, payload.epoch);
        })
        .catch((err: unknown) => {
          console.error(err);
          this.hud.notify(t('game.load_error'), 'info');
        })
        .finally(() => this.sceneChanges.release(load));
    });
    on('errorMessage', (e) => this.hud.notify(tDynamic(e.key, e.params), 'info'));
    onMeta('disconnect', (reason: string) => {
      // A close wanted by the server (kick, ban, replaced session) is not retried: the page explains it.
      if (reason !== 'io client disconnect' && reason !== 'io server disconnect') this.hud.setConnectionLost(true);
    });
    onMeta('connect', () => this.hud.setConnectionLost(false));
  }

  private async showMessage(payload: MessagePayload): Promise<number> {
    const face = payload.faceName ? await this.assets.image('faces', payload.faceName) : null;
    const done = this.message.show(payload, face);
    this.refreshFreeze();
    const answer = await done;
    this.refreshFreeze();
    return answer;
  }

  /**
   * Screen colour tone: a multiplied layer darkens, a screen layer lightens,
   * and gray desaturates the map (the interface is not affected).
   */
  private applyTint(tone: [number, number, number, number], ms: number): void {
    const [r, g, b, gray] = tone;
    const duration = `${Math.max(0, ms)}ms`;
    for (const layer of [this.tintDark, this.tintLight]) layer.style.transitionDuration = duration;
    this.tintDark.style.backgroundColor = `rgb(${255 + Math.min(0, r)}, ${255 + Math.min(0, g)}, ${255 + Math.min(0, b)})`;
    this.tintLight.style.backgroundColor = `rgb(${Math.max(0, r)}, ${Math.max(0, g)}, ${Math.max(0, b)})`;
    this.canvas.style.transition = `filter ${duration}`;
    this.canvas.style.filter = gray > 0 ? `grayscale(${Math.round((gray / 255) * 100)}%)` : '';
  }

  /** Shows or hides the knocked-out veil (`seconds` 0 hides it). */
  private setDead(seconds: number): void {
    window.clearInterval(this.deathTimer);
    this.deathTimer = 0;
    this.deathOverlay?.remove();
    this.deathOverlay = null;
    this.refreshFreeze();
    if (seconds <= 0) return;
    this.windows.closeAll();
    this.input.clear();
    this.controller.cancelPath();
    const counter = el('span', { text: String(seconds) });
    this.deathOverlay = el('div', { className: 'death-overlay' }, [
      el('div', { className: 'skin-window' }, [el('strong', { text: t('combat.knocked_out') }), el('span', { text: `${t('combat.respawn_in')} ` }), counter]),
    ]);
    this.canvas.parentElement?.append(this.deathOverlay);
    this.refreshFreeze();
    let left = seconds;
    this.deathTimer = window.setInterval(() => {
      left--;
      counter.textContent = String(Math.max(0, left));
      if (left <= 0 || !this.deathOverlay) {
        window.clearInterval(this.deathTimer);
        this.deathTimer = 0;
      }
    }, 1000);
  }

  /** Remaining cooldown fraction of a hotbar slot (0 = ready). */
  private slotCooldown(slot: HotbarSlot | undefined, now: number): number {
    if (slot?.kind !== 'skill') return 0;
    const c = this.cooldowns.get(slot.id);
    if (!c || now >= c.end) return 0;
    return (c.end - now) / Math.max(1, c.total);
  }

  /** Rebuilds the hotbar (desktop) and the skill buttons (touch screens). */
  private refreshHotbar(): void {
    const entries = Array.from({ length: 8 }, (_, i) => {
      const slot = this.skills.hotbar[i];
      if (!slot) return null;
      if (slot.kind === 'skill') {
        const skill = this.skills.skills.find((s) => s.id === slot.id);
        return skill ? { icon: skill.icon, label: skill.name, disabled: this.character.mp < skill.mpCost } : null;
      }
      const item = this.inventory.entries.find((e) => e.kind === 'item' && e.id === slot.id);
      return item ? { icon: item.icon, label: item.name, count: item.quantity, disabled: !item.usable } : null;
    });
    const use = (i: number) => this.useHotbar(i);
    this.hud.setHotbar(entries, use, (i, drop) => this.dropOnHotbar(i, drop));
    this.touch.setSkills(entries, use);
  }

  /** Uses the content of a hotbar slot. */
  private useHotbar(index: number): void {
    if (this.windows.hasOpen || this.message.active || this.deathOverlay) return;
    const slot = this.skills.hotbar[index];
    if (!slot) return;
    if (slot.kind === 'skill') this.useSkill(slot.id);
    else if (this.inventory.entries.some((e) => e.kind === 'item' && e.id === slot.id)) this.socket.emit('useItem', slot.id);
  }

  private useSkill(id: number): void {
    const now = performance.now();
    if (this.slotCooldown({ kind: 'skill', id }, now) > 0) {
      const seconds = Math.ceil(((this.cooldowns.get(id)?.end ?? now) - now) / 1000);
      this.hud.notify(tDynamic('error.combat.skill_cooldown', { seconds }));
      this.audio.play('buzzer');
      return;
    }
    this.faceTarget();
    this.socket.emit('useSkill', id);
  }

  /**
   * Turns towards the selected monster before an attack or a skill when it stands on the same row or column
   * (the server hits what is in front of the player, so a selected target is what gets hit).
   */
  private faceTarget(): void {
    const target = this.target;
    if (target?.kind !== 'monster') return;
    const m = this.scene.monsters.get(target.id);
    const player = this.scene.player;
    if (!m || m.dying) return;
    const { dx, dy } = this.scene.delta(player.x, player.y, m.character.x, m.character.y);
    if ((dx === 0) === (dy === 0)) return;
    const direction = dx === 0 ? (dy > 0 ? 2 : 8) : dx > 0 ? 6 : 4;
    if (player.direction === direction) return;
    player.direction = direction;
    this.socket.emit('turn', direction);
  }

  /**
   * Drag and drop on the hotbar: a skill or item placed on a slot (and removed
   * from any other), two slots swapped, or a slot dragged out and emptied.
   */
  private dropOnHotbar(index: number, drop: HotbarDrop): void {
    const next = this.skills.hotbar.slice(0, HOTBAR_SIZE);
    while (next.length < HOTBAR_SIZE) next.push(null);
    if ('from' in drop) {
      if (drop.from < 0 || drop.from >= HOTBAR_SIZE || drop.from === index) return;
      if (index < 0) next[drop.from] = null;
      else [next[index], next[drop.from]] = [next[drop.from] ?? null, next[index] ?? null];
    } else if (index >= 0) {
      for (let i = 0; i < next.length; i++) if (next[i]?.kind === drop.slot.kind && next[i]?.id === drop.slot.id) next[i] = null;
      next[index] = drop.slot;
    }
    this.saveHotbar(next);
  }

  /** Saves a new hotbar (shown at once, stored by the server). */
  private saveHotbar(slots: HotbarSlot[]): void {
    this.skills = { ...this.skills, hotbar: slots };
    this.socket.emit('setHotbar', slots);
    this.refreshHotbar();
    this.menus.skills.refresh();
  }

  /** Normal attack (keyboard), at most every 250 ms (the server has its own attack delay). */
  private attack(): void {
    const now = performance.now();
    if (now - this.lastAttack < 250 || this.windows.hasOpen || this.message.active || this.deathOverlay) return;
    this.lastAttack = now;
    this.faceTarget();
    this.socket.emit('attack');
  }

  /** Plays an effect requested by an event (balloon, animation, sound, screen effects). */
  private async playEffect(effect: EffectPayload, anchor?: { realX: number; realY: number }): Promise<void> {
    if (effect.kind === 'balloon') {
      this.scene.showBalloon(effect.target, effect.balloon);
    } else if (effect.kind === 'animation') {
      const sheet = effect.sheet ? await this.assets.image('animations', effect.sheet) : null;
      this.scene.showAnimation(effect.target, sheet, effect.frameCount, effect.frameSize, effect.fps, anchor);
      const sound = effect.sound ? this.assets.url('se', effect.sound) : null;
      if (sound) this.audio.playFile(sound, 90, 100);
    } else if (effect.kind === 'se') {
      const url = this.assets.url('se', effect.name);
      if (url) this.audio.playFile(url, effect.volume, effect.pitch);
      else this.audio.play('ok');
    } else if (effect.kind === 'screenFade') {
      this.screenFaded = effect.out;
      this.fade.classList.remove('white');
      this.fade.style.transitionDuration = `${effect.ms}ms`;
      this.fade.classList.toggle('visible', effect.out);
      window.setTimeout(() => (this.fade.style.transitionDuration = ''), effect.ms);
    } else if (effect.kind === 'tint') {
      this.applyTint(effect.tone, effect.ms);
    } else if (effect.kind === 'flash') {
      const [r, g, b, a] = effect.color;
      const flash = this.flash;
      flash.style.transition = 'none';
      flash.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      flash.style.opacity = String(a / 255);
      void flash.offsetWidth; // start the fade from the full colour
      flash.style.transition = `opacity ${effect.ms}ms linear`;
      flash.style.opacity = '0';
    } else if (effect.kind === 'shake') {
      this.shake = { until: performance.now() + effect.ms, power: effect.power, speed: effect.speed };
    } else if (effect.kind === 'music') {
      if (effect.channel === 'me') this.music.playJingle(effect);
      else this.music.play(effect.channel, effect);
    } else if (effect.kind === 'musicFade') {
      this.music.stop(effect.channel, effect.ms);
    } else if (effect.kind === 'musicMemory') {
      if (effect.save) this.music.save();
      else this.music.resume();
    } else if (effect.kind === 'stopSe') {
      this.audio.stopFiles();
    } else if (effect.kind === 'picture') {
      this.pictures.show(effect.id, effect.name, effect.origin, { x: effect.x, y: effect.y, scaleX: effect.scaleX, scaleY: effect.scaleY, opacity: effect.opacity }, effect.blend);
    } else if (effect.kind === 'movePicture') {
      this.pictures.move(effect.id, effect.origin, { x: effect.x, y: effect.y, scaleX: effect.scaleX, scaleY: effect.scaleY, opacity: effect.opacity }, effect.blend, effect.ms, effect.easing);
    } else if (effect.kind === 'rotatePicture') {
      this.pictures.rotate(effect.id, effect.speed);
    } else if (effect.kind === 'tintPicture') {
      this.pictures.tint(effect.id, effect.tone, effect.ms);
    } else if (effect.kind === 'erasePicture') {
      this.pictures.erase(effect.id);
    } else if (effect.kind === 'weather') {
      this.weather.set(effect.type, effect.power, effect.ms);
    } else if (effect.kind === 'timer') {
      this.setTimer(effect.seconds);
    } else if (effect.kind === 'scrollMap') {
      this.scene.scrollMap(effect.direction, effect.distance, effect.speed);
    } else if (effect.kind === 'transparent') {
      this.playerHidden = effect.on;
      this.scene.playerHidden = effect.on;
    } else if (effect.kind === 'parallax') {
      await this.scene.setParallax(effect.name, effect.loopX, effect.loopY, effect.sx, effect.sy);
    } else {
      // Fade out and back in (inn...).
      this.fade.classList.remove('white');
      this.fade.classList.add('visible');
      await new Promise((r) => window.setTimeout(r, effect.ms / 2));
      if (!this.screenFaded) this.fade.classList.remove('visible');
    }
  }

  /** Starts (seconds left) or stops (`null`) the timer shown at the top of the screen. */
  private setTimer(seconds: number | null): void {
    this.timerEnd = seconds === null ? null : performance.now() + seconds * 1000;
    this.timerBox.classList.toggle('hidden', seconds === null);
    this.updateTimer();
  }

  private updateTimer(): void {
    if (this.timerEnd === null) return;
    const left = Math.max(0, Math.ceil((this.timerEnd - performance.now()) / 1000));
    const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (this.timerBox.textContent !== text) this.timerBox.textContent = text;
    this.timerBox.classList.toggle('ending', left <= 10);
  }

  /** Horizontal offset of the screen shake at this frame, in CSS pixels. */
  private shakeOffset(): number {
    const shake = this.shake;
    if (!shake) return 0;
    const now = performance.now();
    if (now >= shake.until) {
      this.shake = null;
      return 0;
    }
    return Math.round(Math.sin((now / 1000) * shake.speed * 12) * shake.power * 1.5);
  }

  // --- Input ----------------------------------------------------------------

  private bindPointer(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      // Clicking the map returns keyboard focus from the chat input (or any HUD control) to the game.
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && active !== this.canvas && typeof active.blur === 'function' && !active.closest?.('.game-window, .modal')) {
        active.blur();
      }
      // On a phone, a touch on the game closes the open chat first (it does not walk or target meanwhile).
      if (this.chat.openOnTouch) {
        this.chat.close();
        return;
      }
      if (this.windows.hasOpen || this.message.active || this.deathOverlay) return;
      const rect = this.canvas.getBoundingClientRect();
      const px = (e.clientX - rect.left) / this.zoom;
      const py = (e.clientY - rect.top) / this.zoom;
      const cell = this.scene.cellAt(px, py);
      if (!cell) return;
      // A click on a monster selects it (target frame).
      const monster = [...this.scene.monsters.values()].find((m) => !m.dying && m.character.x === cell.x && (m.character.y === cell.y || m.character.y === cell.y + 1));
      if (monster) {
        this.target = { kind: 'monster', id: monster.view.id };
        return;
      }
      // A click on another player selects it and offers the actions on it.
      const remote = [...this.scene.remotes.values()].find((r) => r.character.x === cell.x && (r.character.y === cell.y || r.character.y === cell.y + 1));
      if (remote) {
        this.target = { kind: 'player', id: remote.info.id };
        this.playerActions(remote.info.id, remote.info.name);
        return;
      }
      this.target = null;
      // Characters are taller than a cell: a click on the head of the one standing below targets it.
      const fraction = (py + this.scene.cameraY) / this.scene.tileSize - cell.y;
      const target = fraction > 0.5 && !this.scene.solidEventAt(cell.x, cell.y) && this.scene.solidEventAt(cell.x, cell.y + 1, true) ? { x: cell.x, y: cell.y + 1 } : cell;
      this.controller.walkTo(target.x, target.y);
    });
  }

  /** A party invitation is useless for someone already in one's party. */
  private canInviteParty(id: number): boolean {
    return !this.partyIds.has(id);
  }

  /** A guild invitation needs a guild of one's own, and a player who is not already in it. */
  private canInviteGuild(id: number): boolean {
    return this.guildIds !== null && !this.guildIds.has(id);
  }

  /** Actions on another player (clicked in the world). */
  private playerActions(id: number, name: string): void {
    this.menus.choice.ask(name, '', [
      { label: t('chat.menu.whisper'), icon: 'chat', onSelect: () => this.chat.focus(`/w ${name} `) },
      { label: t('chat.menu.trade'), icon: 'gold', onSelect: () => this.socket.emit('tradeRequest', id) },
      { label: t('chat.menu.friend'), icon: 'friends', onSelect: () => this.socket.emit('friendAdd', name) },
      ...(this.canInviteParty(id) ? [{ label: t('party.invite'), icon: 'party' as const, onSelect: () => this.socket.emit('partyInvite', id) }] : []),
      ...(this.canInviteGuild(id) ? [{ label: t('guild.invite'), icon: 'guild' as const, onSelect: () => this.socket.emit('guildInvite', id) }] : []),
      { label: t('chat.menu.inspect'), icon: 'character', onSelect: () => this.socket.emit('inspect', id) },
      { label: t('chat.menu.ignore'), icon: 'close', onSelect: () => this.socket.emit('ignore', name) },
      { label: t('chat.menu.report'), icon: 'bell', onSelect: () => void this.reportPlayer(id, name) },
      // Opened by the player: shown at once, a question waiting for an answer comes back after it.
    ], null, { now: true });
    this.windows.open(this.menus.choice);
  }

  /** Reports a player to the moderators, with a reason typed by the player. */
  private async reportPlayer(id: number, name: string): Promise<void> {
    const reason = (await promptDialog({ title: t('chat.menu.report'), message: t('chat.report_prompt', { name }), ok: t('chat.menu.report'), maxLength: MAX_REPORT_LENGTH }))?.trim();
    if (reason) this.socket.emit('report', id, reason.slice(0, MAX_REPORT_LENGTH));
  }

  private bindShortcuts(): void {
    // Enter opens the chat input (it still confirms dialogues and windows, and triggers an event the player is facing).
    window.addEventListener(
      'keydown',
      (e) => {
        if ((e.code !== 'Enter' && e.code !== 'NumpadEnter') || this.chat.typing || this.message.active || this.windows.hasOpen) return;
        if (document.body.classList.contains('editor-open') || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
        if (!this.controller.frozen && this.scene.hasActionEvent()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.chat.focus();
      },
      { capture: true, signal: this.lifecycle.signal },
    );
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || this.message.active || document.body.classList.contains('editor-open')) return;
      // Window shortcuts follow the letter printed on the key (M is not where it is on AZERTY);
      // layouts without Latin letters fall back to the key position.
      const letter = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : '';
      // Holding the attack key keeps attacking.
      if (letter === 'f') {
        this.attack();
        return;
      }
      if (e.repeat) return;
      const digit = /^Digit([1-8])$/.exec(e.code);
      if (digit) {
        this.useHotbar(Number(digit[1]) - 1);
        return;
      }
      if (letter === 'c') this.windows.toggle(this.menus.status);
      else if (letter === 'u') this.windows.toggle(this.menus.equipment);
      else if (letter === 'm') this.windows.toggle(this.menus.map);
      else if (letter === 'i') this.windows.toggle(this.menus.bag);
      else if (letter === 'j') this.windows.toggle(this.menus.quests);
      else if (letter === 'k') this.windows.toggle(this.menus.skills);
      else if (letter === 'l') this.windows.toggle(this.menus.friends);
      else if (letter === 'g') this.windows.toggle(this.menus.guild);
      else if (letter === 'p') this.windows.toggle(this.menus.party);
      else if (letter === 'o') this.windows.toggle(this.menus.options);
      else if (e.code === 'F11' && fullscreenSupported()) {
        e.preventDefault();
        this.toggleFullscreen();
      }
    }, { signal: this.lifecycle.signal });
  }

  // --- Loop -----------------------------------------------------------------

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.dpr = window.devicePixelRatio || 1;
    const auto = Math.max(1, Math.min(Math.floor(w / (17 * 48)), Math.floor(h / (11 * 48))));
    this.zoom = this.options.values.zoom || auto;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    // The hotbar and the menu bar cover the bottom of the screen on a computer (not on a phone).
    const covered = [...document.querySelectorAll('.hotbar, .menu-bar')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
    const inset = covered.length > 0 ? h - Math.min(...covered.map((r) => r.top)) : 0;
    this.scene.bottomInset = Math.min(Math.max(0, inset), h * 0.4) / this.zoom;
    this.scene.resize(w / this.zoom, h / this.zoom);
  }

  private update(): void {
    const input = this.input;
    if (this.message.active) {
      this.message.update(input);
    } else if (this.windows.hasOpen) {
      // Cancel closes the top window (going back one level); the menu key is not used here.
      input.consume('menu');
      this.windows.handleInput(input);
    } else if (input.consume('menu')) {
      input.consume('cancel');
      // On a phone, B closes the open chat before it opens the menu.
      if (this.chat.openOnTouch) this.chat.close();
      else this.toggleMainMenu();
    }
    input.numberEntry = this.message.asksNumber;
    this.refreshFreeze();
    this.controller.update();
    input.endFrame();
    this.scene.update();
    this.pictures.update();
    const { width, height } = this.viewSize();
    this.weather.update(width, height);
  }

  /** Size of the screen in pixels before the zoom (the unit of pictures and weather). */
  private viewSize(): { width: number; height: number } {
    return { width: window.innerWidth / this.zoom, height: window.innerHeight / this.zoom };
  }

  private render(alpha = 1): void {
    const ctx = this.ctx;
    const now = performance.now();
    const fractions = Array.from({ length: 8 }, (_, i) => this.slotCooldown(this.skills.hotbar[i], now));
    this.hud.setHotbarCooldowns(fractions);
    this.touch.setCooldowns(fractions);
    ctx.setTransform(this.dpr * this.zoom, 0, 0, this.dpr * this.zoom, Math.round(this.shakeOffset() * this.dpr * this.zoom), 0);
    ctx.imageSmoothingEnabled = false;
    this.scene.render(ctx, alpha);
    const { width, height } = this.viewSize();
    this.weather.draw(ctx, width, height);
    this.pictures.draw(ctx);
    this.updateTimer();
    if (this.options.values.showNames) {
      this.drawName(this.scene.player, this.character.name, this.guildTag, alpha);
      for (const { info, character } of this.scene.remotes.values()) this.drawName(character, info.name, info.guild, alpha);
    }
    if (this.options.values.showBubbles) this.drawBubbles(now, alpha);
    this.hud.drawMinimap(this.scene, alpha);
    this.hud.setTarget(this.targetInfo());
  }

  /**
   * Selects a target from a combat action when none is chosen: the monster hit
   * by the player, or the monster attacking the player.
   */
  private autoTarget(actor: { kind: 'player' | 'monster'; id: number }, cells: { x: number; y: number }[]): void {
    const self = actor.kind === 'player' && actor.id === this.character.id;
    if (self) {
      const hit = [...this.scene.monsters.values()].find((m) => !m.dying && cells.some((c) => c.x === m.character.x && c.y === m.character.y));
      if (hit) this.target = { kind: 'monster', id: hit.view.id };
    } else if (actor.kind === 'monster' && !this.target && cells.some((c) => c.x === this.scene.player.x && c.y === this.scene.player.y)) {
      this.target = { kind: 'monster', id: actor.id };
    }
  }

  /** What the target frame shows (and forgets a target that is gone). */
  private targetInfo(): TargetInfo | null {
    const target = this.target;
    if (target?.kind === 'monster') {
      const m = this.scene.monsters.get(target.id);
      if (m && !m.dying) return { name: m.view.name, sub: '', hp: m.hp, maxHp: m.maxHp };
    } else if (target?.kind === 'player') {
      const r = this.scene.remotes.get(target.id);
      if (r) return { name: r.info.name, sub: r.info.guild ? `<${r.info.guild}>` : '' };
    }
    this.target = null;
    return null;
  }

  /** Chat bubbles above the characters who spoke on the map channel. */
  private drawBubbles(now: number, alpha = 1): void {
    const ctx = this.ctx;
    for (const [id, bubble] of this.bubbles) {
      if (now > bubble.until) {
        this.bubbles.delete(id);
        continue;
      }
      const c = this.scene.combatant({ kind: 'player', id }, this.character.id);
      if (!c) continue;
      const T = this.scene.tileSize;
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      // Long messages wrap (4 lines at most) instead of being squeezed into one line.
      const lines = wrapText(ctx, bubble.text, 236, 4);
      const w = Math.min(260, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14);
      const h = 6 + lines.length * 14;
      const rx = c.renderX(alpha);
      const ry = c.renderY(alpha);
      const shift = this.scene.wrapShift(rx, ry);
      const x = Math.round(rx * T + T / 2 - this.scene.cameraX - w / 2 + shift.x);
      const y = Math.round(ry * T - T * 0.95 - this.scene.cameraY - 4 - h + shift.y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = 'rgba(20, 30, 60, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.moveTo(x + w / 2 - 5, y + h);
      ctx.lineTo(x + w / 2, y + h + 6);
      ctx.lineTo(x + w / 2 + 5, y + h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a2140';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 3 + 7 + i * 14, w - 10));
    }
  }

  private drawName(c: MapScene['player'], name: string, guild?: string, alpha = 1): void {
    const ctx = this.ctx;
    const T = this.scene.tileSize;
    if (c === this.scene.player && this.playerHidden) return;
    const rx = c.renderX(alpha);
    const ry = c.renderY(alpha);
    const shift = this.scene.wrapShift(rx, ry);
    const x = Math.round(rx * T + T / 2 - this.scene.cameraX + shift.x);
    const y = Math.round(ry * T + T + 10 - this.scene.cameraY + shift.y);
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, x, y);
    if (guild) {
      // The guild tag under the name.
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.strokeText(`<${guild}>`, x, y + 13);
      ctx.fillStyle = '#9be38f';
      ctx.fillText(`<${guild}>`, x, y + 13);
    }
  }

  private loop(time: number): void {
    if (this.lifecycle.signal.aborted) return;
    this.lastRaf = performance.now();
    this.frame(time);
    if (!this.lifecycle.signal.aborted) this.rafId = requestAnimationFrame((t2) => this.loop(t2));
  }

  /**
   * Runs the pending fixed updates and draws one frame.
   * @param draw - Whether to draw it (nothing is drawn for a hidden tab: only the simulation goes on).
   */
  private frame(time: number, draw = true): void {
    if (this.lastTime === 0) this.lastTime = time;
    const dt = time - this.lastTime;
    this.lastTime = time;
    // Snap near-60 Hz display intervals (e.g. 16.55–16.80 ms) to exact FRAME_MS so a 60 Hz
    // monitor never suffers periodic 0-tick / 2-tick micro-stutter from clock beat drift.
    const step = dt > FRAME_MS * 0.85 && dt < FRAME_MS * 1.15 ? FRAME_MS : Math.min(250, Math.max(0, dt));
    this.accumulator += step;
    while (this.accumulator >= FRAME_MS) {
      this.update();
      this.accumulator -= FRAME_MS;
    }
    // Avoid keeping a tiny residual accumulator on 60 Hz screens after snapping.
    if (step === FRAME_MS && this.accumulator < 1) this.accumulator = 0;
    if (!draw) return;
    const alpha = Math.min(1, Math.max(0, this.accumulator / FRAME_MS));
    this.render(alpha);
  }

  /** Direction helper for tests and debugging. */
  get playerDirection(): Direction {
    return this.scene.player.direction;
  }
}
