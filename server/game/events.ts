/**
 * @file Running events for players: page conditions, triggers (action,
 * touch, automatic, parallel), the interpreter host (what each command does
 * to the world), move routes and the autonomous movement of events.
 *
 * Everything here works on one player's copies of the events (see
 * map-runtime.ts): a route moving an NPC, a balloon or an erased event is
 * seen by that player only, while switches and variables declared global
 * affect everybody.
 */
import { EQUIP_SLOTS, expForLevel, paramAt, type CommonEventData } from '../../shared/database.js';
import { QuestStatus, RouteCmd, Trigger, questStatusMatches, type EventCommand, type EventConditions, type MoveRoute, type SelfSwitch } from '../../shared/events.js';
import type { EffectPayload, EventUpdate, MessagePayload } from '../../shared/protocol.js';
import { DEFAULT_SETTINGS, type Direction } from '../../shared/settings.js';
import { REGION_LAYER, deltaX, deltaY, isValidPosition, tileAt, type LoopMap } from '../../shared/map.js';
import { terrainTagAt } from '../../shared/passability.js';
import { MAX_EXP, selfSwitchKey, type CharacterProgress } from '../db/progression.js';
import { runCommands, type CharacterRef, type InterpreterHost } from '../events/interpreter.js';
import { evaluateScript, runScript, type ScriptState } from '../events/sandbox.js';
import { MapRuntime, type EventInstance, type EventSet } from './map-runtime.js';
import { experienceRange } from './player-info.js';
import type { PlayerSession, World } from './world.js';

/** Longest time a message may stay open before the run gives up. */
const MESSAGE_TIMEOUT_MS = 30 * 60_000;
/** Minimum pause between two iterations of a parallel event. */
const PARALLEL_MIN_MS = 100;
/** Minimum pause between two runs of an automatic event that stays active. */
const AUTORUN_MIN_MS = 200;
/**
 * Pause before an event stopped as a runaway loop (a loop without "Wait") runs again for the same
 * player, doubled each time it happens again in a row, up to the maximum: a content mistake costs
 * a few runs per minute instead of keeping the server busy for every player on the map.
 */
const RUNAWAY_PAUSE_MS = 1000;
const RUNAWAY_MAX_PAUSE_MS = 30_000;
/**
 * How long a step of a move route may stay blocked while the run that started it freezes the player:
 * the player cannot step aside, so the step is given up instead of freezing the player for good.
 */
const BLOCKED_STEP_GIVE_UP_MS = 3000;
/** Duration of a balloon icon. */
const BALLOON_MS = 1000;
/** Player walking speed. */
const PLAYER_SPEED = 4;

/** Milliseconds to walk one cell at a move speed (1–6). */
export function stepMs(speed: number): number {
  return ((256 / 2 ** speed) * 1000) / 60;
}

/**
 * Direction from one cell towards another (largest axis first).
 * @param map - Map of the cells: on a looping map the shortest way may go through an edge.
 */
function towards(fromX: number, fromY: number, toX: number, toY: number, map?: LoopMap): Direction {
  const dx = map ? deltaX(map, fromX, toX) : toX - fromX;
  const dy = map ? deltaY(map, fromY, toY) : toY - fromY;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 6 : 4;
  return dy > 0 ? 2 : dy < 0 ? 8 : dx > 0 ? 6 : 4;
}

const reverse = (d: Direction): Direction => (10 - d) as Direction;
const RIGHT: Record<Direction, Direction> = { 2: 4, 4: 8, 8: 6, 6: 2 };
const LEFT: Record<Direction, Direction> = { 2: 6, 6: 8, 8: 4, 4: 2 };
const DIRS: Direction[] = [2, 4, 6, 8];
const randomDir = (): Direction => DIRS[Math.floor(Math.random() * 4)]!;

/** Something a move route can move: an event copy or the player. */
interface RouteActor {
  state(): { x: number; y: number; direction: Direction };
  speed(): number;
  nextMoveAt(): number;
  setNextMoveAt(at: number): void;
  /** Tries one step; returns `false` when blocked. */
  step(d: Direction): boolean;
  turn(d: Direction): void;
  /** Applies a setting command (speed, flags, image, sound). */
  setting(code: number, params: unknown[]): void;
}

/** Active move route running on an event copy or a player. */
interface ActiveRoute {
  key: string;
  token: number;
  promise: Promise<void>;
  /** Set while any freezing event run is awaiting this route (enables blocked-step timeout). */
  freezing?: string;
}

/** Context of one run of a command list. */
interface RunContext {
  p: PlayerSession;
  /** Event running the commands (null for common events started on their own). */
  event: EventInstance | null;
  mapId: number;
  eventId: number;
  /** Map generation the run started on (targets on that map stop being valid after a transfer). */
  gen: number;
  /** Move routes started by this run, for "wait for completion". */
  routes: Promise<void>[];
  /** Set when a command of this run moved or re-faced the running event itself. */
  movedSelf?: boolean;
  /** Set if an external disruption (map reload/transfer, death) aborted the run. */
  aborted?: boolean;
  /** Name of the run in the server log when it freezes the player (every run but parallel ones). */
  freezing?: string;
  /** Extra condition for the run to go on (parallel events stop when their page changes). */
  valid: () => boolean;
  /**
   * The run is finished even if the player leaves in the middle (see `server/events/interpreter.ts`):
   * set for the runs that freeze the player (action, touch, automatic), never for parallel ones.
   */
  finishWithoutPlayer?: boolean;
}

/** Event execution for every player. */
export class EventRunner {
  /** Parallel runs in progress, per character (keys `e<id>` / `c<id>`). */
  private readonly parallels = new Map<number, Set<string>>();
  /** Runs that go on if their player leaves, per character: the session they run for and how many. */
  private readonly finishing = new Map<number, { p: PlayerSession; runs: number }>();
  /** Earliest time the next automatic event of a character may start (runaway protection). */
  private readonly nextAutorun = new Map<number, number>();
  /** Current pause of each character's automatic events after runaway loops in a row. */
  private readonly autorunPenalty = new Map<number, number>();
  /** Events already reported as runaway loops in the server log (once each). */
  private readonly reported = new Set<string>();
  /** Event instances currently in "event touch" contact with their player. */
  private readonly touching = new WeakSet<EventInstance>();
  private readonly autorunTimers = new Map<number, NodeJS.Timeout>();
  /** Active move route on each event copy or player session. */
  private readonly activeRoutes = new WeakMap<EventInstance | PlayerSession, ActiveRoute>();
  /** Event copies with an active move route, per character (an event that never moves by itself may be moved by one). */
  private readonly routedEvents = new Map<number, Set<EventInstance>>();
  /** Copies with a page that moves by itself, per set of copies (a player gets a new set at each map entry or reload). */
  private readonly movers = new WeakMap<EventSet, EventInstance[]>();
  /** Earliest time a player's next route step may start. */
  private readonly playerNextMoveAt = new Map<number, number>();
  /** Resolvers of map-bound sleeps and prompts, woken up when a player's map changes or reloads. */
  private readonly mapSleeps = new Map<number, Set<() => void>>();

  constructor(private readonly world: World) {}

  private get ctx() {
    return this.world.ctx;
  }

  // --- Conditions and triggers ------------------------------------------------

  /** Tells whether page conditions hold for a player. */
  conditionsHold(p: PlayerSession, e: EventInstance, c: EventConditions): boolean {
    const w = this.world;
    if (c.switch1Valid && !w.getSwitch(p, c.switch1Id)) return false;
    if (c.switch2Valid && !w.getSwitch(p, c.switch2Id)) return false;
    if (c.variableValid && w.getVariable(p, c.variableId) < c.variableValue) return false;
    if (c.selfSwitchValid && !p.progress.selfSwitches.has(selfSwitchKey(p.mapId, e.def.id, c.selfSwitchCh))) return false;
    if (c.itemValid && this.ctx.inventory.quantity(p.characterId, 'item', c.itemId) < 1) return false;
    if (c.levelValid === true && p.level < (c.level ?? 1)) return false;
    if (c.questValid === true) {
      const id = c.questId ?? 0;
      const status = this.world.quests.status(p, id);
      const wanted = c.questStatus ?? QuestStatus.InProgress;
      if (!questStatusMatches(status, wanted)) return false;
      if (wanted === QuestStatus.InProgress && (p.progress.quests.get(id)?.step ?? 0) < (c.questStep ?? 0)) return false;
    }
    return true;
  }

  /** Commands of an active common event with a trigger, or `null`. */
  private commonList(p: PlayerSession, id: number, trigger: 'autorun' | 'parallel'): EventCommand[] | null {
    const ce = this.ctx.gameData.get('commonEvent', id);
    if (!ce || ce.trigger !== trigger) return null;
    if (ce.switchId > 0 && !this.world.getSwitch(p, ce.switchId)) return null;
    return ce.list;
  }

  /** Starts the parallel events that are active and not running, then the first automatic event. */
  startTriggers(p: PlayerSession): void {
    if (!this.world.isLive(p)) return;
    const running = this.parallels.get(p.characterId) ?? new Set<string>();
    this.parallels.set(p.characterId, running);
    for (const e of p.events.values()) {
      const key = `e${e.def.id}`;
      if (running.has(key) || MapRuntime.page(e)?.trigger !== Trigger.Parallel) continue;
      const page = MapRuntime.page(e)!;
      void this.parallel(p, key, () => (p.events.get(e.def.id) === e && MapRuntime.page(e) === page ? page.list : null), e);
    }
    for (const ce of this.ctx.gameData.values('commonEvent')) {
      const key = `c${ce.id}`;
      if (running.has(key) || !this.commonList(p, ce.id, 'parallel')) continue;
      void this.parallel(p, key, () => this.commonList(p, ce.id, 'parallel'), null);
    }
    if (p.busy || this.autorunTimers.has(p.characterId)) return;
    let auto: EventInstance | undefined;
    for (const e of p.events.values()) {
      if (MapRuntime.page(e)?.trigger !== Trigger.Autorun) continue;
      auto = e;
      break;
    }
    let common: CommonEventData | null = null;
    if (!auto) {
      for (const ce of this.ctx.gameData.values('commonEvent')) {
        if (!this.commonList(p, ce.id, 'autorun')) continue;
        common = ce;
        break;
      }
    }
    if (!auto && !common) return;
    // An automatic event that stays active re-runs; space the runs so a
    // forgotten switch cannot spin the server.
    const delay = Math.max(0, (this.nextAutorun.get(p.characterId) ?? 0) - Date.now());
    const timer = setTimeout(() => {
      // A failure is logged: thrown from a timer, it would stop the whole server.
      try {
        if (this.autorunTimers.get(p.characterId) === timer) this.autorunTimers.delete(p.characterId);
        if (!this.world.isLive(p) || p.busy) return;
        if (auto && p.events.get(auto.def.id) === auto && MapRuntime.page(auto)?.trigger === Trigger.Autorun) void this.run(p, auto);
        else if (common) {
          const list = this.commonList(p, common.id, 'autorun');
          if (list) void this.runCommon(p, list, common.id);
        }
      } catch (err) {
        console.error('[brindiwanko] autorun failed', err);
      }
    }, delay);
    timer.unref();
    this.autorunTimers.set(p.characterId, timer);
  }

  /** Forgets what is kept for a player who left the game. */
  forget(characterId: number): void {
    this.resetMap(characterId);
    this.routedEvents.delete(characterId);
  }

  /**
   * Story progress of a character that left while one of its events was still being finished
   * without it, or `undefined`. A new session of that character goes on from this very progress
   * (not from the database), so that it sees what the end of the event changes.
   */
  departedProgress(characterId: number): CharacterProgress | undefined {
    const entry = this.finishing.get(characterId);
    return entry && !this.world.isLive(entry.p) ? entry.p.progress : undefined;
  }

  /**
   * Resets map-bound state of a player (entering another map or reloading an edited map):
   * detaches the previous parallel-event set so new triggers can start right away, cancels
   * any stale autorun timer from the previous map, and wakes pending map-bound sleeps and prompts.
   */
  resetMap(characterId: number): void {
    const autorun = this.autorunTimers.get(characterId);
    if (autorun) {
      clearTimeout(autorun);
      this.autorunTimers.delete(characterId);
    }
    this.nextAutorun.delete(characterId);
    this.autorunPenalty.delete(characterId);
    this.parallels.delete(characterId);
    this.playerNextMoveAt.delete(characterId);
    this.abortPrompts(characterId);
  }

  /** Wakes pending sleeps and message prompts for a character (map change, reload, or knockout). */
  abortPrompts(characterId: number): void {
    const sleeps = this.mapSleeps.get(characterId);
    if (sleeps) {
      this.mapSleeps.delete(characterId);
      for (const wake of [...sleeps]) wake();
    }
  }

  /** Sleeps for `ms`, or resolves early if the player's map changes or is reloaded. */
  private sleepMap(p: PlayerSession, gen: number, ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      if (p.mapGen !== gen || !this.world.isLive(p)) {
        resolve();
        return;
      }
      let set = this.mapSleeps.get(p.characterId);
      if (!set) this.mapSleeps.set(p.characterId, (set = new Set()));
      const done = () => {
        clearTimeout(timer);
        set?.delete(done);
        if (set && set.size === 0 && this.mapSleeps.get(p.characterId) === set) this.mapSleeps.delete(p.characterId);
        resolve();
      };
      const timer = setTimeout(done, ms);
      timer.unref();
      set.add(done);
    });
  }

  /**
   * Notes the end of an automatic run: the next one waits the usual pause, or a growing one after a
   * runaway loop (which is reported once in the server log).
   */
  private autorunEnded(p: PlayerSession, finished: boolean, source: string): void {
    if (!this.world.isLive(p)) return;
    const penalty = finished ? 0 : Math.min(RUNAWAY_MAX_PAUSE_MS, (this.autorunPenalty.get(p.characterId) ?? RUNAWAY_PAUSE_MS / 2) * 2);
    if (penalty) this.autorunPenalty.set(p.characterId, penalty);
    else this.autorunPenalty.delete(p.characterId);
    if (!finished) this.reportRunaway(source);
    this.nextAutorun.set(p.characterId, Date.now() + Math.max(AUTORUN_MIN_MS, penalty));
  }

  /** Logs once that an event was stopped as a runaway loop, so that its creator can add a wait. */
  private reportRunaway(source: string): void {
    if (this.reported.has(source)) return;
    this.reported.add(source);
    console.warn(`[events] ${source} was stopped: it ran too many commands without a pause (a loop without "Wait"?); it runs again less often`);
  }

  /** Logs once that a blocked step of an event's move route was given up, so that its creator can tick "Skip if cannot move". */
  private reportBlockedStep(source: string): void {
    const key = `blocked step: ${source}`;
    if (this.reported.has(key)) return;
    this.reported.add(key);
    console.warn(`[events] ${source}: a step of a move route stayed blocked while the player was frozen; it was given up (tick "Skip if cannot move" on that route)`);
  }

  /** Runs an event's active page for a player (action, touch or automatic trigger). */
  async run(p: PlayerSession, e: EventInstance): Promise<void> {
    const page = MapRuntime.page(e);
    if (!page || p.busy || e.locked) return;
    this.world.setBusy(p, true);
    this.world.trade.cancel(p);
    e.locked = true;
    const gen = p.mapGen;
    const startPage = e.pageIndex;
    const prelock = e.direction;
    const turned = !e.directionFix && page.trigger === Trigger.Action;
    if (turned) {
      // Face the player while talking.
      e.direction = towards(e.x, e.y, p.x, p.y, this.world.mapRuntime(p.mapId)?.map);
      if (e.direction !== prelock) p.socket.emit('eventUpdate', { id: e.def.id, direction: e.direction });
    }
    const mapId = p.mapId;
    const ctx: RunContext = { p, event: e, mapId, eventId: e.def.id, gen, routes: [], valid: () => p.mapGen === ctx.gen && !p.combat.dead, freezing: `map ${mapId}, event ${e.def.id}`, finishWithoutPlayer: true };
    const entry = this.finishing.get(p.characterId);
    if (entry?.p === p) entry.runs++;
    else this.finishing.set(p.characterId, { p, runs: 1 });
    let finished = true;
    try {
      finished = await runCommands(page.list, this.host(ctx));
    } finally {
      e.locked = false;
      // Talking to an event (or touching it) fulfils "talk to" objectives.
      if (page.trigger <= Trigger.EventTouch && this.world.isLive(p)) this.world.quests.onTalk(p, mapId, e.def.id);
      // Only restore the pre-talk facing if the event stayed on the same page: switching pages (or erasing the
      // event) during the run already applied the new page's own direction, which must not be overwritten.
      if (turned && !ctx.movedSelf && p.mapGen === gen && e.pageIndex === startPage && e.direction !== prelock && p.events.get(e.def.id) === e) {
        e.direction = prelock;
        if (this.world.isLive(p)) p.socket.emit('eventUpdate', { id: e.def.id, direction: prelock });
      }
      if (page.trigger === Trigger.Autorun) this.autorunEnded(p, finished, `map ${mapId}, event ${e.def.id}`);
      else if (!finished) this.reportRunaway(`map ${mapId}, event ${e.def.id}`);
      // Finished without its player, the run's story changes still reach the database; an error must not leak locks.
      try {
        this.ctx.progression.flush(p.characterId, p.progress);
      } catch (err) {
        console.error(`[brindiwanko] flushing progress of character #${p.characterId} after event failed`, err);
      }
      const mine = this.finishing.get(p.characterId);
      if (mine?.p === p && --mine.runs <= 0) this.finishing.delete(p.characterId);
      this.world.setBusy(p, false);
      this.world.refreshEvents(p);
      // A new session of the character, started meanwhile, shares this progress: refresh its events, bag and gold.
      const now = this.world.player(p.characterId);
      if (now && now !== p) {
        this.world.refreshEvents(now);
        this.world.pushInventory(now);
        now.socket.emit('playerUpdate', { gold: this.ctx.inventory.gold(now.characterId) });
      }
    }
  }

  /**
   * Runs the commands of a common event for a player (automatic trigger, item or skill effect).
   * @param id - Number of the common event (named in the server log if it never pauses).
   */
  async runCommonList(p: PlayerSession, list: EventCommand[], id = 0): Promise<void> {
    return this.runCommon(p, list, id);
  }

  /** Runs an automatic common event (finishes state changes even if the player disconnects mid-dialogue). */
  private async runCommon(p: PlayerSession, list: EventCommand[], id: number): Promise<void> {
    if (p.busy) return;
    this.world.setBusy(p, true);
    this.world.trade.cancel(p);
    const ctx: RunContext = { p, event: null, mapId: p.mapId, eventId: 0, gen: p.mapGen, routes: [], valid: () => p.mapGen === ctx.gen && !p.combat.dead, freezing: `common event ${id}`, finishWithoutPlayer: true };
    const entry = this.finishing.get(p.characterId);
    if (entry?.p === p) entry.runs++;
    else this.finishing.set(p.characterId, { p, runs: 1 });
    let finished = true;
    try {
      finished = await runCommands(list, this.host(ctx));
    } finally {
      this.autorunEnded(p, finished, `common event ${id}`);
      try {
        this.ctx.progression.flush(p.characterId, p.progress);
      } catch (err) {
        console.error(`[brindiwanko] flushing progress of character #${p.characterId} after common event failed`, err);
      }
      const mine = this.finishing.get(p.characterId);
      if (mine?.p === p && --mine.runs <= 0) this.finishing.delete(p.characterId);
      this.world.setBusy(p, false);
      this.world.refreshEvents(p);
      const now = this.world.player(p.characterId);
      if (now && now !== p) {
        this.world.refreshEvents(now);
        this.world.pushInventory(now);
        now.socket.emit('playerUpdate', { gold: this.ctx.inventory.gold(now.characterId) });
      }
    }
  }

  /** Runs a parallel event over and over while its page (or switch) stays active. */
  private async parallel(p: PlayerSession, key: string, current: () => EventCommand[] | null, e: EventInstance | null): Promise<void> {
    const running = this.parallels.get(p.characterId)!;
    running.add(key);
    const gen = p.mapGen;
    let penalty = 0;
    try {
      while (this.world.isLive(p) && p.mapGen === gen) {
        const list = current();
        if (!list) break;
        const started = Date.now();
        const finished = await runCommands(list, this.host({ p, event: e, mapId: p.mapId, eventId: e?.def.id ?? 0, gen, routes: [], valid: () => p.mapGen === gen && current() === list }));
        penalty = finished ? 0 : Math.min(RUNAWAY_MAX_PAUSE_MS, penalty ? penalty * 2 : RUNAWAY_PAUSE_MS);
        if (!finished) this.reportRunaway(e ? `map ${p.mapId}, event ${e.def.id}` : `common event ${key.slice(1)}`);
        await this.sleepMap(p, gen, Math.max(PARALLEL_MIN_MS - (Date.now() - started), 16, penalty));
      }
    } finally {
      running.delete(key);
      // A disconnected player may already have reconnected with a new set of runs.
      if (running.size === 0 && this.parallels.get(p.characterId) === running) this.parallels.delete(p.characterId);
    }
  }

  // --- Interpreter host -------------------------------------------------------

  /** Resolves a character reference of a run: the player, the running event or another event. */
  private target(run: RunContext, ref: CharacterRef): EventInstance | 'player' | null {
    if (ref < 0) return 'player';
    if (run.p.mapGen !== run.gen) return null;
    if (ref === 0) return run.event;
    return run.p.events.get(ref) ?? null;
  }

  /** Copy of the player's state given to scripts. */
  private scriptState(run: RunContext): ScriptState {
    const { p } = run;
    const w = this.world;
    // Every value read like the events read it (`getVariable`, `getSwitch`): a personal value left over under the
    // id of a global variable must not hide it, and the switches of the player's instance are there too.
    const variables: Record<number, number> = {};
    for (const id of new Set([...p.progress.variables.keys(), ...w.global.variables.keys()])) {
      const value = w.getVariable(p, id);
      if (value !== 0) variables[id] = value;
    }
    const switches: Record<number, boolean> = {};
    for (const id of new Set([...p.progress.switches, ...w.global.switches, ...(w.instances.of(p)?.switches ?? [])])) if (w.getSwitch(p, id)) switches[id] = true;
    const selfSwitches: Record<string, boolean> = {};
    for (const letter of ['A', 'B', 'C', 'D'] as const) selfSwitches[letter] = p.progress.selfSwitches.has(selfSwitchKey(run.mapId, run.eventId, letter));
    const items: Record<number, number> = {};
    for (const row of this.ctx.inventory.list(p.characterId)) if (row.kind === 'item') items[row.id] = row.quantity;
    return { variables, switches, selfSwitches, gold: this.ctx.inventory.gold(p.characterId), level: p.level, items, player: { name: p.name, mapId: p.mapId, x: p.x, y: p.y } };
  }

  /** Builds what the interpreter uses to act on the world for one run. */
  private host(run: RunContext): InterpreterHost {
    const { p } = run;
    const w = this.world;
    const ctx = this.ctx;
    const emitEffect = (effect: EffectPayload) => p.socket.emit('effect', effect);
    const targetId = (t: EventInstance | 'player') => (t === 'player' ? 0 : t.def.id);
    return {
      isActive: () => {
        if (!w.isLive(p)) return false;
        if (!run.valid()) {
          run.aborted = true;
          return false;
        }
        return true;
      },
      finishWithoutPlayer: () => run.finishWithoutPlayer === true && !w.isLive(p) && !p.combat.dead && !run.aborted,
      showMessage: (message: MessagePayload) => this.ask(p, message),
      playerName: () => p.name,
      currencyName: () => w.currencyName(),

      getSwitch: (id) => w.getSwitch(p, id),
      setSwitch: (id, on) => w.setSwitch(p, id, on),
      getVariable: (id) => w.getVariable(p, id),
      setVariable: (id, value) => w.setVariable(p, id, value),
      batch: (fn) => w.batchRefresh(fn),
      getSelfSwitch: (letter) => p.progress.selfSwitches.has(selfSwitchKey(run.mapId, run.eventId, letter)),
      setSelfSwitch: (letter: SelfSwitch, on) => {
        if (run.eventId <= 0) return;
        if (p.progress.selfSwitches.has(selfSwitchKey(run.mapId, run.eventId, letter)) === on) return;
        ctx.progression.setSelfSwitch(p.characterId, p.progress, run.mapId, run.eventId, letter, on);
        w.refreshEvents(p);
      },

      gold: () => ctx.inventory.gold(p.characterId),
      level: () => p.level,
      exp: () => p.xp,
      vitals: () => ({ hp: p.hp, mp: p.mp }),
      itemCount: (kind, id, includeEquipped) => {
        let n = ctx.inventory.quantity(p.characterId, kind, id);
        if (includeEquipped && kind !== 'item') for (const eq of ctx.progression.equipment(p.characterId).values()) if (eq.kind === kind && eq.id === id) n++;
        return n;
      },
      mapId: () => p.mapId,
      characterState: (ref) => {
        const t = this.target(run, ref);
        if (!t) return null;
        return t === 'player' ? { x: p.x, y: p.y, direction: p.direction } : { x: t.x, y: t.y, direction: t.direction };
      },
      questStatus: (id) => ({ status: w.quests.status(p, id), step: p.progress.quests.get(id)?.step ?? 0 }),

      changeGold: (delta) => void w.changeGold(p, delta),
      changeItems: (kind, id, delta) => void w.changeItems(p, kind, id, delta),
      changeHp: (delta, allowDeath) => {
        const { maxHp } = w.maxVitals(p);
        p.hp = Math.max(allowDeath ? 0 : 1, Math.min(maxHp, p.hp + delta));
        p.socket.emit('playerUpdate', { hp: p.hp });
        w.combat.knockOutIfDown(p);
      },
      changeMp: (delta) => {
        const { maxMp } = w.maxVitals(p);
        p.mp = Math.max(0, Math.min(maxMp, p.mp + delta));
        p.socket.emit('playerUpdate', { mp: p.mp });
      },
      recoverAll: () => this.recoverAll(p),
      changeExp: (delta, show) => this.setExp(p, p.xp + delta, show),
      changeLevel: (delta, show) => {
        const cls = ctx.gameData.get('class', p.classId);
        const maxLevel = ctx.settings.get('maxLevel', DEFAULT_SETTINGS.maxLevel);
        const level = Math.max(1, Math.min(maxLevel, p.level + delta));
        this.setExp(p, cls ? expForLevel(cls, level) : 0, show, level);
      },
      changeEquipment: (slotIndex, itemId) => {
        const slot = EQUIP_SLOTS[slotIndex];
        if (!slot) return;
        let error: string | null;
        if (itemId > 0) {
          const kind = slot === 'weapon' ? 'weapon' : 'armor';
          // Same rules as equipping from the equipment window: the slot, and the types the class may use.
          if (w.sheet.fits(p, slot, itemId)) return;
          error = ctx.progression.equip(p.characterId, slot, { kind, id: itemId }, w.sheet.room());
        } else {
          error = ctx.progression.equip(p.characterId, slot, null, w.sheet.room());
        }
        if (error) {
          // An item the player does not have is simply not equipped; a full bag is worth telling.
          if (error === 'error.bag.full') p.socket.emit('notify', { key: error });
          return;
        }
        w.pushInventory(p);
        w.sheet.statsChanged(p);
      },
      transfer: (mapId, x, y, direction, fade) => {
        const ok = w.transfer(p, mapId, x, y, direction, fade);
        if (ok) run.gen = p.mapGen;
        return ok;
      },
      moveRoute: (ref, route) => {
        const t = this.target(run, ref);
        if (!t) return Promise.resolve();
        if (t === run.event) run.movedSelf = true;
        const done = this.route(p, run.gen, t, route, run.freezing);
        if (!route.repeat) run.routes.push(done);
        return done;
      },
      waitForMovement: async () => {
        await Promise.all(run.routes);
        run.routes.length = 0;
      },
      showAnimation: async (ref, animationId, wait) => {
        const t = this.target(run, ref);
        const anim = ctx.gameData.get('animation', animationId);
        if (!t || !anim) return;
        emitEffect({ kind: 'animation', target: targetId(t), sheet: anim.sheet, frameCount: anim.frameCount, frameSize: anim.frameSize, fps: anim.fps, sound: anim.sound });
        if (wait) await this.sleepMap(p, p.mapGen, (anim.frameCount / Math.max(1, anim.fps)) * 1000);
      },
      showBalloon: async (ref, balloonId, wait) => {
        const t = this.target(run, ref);
        if (!t) return;
        emitEffect({ kind: 'balloon', target: targetId(t), balloon: Math.max(1, Math.min(15, balloonId)) });
        if (wait) await this.sleepMap(p, p.mapGen, BALLOON_MS);
      },
      eraseEvent: () => {
        if (run.event && p.mapGen === run.gen) {
          run.event.erased = true;
          w.refreshEvents(p);
        }
      },
      playSe: (se) => emitEffect({ kind: 'se', ...se }),
      wait: (ms) => this.sleepMap(p, p.mapGen, ms),
      notify: (text) => p.socket.emit('notify', { key: 'notify.custom', params: { text } }),
      quest: (command, questId, step) => w.quests.command(p, command, questId, step),
      screen: async (effect, wait) => {
        emitEffect(effect);
        if (wait) await this.sleepMap(p, p.mapGen, effect.ms);
      },
      effect: (effect) => emitEffect(effect),
      setTimer: (seconds) => {
        p.timerEnd = seconds === null ? undefined : Date.now() + seconds * 1000;
        emitEffect({ kind: 'timer', seconds });
      },
      timer: () => (p.timerEnd === undefined ? null : Math.max(0, Math.ceil((p.timerEnd - Date.now()) / 1000))),
      setEventLocation: (ref, cell, direction) => {
        const t = this.target(run, ref);
        const runtime = w.mapRuntime(p.mapId);
        if (!t || t === 'player' || !runtime) return;
        const send = (e: EventInstance) => p.socket.emit('eventUpdate', { id: e.def.id, x: e.x, y: e.y, direction: e.direction });
        if ('swapWith' in cell) {
          const other = this.target(run, cell.swapWith);
          if (!other || other === 'player' || other === t) return;
          [t.x, t.y, other.x, other.y] = [other.x, other.y, t.x, t.y];
          send(other);
        } else {
          const at = runtime.wrap(cell.x, cell.y);
          if (!isValidPosition(runtime.map, at.x, at.y)) return;
          t.x = at.x;
          t.y = at.y;
        }
        if (direction && !t.directionFix) {
          t.direction = direction;
          if (t === run.event) run.movedSelf = true;
        }
        send(t);
      },
      locationInfo: (info, x, y) => {
        const runtime = w.mapRuntime(p.mapId);
        if (!runtime) return 0;
        const at = runtime.wrap(x, y);
        if (!isValidPosition(runtime.map, at.x, at.y)) return 0;
        if (info === 0) return terrainTagAt(runtime.map, runtime.flags, at.x, at.y);
        if (info === 1) return MapRuntime.firstEventAt(p.events, at.x, at.y)?.def.id ?? 0;
        if (info >= 2 && info <= 5) return tileAt(runtime.map, at.x, at.y, info - 2);
        if (info === 6) return tileAt(runtime.map, at.x, at.y, REGION_LAYER);
        return 0;
      },
      inn: async (price) => {
        if (ctx.inventory.gold(p.characterId) < price) {
          p.socket.emit('notify', { key: 'error.inn.not_enough_gold', params: { currency: w.currencyName() } });
          return;
        }
        const gen = p.mapGen;
        emitEffect({ kind: 'fade', ms: 1200 });
        await this.sleepMap(p, gen, 600);
        if (!w.isLive(p) || p.combat.dead || p.mapGen !== gen) return;
        if (ctx.inventory.gold(p.characterId) < price) {
          p.socket.emit('notify', { key: 'error.inn.not_enough_gold', params: { currency: w.currencyName() } });
          return;
        }
        if (price > 0) w.changeGold(p, -price);
        this.recoverAll(p);
        await this.sleepMap(p, gen, 600);
        if (w.isLive(p) && !p.combat.dead && p.mapGen === gen) p.socket.emit('notify', { key: 'notify.inn_rested' });
      },
      setRespawn: (point) => {
        const target = point ?? { mapId: p.mapId, x: p.x, y: p.y };
        const runtime = w.mapRuntime(target.mapId);
        if (runtime && target.x >= 0 && target.y >= 0 && target.x < runtime.map.width && target.y < runtime.map.height) ctx.progression.setRespawn(p.characterId, target.mapId, target.x, target.y);
      },
      shop: (goods, purchaseOnly) => w.sheet.openShop(p, goods, purchaseOnly),
      bank: () => w.sheet.openBank(p),
      battle: async (enemyId) => {
        if (!w.combat.ambush(p, enemyId)) p.socket.emit('notify', { key: 'notify.battle_no_room' });
      },
      commonEvent: (id) => ctx.gameData.get('commonEvent', id)?.list ?? null,
      runScript: (code) => runScript(code, this.scriptState(run)),
      evaluate: (expression) => evaluateScript(expression, this.scriptState(run)),
    };
  }

  /**
   * Sends a message to the player and waits for the answer, or `null` when none comes: the player
   * disconnects, or leaves the message waiting for 30 minutes (a question is then cancelled, never
   * answered with its first choice). The timer is cleared as soon as one of them comes: a timer of
   * the socket library would stay for its 30 minutes after a disconnection, holding the closed
   * socket (and a test run) with it.
   * @param timeoutMs - How long the answer is waited for (tests shorten it).
   */
  ask(p: PlayerSession, message: MessagePayload, timeoutMs = MESSAGE_TIMEOUT_MS): Promise<number | null> {
    if (!this.world.isLive(p)) return Promise.resolve(null);
    return new Promise<number | null>((resolve) => {
      let settled = false;
      let sleeps = this.mapSleeps.get(p.characterId);
      if (!sleeps) this.mapSleeps.set(p.characterId, (sleeps = new Set()));
      const onAbort = () => settle(null);
      const settle = (answer: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        p.socket.off('disconnect', onAbort);
        sleeps?.delete(onAbort);
        if (sleeps && sleeps.size === 0 && this.mapSleeps.get(p.characterId) === sleeps) this.mapSleeps.delete(p.characterId);
        resolve(answer);
      };
      const timer = setTimeout(() => settle(null), timeoutMs).unref();
      sleeps.add(onAbort);
      p.socket.once('disconnect', onAbort);
      p.socket.emit('showMessage', message, (a: unknown) => settle(Number.isInteger(a) ? Number(a) : 0));
    });
  }

  /** Restores HP and MP to their maximum. */
  private recoverAll(p: PlayerSession): void {
    const { maxHp, maxMp } = this.world.maxVitals(p);
    p.hp = maxHp;
    p.mp = maxMp;
    p.socket.emit('playerUpdate', { hp: p.hp, mp: p.mp });
  }

  /**
   * Sets the experience of a character and derives its level from its class curve.
   * @param level - Forced level (level commands), otherwise computed from the experience.
   */
  setExp(p: PlayerSession, xp: number, showLevelUp: boolean, level?: number): void {
    const cls = this.ctx.gameData.get('class', p.classId);
    const maxLevel = this.ctx.settings.get('maxLevel', DEFAULT_SETTINGS.maxLevel);
    const exp = Math.max(0, Math.min(MAX_EXP, Math.floor(xp)));
    let newLevel = level ?? 1;
    if (level === undefined && cls) while (newLevel < maxLevel && expForLevel(cls, newLevel + 1) <= exp) newLevel++;
    const before = p.level;
    if (exp > p.xp) this.world.guilds.memberGainedExp(p, exp - p.xp);
    p.xp = exp;
    p.level = newLevel;
    this.ctx.progression.setLevel(p.characterId, p.level, p.xp);
    // A lower level gives fewer points to distribute: those spent beyond them are taken back.
    const takenBack = p.level < before ? this.world.sheet.fitAllocation(p) : 0;
    if (takenBack > 0) p.socket.emit('notify', { key: 'notify.points_taken_back', params: { count: takenBack } });
    this.world.combat.invalidate(p);
    const { maxHp, maxMp } = this.world.maxVitals(p);
    p.hp = Math.min(p.hp, maxHp);
    p.mp = Math.min(p.mp, maxMp);
    p.socket.emit('playerUpdate', { xp: p.xp, level: p.level, maxHp, maxMp, hp: p.hp, mp: p.mp, ...experienceRange(this.ctx, cls, p.level) });
    if (p.level !== before) this.world.guilds.memberPresenceChanged(p);
    if (showLevelUp && p.level > before) p.socket.emit('notify', { key: 'notify.level_up', params: { level: p.level } });
    if (p.level !== before) {
      this.world.combat.levelChanged(p, before);
      this.world.sheet.push(p);
      this.world.refreshEvents(p);
    }
  }

  // --- Move routes ------------------------------------------------------------

  /** Route actor for one of the player's event copies. */
  private eventActor(p: PlayerSession, e: EventInstance): RouteActor {
    const runtime = this.world.mapRuntime(p.mapId);
    const send = (update: Omit<EventUpdate, 'id'>) => p.socket.emit('eventUpdate', { id: e.def.id, ...update });
    return {
      state: () => ({ x: e.x, y: e.y, direction: e.direction }),
      speed: () => e.moveSpeed,
      nextMoveAt: () => e.nextMoveAt,
      setNextMoveAt: (at) => {
        e.nextMoveAt = at;
      },
      step: (d) => {
        if (!e.directionFix) e.direction = d;
        if (!runtime || !runtime.canEventStep(p.events, e, d, p)) {
          send({ direction: e.direction });
          return false;
        }
        ({ x: e.x, y: e.y } = runtime.next(e.x, e.y, d));
        send({ x: e.x, y: e.y, direction: e.direction });
        return true;
      },
      turn: (d) => {
        if (e.directionFix || e.direction === d) return;
        e.direction = d;
        send({ direction: d });
      },
      setting: (code, params) => {
        if (code === RouteCmd.Speed) e.moveSpeed = Math.max(1, Math.min(6, Number(params[0]) || 3));
        else if (code === RouteCmd.WalkAnimeOn || code === RouteCmd.WalkAnimeOff) e.walkAnime = code === RouteCmd.WalkAnimeOn;
        else if (code === RouteCmd.StepAnimeOn || code === RouteCmd.StepAnimeOff) e.stepAnime = code === RouteCmd.StepAnimeOn;
        else if (code === RouteCmd.DirFixOn || code === RouteCmd.DirFixOff) e.directionFix = code === RouteCmd.DirFixOn;
        else if (code === RouteCmd.ThroughOn || code === RouteCmd.ThroughOff) e.through = code === RouteCmd.ThroughOn;
        else if (code === RouteCmd.Image) {
          e.characterName = String(params[0] ?? '').slice(0, 200);
          e.characterIndex = Math.max(0, Math.min(7, Number(params[1]) || 0));
          e.tileId = 0;
        } else if (code === RouteCmd.PlaySe) {
          const se = (params[0] ?? {}) as { name?: unknown };
          if (typeof se.name === 'string' && se.name) p.socket.emit('effect', { kind: 'se', name: se.name, volume: 90, pitch: 100, pan: 0 });
          return;
        } else return;
        send({ view: MapRuntime.view(e) });
      },
    };
  }

  /** Route actor for the player itself. */
  private playerActor(p: PlayerSession): RouteActor {
    let through = false;
    let speed = PLAYER_SPEED;
    return {
      state: () => ({ x: p.x, y: p.y, direction: p.direction }),
      speed: () => speed,
      nextMoveAt: () => this.playerNextMoveAt.get(p.characterId) ?? 0,
      setNextMoveAt: (at) => {
        this.playerNextMoveAt.set(p.characterId, at);
      },
      step: (d) => {
        const runtime = this.world.mapRuntime(p.mapId);
        const next = runtime?.next(p.x, p.y, d);
        const nx = next?.x ?? p.x;
        const ny = next?.y ?? p.y;
        const inside = runtime !== undefined && isValidPosition(runtime.map, nx, ny);
        if (!inside || (!through && !runtime.canStep(p.events, p.x, p.y, d))) {
          this.world.forceMove(p, p.x, p.y, d);
          return false;
        }
        this.world.forceMove(p, nx, ny, d);
        return true;
      },
      turn: (d) => {
        if (p.direction !== d) this.world.forceMove(p, p.x, p.y, d);
      },
      setting: (code, params) => {
        if (code === RouteCmd.Speed) speed = Math.max(1, Math.min(6, Number(params[0]) || PLAYER_SPEED));
        else if (code === RouteCmd.ThroughOn || code === RouteCmd.ThroughOff) through = code === RouteCmd.ThroughOn;
        else if (code === RouteCmd.PlaySe) {
          const se = (params[0] ?? {}) as { name?: unknown };
          if (typeof se.name === 'string' && se.name) p.socket.emit('effect', { kind: 'se', name: se.name, volume: 90, pitch: 100, pan: 0 });
        }
      },
    };
  }

  /**
   * Executes one route command.
   * @returns The time to wait before the next command, or -1 when a step was blocked.
   */
  private routeCommand(p: PlayerSession, actor: RouteActor, code: number, params: unknown[]): number {
    const s = actor.state();
    const map = this.world.mapRuntime(p.mapId)?.map;
    const step = (d: Direction) => (actor.step(d) ? stepMs(actor.speed()) : -1);
    switch (code) {
      case RouteCmd.MoveDown: return step(2);
      case RouteCmd.MoveLeft: return step(4);
      case RouteCmd.MoveRight: return step(6);
      case RouteCmd.MoveUp: return step(8);
      case RouteCmd.MoveRandom: return step(randomDir());
      case RouteCmd.MoveToward: {
        // Next to the player (or on its cell), the character has arrived: it faces the player instead of
        // walking into it again and again (a route waiting for that step would never end).
        if (map && Math.abs(deltaX(map, s.x, p.x)) + Math.abs(deltaY(map, s.y, p.y)) <= 1) {
          if (s.x !== p.x || s.y !== p.y) actor.turn(towards(s.x, s.y, p.x, p.y, map));
          return 0;
        }
        return step(towards(s.x, s.y, p.x, p.y, map));
      }
      case RouteCmd.MoveAway: return step(reverse(towards(s.x, s.y, p.x, p.y, map)));
      case RouteCmd.MoveForward: return step(s.direction);
      case RouteCmd.MoveBackward: {
        // Steps back while keeping the facing.
        const facing = s.direction;
        const ms = step(reverse(facing));
        actor.turn(facing);
        return ms;
      }
      case RouteCmd.Wait: return Math.min(600_000, Math.max(0, Number(params[0]) || 0) * (1000 / 60));
      case RouteCmd.TurnDown: actor.turn(2); return 0;
      case RouteCmd.TurnLeft: actor.turn(4); return 0;
      case RouteCmd.TurnRight: actor.turn(6); return 0;
      case RouteCmd.TurnUp: actor.turn(8); return 0;
      case RouteCmd.Turn90R: actor.turn(RIGHT[s.direction]); return 0;
      case RouteCmd.Turn90L: actor.turn(LEFT[s.direction]); return 0;
      case RouteCmd.Turn180: actor.turn(reverse(s.direction)); return 0;
      case RouteCmd.TurnRandom: actor.turn(randomDir()); return 0;
      case RouteCmd.TurnToward: actor.turn(towards(s.x, s.y, p.x, p.y, map)); return 0;
      case RouteCmd.TurnAway: actor.turn(reverse(towards(s.x, s.y, p.x, p.y, map))); return 0;
      default:
        actor.setting(code, params);
        return 0;
    }
  }

  /**
   * Starts or continues a move route on the player or one of its event copies.
   * Only one forced route runs on a target at a time: calling `SetMoveRoute` with
   * the same route while it is already running (e.g. from a parallel/autorun loop
   * with `wait: false`) keeps the running route instead of spawning duplicates,
   * while a different route replaces the previous one.
   * @param freezing - Name of the run that started the route, when that run freezes the player.
   */
  private route(p: PlayerSession, gen: number, target: EventInstance | 'player', route: MoveRoute, freezing?: string): Promise<void> {
    const holder = target === 'player' ? p : target;
    const key = JSON.stringify({ list: route.list, repeat: route.repeat, skippable: route.skippable });
    const current = this.activeRoutes.get(holder);
    if (current && current.key === key) {
      // If a freezing run attaches to a route started by a parallel run, upgrade it so blocked steps time out.
      if (freezing && !current.freezing) current.freezing = freezing;
      return current.promise;
    }
    const token = (current?.token ?? 0) + 1;
    const entry: ActiveRoute = { key, token, promise: Promise.resolve(), freezing };
    this.activeRoutes.set(holder, entry);
    if (target !== 'player') {
      let routed = this.routedEvents.get(p.characterId);
      if (!routed) this.routedEvents.set(p.characterId, (routed = new Set()));
      routed.add(target);
    }
    entry.promise = this.runRoute(p, gen, target, route, () => this.activeRoutes.get(holder)?.token === token, entry).finally(() => {
      if (this.activeRoutes.get(holder)?.token !== token) return;
      this.activeRoutes.delete(holder);
      if (target === 'player') return;
      const routed = this.routedEvents.get(p.characterId);
      routed?.delete(target);
      if (routed?.size === 0) this.routedEvents.delete(p.characterId);
    });
    return entry.promise;
  }

  /**
   * Runs a move route on the player or one of its event copies.
   * A blocked step waits and retries until the way is clear (or is skipped at
   * once when the route is `skippable`); a repeating route runs until replaced
   * or until the player leaves the map. While the run that started the route
   * freezes the player, a step blocked for {@link BLOCKED_STEP_GIVE_UP_MS} is
   * given up: the player could never clear the way.
   * @param freezing - Name of the run that started the route, when that run freezes the player.
   */
  private async runRoute(p: PlayerSession, gen: number, target: EventInstance | 'player', route: MoveRoute, isCurrent: () => boolean, entry?: ActiveRoute): Promise<void> {
    const actor = target === 'player' ? this.playerActor(p) : this.eventActor(p, target);
    const list = route.list.filter((c) => c && Number.isInteger(c.code) && c.code !== RouteCmd.End).slice(0, 1000);
    if (list.length === 0) return;
    const active = () => isCurrent() && this.world.isLive(p) && p.mapGen === gen && (target === 'player' || p.events.get(target.def.id) === target);
    let i = 0;
    let idle = 0;
    /** When the current step was first blocked (0 when it is not). */
    let blockedSince = 0;
    while (active()) {
      if (i >= list.length) {
        if (!route.repeat) break;
        i = 0;
      }
      const cmd = list[i]!;
      if (cmd.code <= RouteCmd.MoveBackward) {
        const waitMs = actor.nextMoveAt() - Date.now();
        if (waitMs > 0) {
          await this.sleepMap(p, gen, waitMs);
          if (!active()) break;
        }
      }
      const ms = this.routeCommand(p, actor, cmd.code, cmd.parameters ?? []);
      if (ms < 0) {
        blockedSince ||= Date.now();
        const freezing = entry?.freezing;
        const givenUp = !route.skippable && freezing !== undefined && p.busy && Date.now() - blockedSince >= BLOCKED_STEP_GIVE_UP_MS;
        if (givenUp) this.reportBlockedStep(freezing);
        if (route.skippable || givenUp) {
          i++;
          blockedSince = 0;
        }
        await this.sleepMap(p, gen, 250);
        continue;
      }
      blockedSince = 0;
      if (ms > 0 && cmd.code <= RouteCmd.MoveBackward) {
        actor.setNextMoveAt(Date.now() + ms);
      }
      i++;
      if (ms > 0) {
        idle = 0;
        await this.sleepMap(p, gen, ms);
      } else if (++idle >= list.length) {
        // A repeating route made of settings only: give the server a breath.
        idle = 0;
        await this.sleepMap(p, gen, 100);
      }
    }
  }

  /**
   * "Event touch" trigger: a moving event that reaches the player's side starts once per contact
   * (it re-arms when the event is no longer next to the player).
   */
  private touchPlayer(p: PlayerSession, e: EventInstance): void {
    const map = this.world.mapRuntime(p.mapId)?.map;
    if (!map) return;
    const adjacent = Math.abs(deltaX(map, e.x, p.x)) + Math.abs(deltaY(map, e.y, p.y)) <= 1;
    if (!adjacent) {
      this.touching.delete(e);
    } else if (!this.touching.has(e) && !p.busy && !e.locked && this.world.isLive(p)) {
      this.touching.add(e);
      void this.run(p, e);
    }
  }

  /**
   * Autonomous movement of events (random, towards the player, custom route), for each player. Only the events
   * that can move are looked at: those with a page that moves by itself (known per map) and those a move route
   * is moving, not every event of the map 10 times a second for each player.
   */
  moveEvents(players: Iterable<PlayerSession>): void {
    const now = Date.now();
    for (const p of players) {
      if (!p.socket.connected) continue;
      const movers = this.moversOf(p.events);
      for (const e of movers) this.moveEvent(p, e, now);
      const routed = this.routedEvents.get(p.characterId);
      if (!routed) continue;
      for (const e of [...routed]) if (p.events.get(e.def.id) === e && !movers.includes(e)) this.moveEvent(p, e, now);
    }
  }

  /** The copies of a set with at least one page that moves by itself (the others only move through move routes). */
  private moversOf(events: EventSet): EventInstance[] {
    let list = this.movers.get(events);
    if (!list) {
      list = [...events.values()].filter((e) => e.def.pages.some((page) => page.moveType !== 0));
      this.movers.set(events, list);
    }
    return list;
  }

  /** One step of the autonomous movement of an event copy, when it is due (and the contact of a moving "event touch"). */
  private moveEvent(p: PlayerSession, e: EventInstance, now: number): void {
    const page = MapRuntime.page(e);
    if (page && (page.moveType !== 0 || this.activeRoutes.has(e)) && page.trigger === Trigger.EventTouch) this.touchPlayer(p, e);
    if (!page || page.moveType === 0 || e.locked || this.activeRoutes.has(e) || now < e.nextMoveAt) return;
    const actor = this.eventActor(p, e);
    const pause = (5 - page.moveFrequency) * 500;
    let ms = 0;
    if (page.moveType === 1) {
      ms = this.routeCommand(p, actor, RouteCmd.MoveRandom, []);
      ms = Math.max(ms, 0) + pause * (0.5 + Math.random());
    } else if (page.moveType === 2) {
      const map = this.world.mapRuntime(p.mapId)?.map;
      const near = map ? Math.abs(deltaX(map, e.x, p.x)) + Math.abs(deltaY(map, e.y, p.y)) <= 1 : false;
      ms = near ? 0 : this.routeCommand(p, actor, Math.random() < 0.75 ? RouteCmd.MoveToward : RouteCmd.MoveRandom, []);
      ms = Math.max(ms, 0) + pause;
    } else {
      const list = page.moveRoute.list.filter((c) => c && Number.isInteger(c.code) && c.code !== RouteCmd.End);
      if (list.length === 0 || (e.routeIndex >= list.length && !page.moveRoute.repeat)) {
        e.nextMoveAt = Number.MAX_SAFE_INTEGER;
        return;
      }
      if (e.routeIndex >= list.length) e.routeIndex = 0;
      const cmd = list[e.routeIndex]!;
      ms = this.routeCommand(p, actor, cmd.code, cmd.parameters ?? []);
      if (ms >= 0 || page.moveRoute.skippable) e.routeIndex++;
      ms = ms < 0 ? 250 : ms + (cmd.code <= RouteCmd.MoveBackward ? pause : 0);
    }
    e.nextMoveAt = now + Math.max(ms, 50);
  }
}
