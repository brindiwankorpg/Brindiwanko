/**
 * @file Repository of guilds: creation (paid in one transaction), members
 * and ranks, message of the day, experience and level, bank (items and gold
 * moved with the member's bag in one transaction) and the guild log.
 */
import { GUILD_DIRECTORY_PAGE, sanitizeEmblem, type Emblem, type GuildDirectoryPage } from '../../shared/guild.js';
import { nameKey } from '../../shared/names.js';
import type { Statement } from 'better-sqlite3';
import { prepareCached, safeJsonParse, type Db } from './database.js';
import { MAX_GOLD, type InventoryRow, type ItemKind } from './inventory.js';

/** A guild row. */
export interface Guild {
  id: number;
  name: string;
  tag: string;
  emblem: Emblem;
  motd: string;
  level: number;
  xp: number;
  gold: number;
}

/** A member row. */
export interface GuildMember {
  characterId: number;
  name: string;
  rank: number;
  level: number;
  lastPlayed: string | null;
}

type GuildRow = Omit<Guild, 'emblem'> & { emblem: string };

/** Text compared by the directory search: lower case, without accents. */
const foldText = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Why a guild could not be created (translation key). */
export type CreateResult = { ok: true; guild: Guild } | { ok: false; error: 'error.guild.name_taken' | 'error.guild.not_enough_gold' | 'error.guild.already' };

/** Data access for guilds. */
export class GuildRepository {
  /** Tag of each guild, shown under the names of its members to everyone around (read at every map entry). */
  private readonly tags = new Map<number, string>();
  /** Cached directory rows (rebuilt only when SQLite `total_changes()` advances or on explicit invalidation). */
  private directoryCache: {
    changes: number;
    rows: { id: number; name: string; tag: string; nameFold: string; tagFold: string; level: number; members: number; emblem: Emblem; leader: string }[];
  } | null = null;

  constructor(private readonly db: Db) {
    // Guilds founded before name keys existed get theirs.
    const missing = db.prepare<[], { id: number; name: string; tag: string }>('SELECT id, name, tag FROM guilds WHERE name_key IS NULL OR tag_key IS NULL').all();
    const setKeys = db.prepare('UPDATE guilds SET name_key = ?, tag_key = ? WHERE id = ?');
    if (missing.length) db.transaction(() => missing.forEach((g) => setKeys.run(nameKey(g.name), nameKey(g.tag), g.id)))();
  }

  private toGuild(r: GuildRow | undefined): Guild | undefined {
    return r ? { ...r, emblem: sanitizeEmblem(safeJsonParse(r.emblem, {})) } : undefined;
  }

  get(id: number): Guild | undefined {
    return this.toGuild(prepareCached<[number], GuildRow>(this.db, 'SELECT id, name, tag, emblem, motd, level, xp, gold FROM guilds WHERE id = ?').get(id));
  }

  /** Tag of a guild (empty when it does not exist), kept in memory: a tag never changes once the guild is founded. */
  tag(id: number): string {
    let tag = this.tags.get(id);
    if (tag === undefined) {
      tag = prepareCached<[number], string>(this.db, 'SELECT tag FROM guilds WHERE id = ?', { pluck: true }).get(id) ?? '';
      this.tags.set(id, tag);
    }
    return tag;
  }

  /** Number of members of a guild. */
  memberCount(guildId: number): number {
    return prepareCached<[number], number>(this.db, 'SELECT COUNT(*) FROM guild_members WHERE guild_id = ?', { pluck: true }).get(guildId) ?? 0;
  }

  /** Invalidates the cached directory snapshot. */
  invalidateDirectory(): void {
    this.directoryCache = null;
  }

  /**
   * One page of the directory of guilds shown to players without one: name, tag, emblem, level, number of
   * members and leader (whom to write to), the largest first. The search looks in the names and tags,
   * without caring about case or accents ("eternelle" finds "Éternelle").
   * @param search - Text typed by the player (empty: every guild).
   * @param page - Page wanted (from 0; past the last one, the last one is given).
   */
  directory(search = '', page = 0, pageSize = GUILD_DIRECTORY_PAGE): GuildDirectoryPage {
    const changes = prepareCached<[], number>(this.db, 'SELECT total_changes()', { pluck: true }).get() ?? -1;
    let rows = this.directoryCache?.changes === changes ? this.directoryCache.rows : null;
    if (!rows) {
      type Row = { id: number; name: string; tag: string; emblem: string; level: number; members: number; leader: string | null };
      // Single linear LEFT JOIN instead of a correlated subquery per guild.
      const raw = prepareCached<[], Row>(this.db, `SELECT g.id, g.name, g.tag, g.emblem, g.level, COUNT(m.character_id) AS members,
        MAX(CASE WHEN m.rank = 0 THEN c.name END) AS leader
        FROM guilds g
        LEFT JOIN guild_members m ON m.guild_id = g.id
        LEFT JOIN characters c ON c.id = m.character_id AND m.rank = 0
        GROUP BY g.id ORDER BY members DESC, g.name`).all();
      rows = raw.map((r) => ({
        id: r.id,
        name: r.name,
        tag: r.tag,
        nameFold: foldText(r.name),
        tagFold: foldText(r.tag),
        level: r.level,
        members: r.members,
        emblem: sanitizeEmblem(safeJsonParse(r.emblem, {})),
        leader: r.leader ?? '',
      }));
      this.directoryCache = { changes, rows };
    }
    const needle = foldText(search);
    const found = needle ? rows.filter((r) => r.nameFold.includes(needle) || r.tagFold.includes(needle)) : rows;
    const pages = Math.max(1, Math.ceil(found.length / pageSize));
    const current = Math.max(0, Math.min(pages - 1, Math.trunc(page) || 0));
    const guilds = found.slice(current * pageSize, (current + 1) * pageSize).map(({ id, name, tag, level, members, emblem, leader }) => ({
      id,
      name,
      tag,
      level,
      members,
      emblem,
      leader,
    }));
    return { guilds, total: found.length, page: current, pageSize };
  }

  /** Guild and rank of a character, or `null`. */
  membership(characterId: number): { guildId: number; rank: number } | null {
    const r = prepareCached<[number], { guild_id: number; rank: number }>(this.db, 'SELECT guild_id, rank FROM guild_members WHERE character_id = ?').get(characterId);
    return r ? { guildId: r.guild_id, rank: r.rank } : null;
  }

  members(guildId: number): GuildMember[] {
    return prepareCached<[number], { character_id: number; name: string; rank: number; level: number; last_played: string | null }>(this.db, 
        'SELECT m.character_id, c.name, m.rank, c.level, c.last_played FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY m.rank, c.name',
      )
      .all(guildId)
      .map((r) => ({ characterId: r.character_id, name: r.name, rank: r.rank, level: r.level, lastPlayed: r.last_played }));
  }

  ranks(guildId: number): { name: string; permissions: number }[] {
    return prepareCached<[number], { name: string; permissions: number }>(this.db, 'SELECT name, permissions FROM guild_ranks WHERE guild_id = ? ORDER BY rank').all(guildId);
  }

  /**
   * Creates a guild: pays the cost from the founder's gold, creates the ranks
   * and makes the founder its leader, all in one transaction. Names and tags
   * are compared through their keys (see `shared/names.ts`).
   * @param ranks - Names and permissions of the ranks, leader first (see `defaultRanks`).
   */
  create(founderId: number, name: string, tag: string, emblem: Emblem, cost: number, ranks: readonly { name: string; permissions: number }[]): CreateResult {
    const nameK = nameKey(name);
    const tagK = nameKey(tag);
    return this.db.transaction((): CreateResult => {
      if (this.membership(founderId)) return { ok: false, error: 'error.guild.already' };
      const taken = prepareCached<[string, string, string, string], number>(this.db, 'SELECT COUNT(*) FROM guilds WHERE name_key = ? OR tag_key = ? OR name = ? COLLATE NOCASE OR tag = ? COLLATE NOCASE', { pluck: true })
        .get(nameK, tagK, name, tag) ?? 0;
      if (taken > 0) return { ok: false, error: 'error.guild.name_taken' };
      const gold = prepareCached<[number], number>(this.db, 'SELECT gold FROM characters WHERE id = ?', { pluck: true }).get(founderId) ?? 0;
      if (gold < cost) return { ok: false, error: 'error.guild.not_enough_gold' };
      prepareCached(this.db, 'UPDATE characters SET gold = ? WHERE id = ?').run(gold - cost, founderId);
      const id = Number(prepareCached(this.db, 'INSERT INTO guilds (name, tag, emblem, name_key, tag_key) VALUES (?, ?, ?, ?, ?)').run(name, tag, JSON.stringify(emblem), nameK, tagK).lastInsertRowid);
      ranks.forEach((r, i) => prepareCached(this.db, 'INSERT INTO guild_ranks (guild_id, rank, name, permissions) VALUES (?, ?, ?, ?)').run(id, i, r.name, r.permissions));
      prepareCached(this.db, 'INSERT INTO guild_members (character_id, guild_id, rank) VALUES (?, ?, 0)').run(founderId, id);
      this.log(id, founderId, 'created', { name });
      this.tags.delete(id);
      this.directoryCache = null;
      return { ok: true, guild: this.get(id)! };
    }).immediate();
  }

  /** Adds a member at the lowest rank (fails if already in a guild). */
  addMember(guildId: number, characterId: number, rank: number): boolean {
    const added = prepareCached(this.db, 'INSERT OR IGNORE INTO guild_members (character_id, guild_id, rank) VALUES (?, ?, ?)').run(characterId, guildId, rank).changes === 1;
    if (added) this.directoryCache = null;
    return added;
  }

  removeMember(characterId: number): void {
    prepareCached(this.db, 'DELETE FROM guild_members WHERE character_id = ?').run(characterId);
    this.directoryCache = null;
  }

  setRank(characterId: number, rank: number): void {
    prepareCached(this.db, 'UPDATE guild_members SET rank = ? WHERE character_id = ?').run(rank, characterId);
    this.directoryCache = null;
  }

  setRankInfo(guildId: number, rank: number, name: string, permissions: number): void {
    prepareCached(this.db, 'UPDATE guild_ranks SET name = ?, permissions = ? WHERE guild_id = ? AND rank = ?').run(name, permissions, guildId, rank);
  }

  setMotd(guildId: number, motd: string): void {
    prepareCached(this.db, 'UPDATE guilds SET motd = ? WHERE id = ?').run(motd, guildId);
  }

  /** Deletes a guild (its members, ranks, bank and log go with it). */
  disband(guildId: number): void {
    prepareCached(this.db, 'DELETE FROM guilds WHERE id = ?').run(guildId);
    this.tags.delete(guildId);
    this.directoryCache = null;
  }

  /** Stores level and experience. */
  setProgress(guildId: number, level: number, xp: number): void {
    // Called at every experience gain of a guild member: the statement is compiled once.
    this.progressStmt ??= prepareCached<[number, number, number]>(this.db, 'UPDATE guilds SET level = ?, xp = ? WHERE id = ?');
    this.progressStmt.run(level, xp, guildId);
    this.directoryCache = null;
  }

  private progressStmt: Statement<[number, number, number]> | undefined;

  // --- Bank ----------------------------------------------------------------------

  bankItems(guildId: number): InventoryRow[] {
    return prepareCached<[number], { item_kind: ItemKind; item_id: number; quantity: number }>(this.db, 'SELECT item_kind, item_id, quantity FROM guild_bank_items WHERE guild_id = ? ORDER BY item_kind, item_id')
      .all(guildId)
      .map((r) => ({ kind: r.item_kind, id: r.item_id, quantity: r.quantity }));
  }

  /**
   * Moves items between a member's bag and the guild bank in one transaction.
   * @param slots - Different entries the bank may hold.
   * @param bagMax - Largest quantity the bag may hold of this entry; `bagRoom` whether a new entry fits in the bag.
   * @returns The quantity moved.
   */
  moveItems(guildId: number, characterId: number, kind: ItemKind, id: number, amount: number, deposit: boolean, slots: number, bagMax: number, bagRoom: boolean): number {
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(slots) || slots < 0 || !Number.isSafeInteger(bagMax) || bagMax < 0) return 0;
    return this.db.transaction(() => {
      if (this.membership(characterId)?.guildId !== guildId) return 0;
      const bagQ = prepareCached<[number, string, number], number>(this.db, 'SELECT quantity FROM character_items WHERE character_id = ? AND item_kind = ? AND item_id = ?', { pluck: true });
      const bankQ = prepareCached<[number, string, number], number>(this.db, 'SELECT quantity FROM guild_bank_items WHERE guild_id = ? AND item_kind = ? AND item_id = ?', { pluck: true });
      const inBag = bagQ.get(characterId, kind, id) ?? 0;
      const inBank = bankQ.get(guildId, kind, id) ?? 0;
      let moved: number;
      if (deposit) {
        const entries = prepareCached<[number], number>(this.db, 'SELECT COUNT(*) FROM guild_bank_items WHERE guild_id = ?', { pluck: true }).get(guildId) ?? 0;
        if (inBank === 0 && entries >= slots) return 0;
        moved = Math.min(amount, inBag, 9999 - inBank);
      } else {
        if (inBag === 0 && !bagRoom) return 0;
        moved = Math.min(amount, inBank, bagMax - inBag);
      }
      if (moved <= 0) return 0;
      const bag = deposit ? inBag - moved : inBag + moved;
      const bank = deposit ? inBank + moved : inBank - moved;
      if (bag > 0) prepareCached(this.db, `INSERT INTO character_items (character_id, item_kind, item_id, quantity) VALUES (?, ?, ?, ?) ON CONFLICT(character_id, item_kind, item_id) DO UPDATE SET quantity = excluded.quantity`).run(characterId, kind, id, bag);
      else prepareCached(this.db, 'DELETE FROM character_items WHERE character_id = ? AND item_kind = ? AND item_id = ?').run(characterId, kind, id);
      if (bank > 0) prepareCached(this.db, `INSERT INTO guild_bank_items (guild_id, item_kind, item_id, quantity) VALUES (?, ?, ?, ?) ON CONFLICT(guild_id, item_kind, item_id) DO UPDATE SET quantity = excluded.quantity`).run(guildId, kind, id, bank);
      else prepareCached(this.db, 'DELETE FROM guild_bank_items WHERE guild_id = ? AND item_kind = ? AND item_id = ?').run(guildId, kind, id);
      this.log(guildId, characterId, deposit ? 'deposit' : 'withdraw', { kind, id, quantity: moved });
      return moved;
    }).immediate();
  }

  /** Moves gold between a member and the guild bank (positive = deposit). */
  moveGold(guildId: number, characterId: number, amount: number): boolean {
    if (!Number.isSafeInteger(amount) || amount === 0) return false;
    return this.db.transaction(() => {
      if (this.membership(characterId)?.guildId !== guildId) return false;
      const purse = prepareCached<[number], number>(this.db, 'SELECT gold FROM characters WHERE id = ?', { pluck: true }).get(characterId) ?? 0;
      const bank = prepareCached<[number], number>(this.db, 'SELECT gold FROM guilds WHERE id = ?', { pluck: true }).get(guildId) ?? 0;
      if ((amount > 0 && purse < amount) || (amount < 0 && bank < -amount) || purse - amount > MAX_GOLD || bank + amount > MAX_GOLD) return false;
      prepareCached(this.db, 'UPDATE characters SET gold = ? WHERE id = ?').run(purse - amount, characterId);
      prepareCached(this.db, 'UPDATE guilds SET gold = ? WHERE id = ?').run(bank + amount, guildId);
      this.log(guildId, characterId, amount > 0 ? 'deposit_gold' : 'withdraw_gold', { amount: Math.abs(amount) });
      return true;
    }).immediate();
  }

  // --- Log -----------------------------------------------------------------------

  log(guildId: number, characterId: number | null, action: string, details: Record<string, string | number> = {}): void {
    prepareCached(this.db, 'INSERT INTO guild_log (guild_id, character_id, action, details) VALUES (?, ?, ?, ?)').run(guildId, characterId, action, JSON.stringify(details));
  }

  /** Latest log lines. */
  logLines(guildId: number, limit = 50): { action: string; who: string; details: Record<string, string | number>; at: string }[] {
    return prepareCached<[number, number], { action: string; name: string | null; details: string; created_at: string }>(this.db, 
        'SELECT l.action, c.name, l.details, l.created_at FROM guild_log l LEFT JOIN characters c ON c.id = l.character_id WHERE l.guild_id = ? ORDER BY l.id DESC LIMIT ?',
      )
      .all(guildId, limit)
      .map((r) => ({ action: r.action, who: r.name ?? '?', details: safeJsonParse<Record<string, string | number>>(r.details, {}), at: r.created_at }));
  }
}
