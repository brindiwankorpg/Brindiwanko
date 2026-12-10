/**
 * @file Repository of character inventories and gold.
 *
 * Every change runs inside a transaction and checks quantities in SQL, so an
 * item can never be spent twice or go negative, even with concurrent
 * requests; later features (trades, shops, loot, guild banks) build on these
 * primitives.
 */
import type { Statement } from 'better-sqlite3';
import { prepareCached, type Db } from './database.js';

/** Kinds of inventory entries. */
export type ItemKind = 'item' | 'weapon' | 'armor';

/** One inventory row. */
export interface InventoryRow {
  kind: ItemKind;
  id: number;
  quantity: number;
}

/** Largest amount of gold a character can hold. */
export const MAX_GOLD = 999_999_999;

/** Data access for inventories. */
export class InventoryRepository {
  private readonly listStmt: Statement<[number], { item_kind: ItemKind; item_id: number; quantity: number }>;
  private readonly quantityStmt: Statement<[number, string, number], number>;
  private readonly upsertStmt: Statement<[number, string, number, number]>;
  private readonly setStmt: Statement<[number, number, string, number]>;
  private readonly deleteStmt: Statement<[number, string, number]>;
  private readonly goldStmt: Statement<[number], number>;
  private readonly setGoldStmt: Statement<[number, number]>;

  constructor(private readonly db: Db) {
    this.listStmt = db.prepare('SELECT item_kind, item_id, quantity FROM character_items WHERE character_id = ? ORDER BY item_kind, item_id');
    this.quantityStmt = db.prepare<[number, string, number], number>(
      'SELECT quantity FROM character_items WHERE character_id = ? AND item_kind = ? AND item_id = ?',
    ).pluck();
    this.upsertStmt = db.prepare(`INSERT INTO character_items (character_id, item_kind, item_id, quantity) VALUES (?, ?, ?, ?)
      ON CONFLICT(character_id, item_kind, item_id) DO UPDATE SET quantity = excluded.quantity`);
    this.setStmt = db.prepare('UPDATE character_items SET quantity = ? WHERE character_id = ? AND item_kind = ? AND item_id = ?');
    this.deleteStmt = db.prepare('DELETE FROM character_items WHERE character_id = ? AND item_kind = ? AND item_id = ?');
    this.goldStmt = db.prepare<[number], number>('SELECT gold FROM characters WHERE id = ?').pluck();
    this.setGoldStmt = db.prepare('UPDATE characters SET gold = ? WHERE id = ?');
  }

  /** Everything a character owns. */
  list(characterId: number): InventoryRow[] {
    return this.listStmt.all(characterId).map((r) => ({ kind: r.item_kind, id: r.item_id, quantity: r.quantity }));
  }

  /** Quantity owned of one entry. */
  quantity(characterId: number, kind: ItemKind, id: number): number {
    return this.quantityStmt.get(characterId, kind, id) ?? 0;
  }

  /** Quantity kept in the personal bank of one entry. */
  bankQuantity(characterId: number, kind: ItemKind, id: number): number {
    return (
      prepareCached<[number, string, number], number>(
        this.db,
        'SELECT quantity FROM character_bank WHERE character_id = ? AND item_kind = ? AND item_id = ?',
        { pluck: true },
      ).get(characterId, kind, id) ?? 0
    );
  }

  /**
   * Adds items, up to a maximum held quantity.
   * @returns The quantity actually added.
   */
  add(characterId: number, kind: ItemKind, id: number, amount: number, max: number): number {
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(max) || max < 0) return 0;
    return this.db.transaction(() => {
      const current = this.quantity(characterId, kind, id);
      const next = Math.min(max, current + amount);
      if (next > current) this.upsertStmt.run(characterId, kind, id, next);
      return next - current;
    }).immediate();
  }

  /**
   * Removes items.
   * @param partial - When `true`, removes as many as possible; otherwise nothing is removed if not enough are owned.
   * @returns The quantity actually removed.
   */
  remove(characterId: number, kind: ItemKind, id: number, amount: number, partial = false): number {
    if (!Number.isSafeInteger(amount) || amount <= 0) return 0;
    return this.db.transaction(() => {
      const current = this.quantity(characterId, kind, id);
      if (!partial && current < amount) return 0;
      const removed = Math.min(current, amount);
      if (removed === 0) return 0;
      if (current - removed === 0) this.deleteStmt.run(characterId, kind, id);
      else this.setStmt.run(current - removed, characterId, kind, id);
      return removed;
    }).immediate();
  }

  /** Number of different entries a character holds (bag slots used). */
  entryCount(characterId: number): number {
    return prepareCached<[number], number>(this.db, 'SELECT COUNT(*) FROM character_items WHERE character_id = ?', { pluck: true }).get(characterId) ?? 0;
  }

  /** Items kept in the personal bank. */
  bankList(characterId: number): InventoryRow[] {
    return prepareCached<[number], { item_kind: ItemKind; item_id: number; quantity: number }>(this.db, 'SELECT item_kind, item_id, quantity FROM character_bank WHERE character_id = ? ORDER BY item_kind, item_id')
      .all(characterId)
      .map((r) => ({ kind: r.item_kind, id: r.item_id, quantity: r.quantity }));
  }

  /**
   * Puts items straight into the personal bank (what did not fit in the bag).
   * @param max - Largest quantity the bank holds of one entry.
   * @returns The quantity actually added.
   */
  addToBank(characterId: number, kind: ItemKind, id: number, amount: number, max = 9999): number {
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(max) || max < 0) return 0;
    return this.db.transaction(() => {
      const current = this.bankQuantity(characterId, kind, id);
      const next = Math.min(max, current + amount);
      if (next > current) {
        prepareCached(this.db, `INSERT INTO character_bank (character_id, item_kind, item_id, quantity) VALUES (?, ?, ?, ?)
          ON CONFLICT(character_id, item_kind, item_id) DO UPDATE SET quantity = excluded.quantity`).run(characterId, kind, id, next);
      }
      return next - current;
    }).immediate();
  }

  /** Gold kept in the personal bank. */
  bankGold(characterId: number): number {
    return prepareCached<[number], number>(this.db, 'SELECT bank_gold FROM characters WHERE id = ?', { pluck: true }).get(characterId) ?? 0;
  }

  /**
   * Moves items between the bag and the bank in one transaction.
   * @param toBank - Direction (true: bag → bank).
   * @param max - Largest quantity the destination may hold.
   * @returns The quantity moved (0 if not enough items, or the destination is full).
   */
  moveToBank(characterId: number, kind: ItemKind, id: number, amount: number, toBank: boolean, max: number): number {
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(max) || max < 0) return 0;
    return this.db.transaction(() => {
      const bagQty = this.quantity(characterId, kind, id);
      const bankQty = this.bankQuantity(characterId, kind, id);
      const from = toBank ? bagQty : bankQty;
      const to = toBank ? bankQty : bagQty;
      const moved = Math.min(amount, from, Math.max(0, max - to));
      if (moved <= 0) return 0;
      const setBag = (q: number) => (q > 0 ? this.upsertStmt.run(characterId, kind, id, q) : this.deleteStmt.run(characterId, kind, id));
      const setBank = (q: number) =>
        q > 0
          ? prepareCached(this.db, `INSERT INTO character_bank (character_id, item_kind, item_id, quantity) VALUES (?, ?, ?, ?)
              ON CONFLICT(character_id, item_kind, item_id) DO UPDATE SET quantity = excluded.quantity`).run(characterId, kind, id, q)
          : prepareCached(this.db, 'DELETE FROM character_bank WHERE character_id = ? AND item_kind = ? AND item_id = ?').run(characterId, kind, id);
      setBag(toBank ? bagQty - moved : bagQty + moved);
      setBank(toBank ? bankQty + moved : bankQty - moved);
      return moved;
    }).immediate();
  }

  /**
   * Moves gold between the purse and the bank (positive = deposit) in one transaction.
   * @returns `false` when there is not enough gold on the giving side.
   */
  moveBankGold(characterId: number, amount: number): boolean {
    if (!Number.isSafeInteger(amount) || amount === 0) return false;
    return this.db.transaction(() => {
      const purse = this.gold(characterId);
      const bank = this.bankGold(characterId);
      if ((amount > 0 && purse < amount) || (amount < 0 && bank < -amount) || purse - amount > MAX_GOLD || bank + amount > MAX_GOLD) return false;
      this.setGoldStmt.run(purse - amount, characterId);
      prepareCached(this.db, 'UPDATE characters SET bank_gold = ? WHERE id = ?').run(bank + amount, characterId);
      return true;
    }).immediate();
  }

  /**
   * Buys items: pays and receives them in one transaction.
   * @returns `false` when the price cannot be paid or the items do not fit.
   */
  buy(characterId: number, kind: ItemKind, id: number, amount: number, unitPrice: number, max: number, bagSize: number): boolean {
    if (!Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(unitPrice) || unitPrice < 0 || !Number.isSafeInteger(max) || max < 1 || !Number.isSafeInteger(bagSize) || bagSize < 1) return false;
    const cost = unitPrice * amount;
    if (!Number.isSafeInteger(cost) || cost < 0) return false;
    return this.db.transaction(() => {
      const current = this.quantity(characterId, kind, id);
      if (current + amount > max) return false;
      if (current === 0 && this.entryCount(characterId) >= bagSize) return false;
      if (!this.spendGold(characterId, cost)) return false;
      this.upsertStmt.run(characterId, kind, id, current + amount);
      return true;
    }).immediate();
  }

  /**
   * Sells items: removes them and pays in one transaction.
   * @returns `false` when not enough items are owned, or when the gold would go past `MAX_GOLD` (the items
   *   would be taken for gold that cannot be held).
   */
  sell(characterId: number, kind: ItemKind, id: number, amount: number, unitPrice: number): boolean {
    if (!Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(unitPrice) || unitPrice < 0) return false;
    const gain = unitPrice * amount;
    if (!Number.isSafeInteger(gain) || gain < 0) return false;
    return this.db.transaction(() => {
      if (this.gold(characterId) + gain > MAX_GOLD) return false;
      if (this.remove(characterId, kind, id, amount) !== amount) return false;
      this.changeGold(characterId, gain);
      return true;
    }).immediate();
  }

  /** Gold of a character. */
  gold(characterId: number): number {
    return this.goldStmt.get(characterId) ?? 0;
  }

  /**
   * Changes gold, clamped between 0 and `MAX_GOLD`.
   * @returns The new amount.
   */
  changeGold(characterId: number, delta: number): number {
    if (!Number.isFinite(delta)) return this.gold(characterId);
    const step = Math.trunc(delta);
    return this.db.transaction(() => {
      const next = Math.min(MAX_GOLD, Math.max(0, this.gold(characterId) + step));
      this.setGoldStmt.run(next, characterId);
      return next;
    }).immediate();
  }

  /**
   * Spends gold only if the character has enough (shops, guild creation).
   * @returns `true` when paid.
   */
  spendGold(characterId: number, amount: number): boolean {
    if (!Number.isSafeInteger(amount) || amount < 0) return false;
    return this.db.transaction(() => {
      const gold = this.gold(characterId);
      if (gold < amount) return false;
      this.setGoldStmt.run(gold - amount, characterId);
      return true;
    }).immediate();
  }
}
