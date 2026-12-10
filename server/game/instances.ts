/**
 * @file Instanced maps (dungeons, raids).
 *
 * A map marked "instance" in its properties gets a private copy for each
 * party (or each player without a party): its own monsters, its own instance
 * switches, its own chat room. Players of the same party entering the map
 * join the same copy. A raid defined in the database on that map also sets
 * access conditions (level, party size). Instances without players are closed
 * after the delay of the System settings.
 *
 * A character that was in a copy of a dungeon cannot open another copy of it
 * for a while (System settings): leaving its party, or making a new one, does
 * not give it a fresh dungeon at will. Joining a copy already open (its party's)
 * is always possible. Raids have their own lockouts.
 */
import type { RaidData } from '../../shared/database.js';
import { DEFAULT_SETTINGS } from '../../shared/settings.js';
import type { PlayerSession, World } from './world.js';

/** One copy of an instanced map. */
export interface Instance {
  id: number;
  mapId: number;
  /** Owner key: party or player. */
  owner: string;
  /** Instance switches (shared by the players of this copy). */
  switches: Set<number>;
  createdAt: number;
  emptySince: number;
  /** The boss of the raid was defeated in this copy. */
  bossDefeated: boolean;
}

/** Instances for the whole world. */
export class InstanceService {
  private readonly instances = new Map<number, Instance>();
  /** Instance of each owner on each map: `mapId:owner` → instance id. */
  private readonly byOwner = new Map<string, number>();
  /** Last copy of each dungeon each character was in, and when it was last seen there: `mapId:characterId`. */
  private readonly lastStay = new Map<string, { instance: number; at: number }>();
  private nextId = 1;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(private readonly world: World) {
    this.timer = setInterval(() => this.cleanup(), 30_000);
    this.timer.unref();
  }

  /** Stops cleanup and releases instance state when the world closes. */
  close(): void {
    clearInterval(this.timer);
    this.instances.clear();
    this.byOwner.clear();
    this.lastStay.clear();
  }

  /** Raid defined on a map, if any. */
  raidOn(mapId: number): RaidData | undefined {
    return this.world.ctx.gameData.list('raid').find((r) => r.mapId === mapId);
  }

  /** The instance a player is in. */
  of(p: PlayerSession): Instance | undefined {
    return p.instance ? this.instances.get(p.instance) : undefined;
  }

  get(id: number): Instance | undefined {
    return this.instances.get(id);
  }

  /** Open instances (administration). */
  list(): Instance[] {
    return [...this.instances.values()];
  }

  /**
   * Instance a player enters on an instanced map (created if needed).
   * @returns The instance id, or a translation key explaining a refusal.
   */
  enter(p: PlayerSession, mapId: number): number | string {
    const raid = this.raidOn(mapId);
    const party = this.world.party.info(p);
    if (raid) {
      if (p.level < raid.minLevel) return 'error.instance.level';
      if ((party?.members.length ?? 1) > raid.maxPlayers) return 'error.instance.too_many';
    }
    const owner = party ? `p${party.id}` : `c${p.characterId}`;
    const key = `${mapId}:${owner}`;
    const existing = this.byOwner.get(key);
    const present = existing && this.instances.has(existing) ? this.players(this.instances.get(existing)!).filter((o) => o !== p).length : 0;
    // A raid starts with enough players: the party members standing with the player (same map, not knocked
    // out), not those elsewhere or offline. Joining the party already inside needs no minimum.
    if (raid && present === 0 && this.world.party.membersNear(p).length < raid.minPlayers) return 'error.instance.too_few';
    if (existing && this.instances.has(existing)) {
      if (raid && present >= raid.maxPlayers) return 'error.instance.too_many';
      // Enforce dungeon lockout against joining a DIFFERENT party's fresh copy (re-entering the same copy is allowed).
      if (!raid && this.lockedFor(p, mapId) > 0 && this.lastStay.get(`${mapId}:${p.characterId}`)?.instance !== existing) {
        return 'error.instance.locked';
      }
      this.stayed(p, mapId, existing);
      return existing;
    }
    // A new copy of a dungeon: not for a character that was in another copy of it a moment ago.
    if (!raid) {
      const wait = this.lockedFor(p, mapId);
      if (wait > 0) return 'error.instance.locked';
    }
    const instance: Instance = { id: this.nextId++, mapId, owner, switches: new Set(), createdAt: Date.now(), emptySince: 0, bossDefeated: false };
    this.instances.set(instance.id, instance);
    this.byOwner.set(key, instance.id);
    this.stayed(p, mapId, instance.id);
    return instance.id;
  }

  /** Minutes a character still waits before it may open a new copy of a dungeon (0: it may). */
  private lockMs(): number {
    return this.world.ctx.settings.get('instanceLockMinutes', DEFAULT_SETTINGS.instanceLockMinutes) * 60_000;
  }

  /**
   * Milliseconds before a character may open a new copy of a dungeon (0: now).
   * @param now - Clock (tests).
   */
  lockedFor(p: PlayerSession, mapId: number, now = Date.now()): number {
    const stay = this.lastStay.get(`${mapId}:${p.characterId}`);
    return stay ? Math.max(0, stay.at + this.lockMs() - now) : 0;
  }

  /** Notes that a character is in a copy of a map now. */
  private stayed(p: PlayerSession, mapId: number, instance: number, now = Date.now()): void {
    this.lastStay.set(`${mapId}:${p.characterId}`, { instance, at: now });
  }

  /** Players inside an instance. */
  players(instance: Instance): PlayerSession[] {
    return this.world.playersOn(instance.mapId, instance.id);
  }

  /** Removes every open instance of a deleted map immediately. */
  dropMap(mapId: number): void {
    for (const [id, instance] of [...this.instances]) {
      if (instance.mapId !== mapId) continue;
      this.instances.delete(id);
      this.byOwner.delete(`${instance.mapId}:${instance.owner}`);
      this.world.combat.dropZone(instance.mapId, id);
      this.world.raids.forgetInstance(id);
    }
  }

  /** Closes the instances left empty for too long. */
  cleanup(now = Date.now()): void {
    const idle = this.world.ctx.settings.get('instanceIdleMinutes', DEFAULT_SETTINGS.instanceIdleMinutes) * 60_000;
    const lock = this.lockMs();
    for (const [key, stay] of this.lastStay) if (now - stay.at >= lock) this.lastStay.delete(key);
    for (const [id, instance] of this.instances) {
      const inside = this.players(instance);
      if (inside.length > 0) {
        // The wait before a new copy counts from the last time the character was seen inside.
        for (const p of inside) this.stayed(p, instance.mapId, id, now);
        instance.emptySince = 0;
        continue;
      }
      instance.emptySince ||= now;
      if (now - instance.emptySince < idle) continue;
      this.instances.delete(id);
      this.byOwner.delete(`${instance.mapId}:${instance.owner}`);
      this.world.combat.dropZone(instance.mapId, id);
      this.world.raids.forgetInstance(id);
    }
  }
}
