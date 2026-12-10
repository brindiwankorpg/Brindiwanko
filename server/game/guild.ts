/**
 * @file Guilds: creation (cost from the System settings), name, tag and
 * emblem, ranks with permissions, invitations, removal, message of the day,
 * guild chat, guild bank (items and gold) with its log, and the guild level
 * (members earn guild experience as they gain experience; each level adds
 * bank slots).
 *
 * Rank 0 is the leader. A member may only act on members and ranks strictly
 * below its own rank, and only with the permissions of its rank. The tag of a
 * member's guild is shown under its name to the other players.
 */
import { defaultRanks, GUILD_NAME, GUILD_RANKS, GUILD_TAG, GuildPermission, guildBankSlots, guildLevelXp, sanitizeEmblem, type GuildView } from '../../shared/guild.js';
import { isLocale, type Locale } from '../../shared/i18n.js';
import { hasInvisible, mixesScripts } from '../../shared/names.js';
import { DEFAULT_SETTINGS } from '../../shared/settings.js';
import type { ItemKind } from '../db/inventory.js';
import { CONTENT_LANGUAGE_KEY } from '../db/seed.js';
import { RequestThrottle } from './request-throttle.js';
import { cleanPlayerText } from './social.js';
import type { PlayerSession, World } from './world.js';

/** An invitation expires after this delay. */
const INVITE_MS = 60_000;
/** Guild experience per point of experience gained by a member. */
const GUILD_XP_RATE = 0.1;

/** Guilds for the whole world. */
export class GuildService {
  private readonly invites = new Map<number, { guildId: number; from: number; at: number }>();
  /** Spacing of the invitations of one player to another. */
  private readonly throttle = new RequestThrottle();
  /** Sessions in the world of each guild's members, so that "who of the guild is online" does not scan every player. */
  private readonly onlineByGuild = new Map<number, Set<PlayerSession>>();

  constructor(private readonly world: World) {
    world.social.guildMembers = (p) => (p.guild ? this.onlineMembers(p.guild.id) : null);
    world.social.commands.set('ginvite', (p, arg) => {
      const target = world.social.findOnline(arg);
      if (target) this.invite(p, target.characterId);
      else world.social.system(p, 'error.chat.offline', { name: arg });
    });
  }

  /** A member became invisible or visible: the others' member list shows it offline or online. */
  memberVisibilityChanged(p: PlayerSession): void {
    if (p.guild) this.pushAll(p.guild.id);
  }

  /**
   * A player left the game: its pending invitation is dropped and it is no longer counted online in its guild
   * (its `guild` stays set, so that {@link memberPresenceChanged} still knows whom to tell).
   */
  playerLeft(p: PlayerSession): void {
    this.invites.delete(p.characterId);
    this.unlist(p);
  }

  /**
   * A member logged in or out, or gained a level: the guild windows of the online members follow. The guild is
   * read from the database once for all of them, not once per member.
   */
  memberPresenceChanged(p: PlayerSession): void {
    if (p.guild) this.pushAll(p.guild.id);
  }

  /** Changes the guild of a session, keeping the index of online members in step. */
  private setGuild(p: PlayerSession, guild: { id: number; rank: number } | null): void {
    this.unlist(p);
    p.guild = guild;
    if (!guild) return;
    let members = this.onlineByGuild.get(guild.id);
    if (!members) this.onlineByGuild.set(guild.id, (members = new Set()));
    members.add(p);
  }

  /** Takes a session out of the index of online members. */
  private unlist(p: PlayerSession): void {
    if (!p.guild) return;
    const members = this.onlineByGuild.get(p.guild.id);
    members?.delete(p);
    if (members?.size === 0) this.onlineByGuild.delete(p.guild.id);
  }

  private get repo() {
    return this.world.ctx.guilds;
  }

  private notify(p: PlayerSession, key: string, params?: Record<string, string | number>): void {
    p.socket.emit('notify', { key, params });
  }

  /** Online members of a guild. */
  onlineMembers(guildId: number): PlayerSession[] {
    const members = this.onlineByGuild.get(guildId);
    return members ? [...members].filter((m) => this.world.isLive(m)) : [];
  }

  /** Tag shown under a player's name (empty without a guild). */
  tagOf(p: PlayerSession): string {
    return p.guild ? this.repo.tag(p.guild.id) : '';
  }

  /** Largest number of members of a guild (System settings). */
  private maxMembers(): number {
    return this.world.ctx.settings.get('guildMaxMembers', DEFAULT_SETTINGS.guildMaxMembers);
  }

  /** Tells whether a member has a permission. */
  private can(p: PlayerSession, permission: number): boolean {
    return !!p.guild && this.rankCan(p.guild.id, p.guild.rank, permission);
  }

  private rankCan(guildId: number, rank: number, permission: number): boolean {
    return rank === 0 || ((this.repo.ranks(guildId)[rank]?.permissions ?? 0) & permission) !== 0;
  }

  /** Whether a character (online or not) is still a member of a guild allowed to invite into it. */
  private mayStillInvite(characterId: number, guildId: number): boolean {
    const membership = this.repo.membership(characterId);
    return membership?.guildId === guildId && this.rankCan(guildId, membership.rank, GuildPermission.Invite);
  }

  // --- Presence ----------------------------------------------------------------------

  /** A player entered the world: its guild is loaded. */
  playerJoined(p: PlayerSession): void {
    const m = this.repo.membership(p.characterId);
    this.setGuild(p, m ? { id: m.guildId, rank: m.rank } : null);
  }

  /** Reads the guild data once from SQLite so `pushAll` can serve every online member without N+1 queries. */
  private loadSharedView(guildId: number) {
    const guild = this.repo.get(guildId);
    if (!guild) return null;
    const data = this.world.ctx.gameData;
    const items = this.repo.bankItems(guild.id).flatMap((r) => {
      const def = r.kind === 'item' ? data.get('item', r.id) : r.kind === 'weapon' ? data.get('weapon', r.id) : data.get('armor', r.id);
      return def ? [{ ...r, name: def.name, icon: def.icon }] : [];
    });
    const logNames = (d: Record<string, string | number>) => {
      if (typeof d.kind === 'string' && typeof d.id === 'number') {
        const def = d.kind === 'item' ? data.get('item', d.id) : d.kind === 'weapon' ? data.get('weapon', d.id) : data.get('armor', d.id);
        return { ...d, item: def?.name ?? '?' };
      }
      return d;
    };
    const ranks = this.repo.ranks(guild.id);
    const rawMembers = this.repo.members(guild.id).map((m) => {
      const online = this.world.player(m.characterId);
      const live = !!online && this.world.isLive(online);
      return { id: m.characterId, name: m.name, rank: m.rank, level: online?.level ?? m.level, live, invisible: !!online?.invisible, lastSeen: m.lastPlayed };
    });
    const log = this.repo.logLines(guild.id).map((l) => ({ ...l, details: logNames(l.details) }));
    return {
      shared: {
        id: guild.id,
        name: guild.name,
        tag: guild.tag,
        emblem: guild.emblem,
        motd: guild.motd,
        level: guild.level,
        xp: guild.xp,
        xpNext: guildLevelXp(guild.level),
        ranks,
        bank: { gold: guild.gold, slots: guildBankSlots(guild.level), items },
        log,
      },
      rawMembers,
    };
  }

  private viewFor(loaded: NonNullable<ReturnType<GuildService['loadSharedView']>>, p: PlayerSession): GuildView {
    return {
      ...loaded.shared,
      // An invisible member appears offline, except to itself.
      members: loaded.rawMembers.map((m) => ({
        id: m.id,
        name: m.name,
        rank: m.rank,
        level: m.level,
        online: m.live && (!m.invisible || m.id === p.characterId),
        lastSeen: m.lastSeen,
      })),
      myRank: p.guild?.rank ?? GUILD_RANKS - 1,
    };
  }

  /** The guild window of a player. */
  view(p: PlayerSession): GuildView | null {
    if (!p.guild) return null;
    const loaded = this.loadSharedView(p.guild.id);
    return loaded ? this.viewFor(loaded, p) : null;
  }

  /** Sends the guild window to a player. */
  push(p: PlayerSession): void {
    if (this.world.isLive(p)) p.socket.emit('guild', this.view(p));
  }

  /** Sends the guild window to every online member (computing SQLite rows once). */
  private pushAll(guildId: number): void {
    const online = this.onlineMembers(guildId);
    if (online.length === 0) return;
    const loaded = this.loadSharedView(guildId);
    for (const m of online) m.socket.emit('guild', loaded ? this.viewFor(loaded, m) : null);
  }

  /** Tells the players of a map about a changed tag (invisible staff stay hidden). */
  private tagChanged(p: PlayerSession): void {
    if (p.invisible) return;
    this.world.room(p.mapId, p.instance)?.emit('playerGuild', { id: p.characterId, tag: this.tagOf(p) });
  }

  // --- Creation and membership --------------------------------------------------------

  /** Founds a guild. */
  create(p: PlayerSession, name: string, tag: string, emblem: unknown): void {
    const n = name.normalize('NFC').trim().replace(/\s+/g, ' ');
    const t = tag.normalize('NFC').trim();
    if (!GUILD_NAME.test(n) || !GUILD_TAG.test(t) || hasInvisible(n) || hasInvisible(t)) return this.notify(p, 'error.guild.invalid_name');
    if (mixesScripts(n) || mixesScripts(t)) return this.notify(p, 'error.guild.mixed_scripts');
    const cost = this.world.ctx.settings.get('guildCreationCost', DEFAULT_SETTINGS.guildCreationCost);
    const language = this.world.ctx.settings.get<Locale>(CONTENT_LANGUAGE_KEY, 'fr');
    const result = this.repo.create(p.characterId, n, t, sanitizeEmblem(emblem), cost, defaultRanks(isLocale(language) ? language : 'fr'));
    if (!result.ok) return this.notify(p, result.error, { cost, currency: this.world.currencyName() });
    this.setGuild(p, { id: result.guild.id, rank: 0 });
    p.socket.emit('playerUpdate', { gold: this.world.ctx.inventory.gold(p.characterId) });
    this.world.pushInventory(p);
    this.notify(p, 'notify.guild_created', { name: n });
    this.push(p);
    this.tagChanged(p);
  }

  /** Invites a player into the guild. */
  invite(p: PlayerSession, targetId: number): void {
    const target = this.world.player(targetId);
    if (!p.guild || !this.can(p, GuildPermission.Invite)) return this.notify(p, 'error.guild.permission');
    if (!target || target === p || !this.world.isLive(target) || target.invisible || this.world.social.ignores(target, p.characterId)) return this.notify(p, 'error.guild.unavailable');
    if (target.guild) return this.notify(p, 'error.guild.target_in_guild', { name: target.name });
    const max = this.maxMembers();
    if (this.repo.memberCount(p.guild.id) >= max) return this.notify(p, 'error.guild.full', { max });
    const wait = this.throttle.take(p.characterId, target.characterId);
    if (wait > 0) return this.notify(p, 'error.social.too_soon', { name: target.name, seconds: Math.ceil(wait / 1000) });
    const guild = this.repo.get(p.guild.id);
    if (!guild) return;
    this.invites.set(target.characterId, { guildId: guild.id, from: p.characterId, at: Date.now() });
    target.socket.emit('guildInvite', { id: p.characterId, name: p.name, guild: guild.name });
    this.notify(p, 'notify.guild_invited', { name: target.name });
  }

  /** Answers an invitation (`fromId`, when given, ensures a newer invitation is not answered by mistake). */
  respond(p: PlayerSession, accept: boolean, fromId?: number): void {
    const invite = this.invites.get(p.characterId);
    if (!invite || (fromId !== undefined && invite.from !== fromId)) return;
    this.invites.delete(p.characterId);
    if (Date.now() - invite.at > INVITE_MS || p.guild) return;
    const from = this.world.player(invite.from);
    if (!accept) {
      this.throttle.declined(invite.from, p.characterId);
      if (from) this.notify(from, 'notify.guild_declined', { name: p.name });
      return;
    }
    this.throttle.accepted(invite.from, p.characterId);
    // The one who invited may have left the guild, been excluded or lost the right to invite meanwhile.
    if (!this.mayStillInvite(invite.from, invite.guildId)) return this.notify(p, 'error.guild.invite_expired');
    if (!this.repo.get(invite.guildId)) return;
    // Counted and added in one transaction: two invitations accepted together cannot both take the last place.
    const max = this.maxMembers();
    const joined = this.world.ctx.db.transaction((): 'ok' | 'full' | 'refused' => {
      if (this.repo.memberCount(invite.guildId) >= max) return 'full';
      return this.repo.addMember(invite.guildId, p.characterId, GUILD_RANKS - 1) ? 'ok' : 'refused';
    })();
    if (joined === 'full') return this.notify(p, 'error.guild.full', { max });
    if (joined !== 'ok') return;
    this.setGuild(p, { id: invite.guildId, rank: GUILD_RANKS - 1 });
    this.repo.log(invite.guildId, p.characterId, 'joined');
    for (const m of this.onlineMembers(invite.guildId)) this.notify(m, 'notify.guild_joined', { name: p.name });
    this.pushAll(invite.guildId);
    this.tagChanged(p);
  }

  /** Leaves the guild (the leader must hand over the lead first, unless it is alone: the guild ends). */
  leave(p: PlayerSession): void {
    if (!p.guild) return;
    const guildId = p.guild.id;
    const outcome = this.world.ctx.db.transaction((): 'ok' | 'leader_leave' | 'bank_not_empty' => {
      const members = this.repo.members(guildId);
      if (p.guild!.rank === 0 && members.length > 1) return 'leader_leave';
      if (members.length <= 1) {
        // Disbanding deletes the bank with the guild: the member takes their things back first.
        if ((this.repo.get(guildId)?.gold ?? 0) > 0 || this.repo.bankItems(guildId).length > 0) return 'bank_not_empty';
        this.repo.disband(guildId);
      } else {
        this.repo.removeMember(p.characterId);
        this.repo.log(guildId, p.characterId, 'left');
      }
      return 'ok';
    }).immediate();
    if (outcome === 'leader_leave') return this.notify(p, 'error.guild.leader_leave');
    if (outcome === 'bank_not_empty') return this.notify(p, 'error.guild.bank_not_empty');
    this.setGuild(p, null);
    this.push(p);
    this.tagChanged(p);
    this.pushAll(guildId);
  }

  /**
   * A character is about to be deleted: it leaves its guild. A leader hands the
   * lead to the highest-ranked remaining member; a guild left empty ends.
   */
  characterDeleted(characterId: number, name: string, notify = true): number | null {
    const membership = this.repo.membership(characterId);
    if (!membership) return null;
    const { guildId } = membership;
    const heir = this.repo.members(guildId).find((m) => m.characterId !== characterId);
    if (!heir) {
      this.repo.disband(guildId);
      return null;
    }
    this.repo.removeMember(characterId);
    this.repo.log(guildId, null, 'deleted', { name });
    if (membership.rank === 0) {
      this.repo.setRank(heir.characterId, 0);
      this.repo.log(guildId, null, 'new_leader', { name: heir.name });
      // Defer RAM rank mutation until after the caller's transaction commits (`notifyGuildUpdated`).
      if (notify) {
        const online = this.world.player(heir.characterId);
        if (online?.guild) online.guild.rank = 0;
      }
    }
    if (notify) this.pushAll(guildId);
    return guildId;
  }

  /** Syncs online members' ranks from SQLite and pushes updated guild state (used after transactional updates). */
  notifyGuildUpdated(guildId: number): void {
    const ranks = new Map(this.repo.members(guildId).map((m) => [m.characterId, m.rank]));
    for (const online of this.onlineMembers(guildId)) {
      const rank = ranks.get(online.characterId);
      if (rank === undefined) this.setGuild(online, null);
      else if (online.guild) online.guild.rank = rank;
    }
    this.pushAll(guildId);
  }

  /** Removes a member of a lower rank. */
  kick(p: PlayerSession, targetId: number): void {
    const target = this.memberBelow(p, targetId, GuildPermission.Kick);
    if (!target || !p.guild) return;
    const guildId = p.guild.id;
    this.world.ctx.db.transaction(() => {
      this.repo.removeMember(targetId);
      this.repo.log(guildId, p.characterId, 'kicked', { name: target.name });
    }).immediate();
    const online = this.world.player(targetId);
    if (online) {
      this.setGuild(online, null);
      this.notify(online, 'notify.guild_kicked');
      this.push(online);
      this.tagChanged(online);
    }
    this.pushAll(guildId);
  }

  /** A member of a lower rank, if the player has the permission. */
  private memberBelow(p: PlayerSession, targetId: number, permission: number): { name: string; rank: number } | null {
    if (!p.guild || !this.can(p, permission)) {
      this.notify(p, 'error.guild.permission');
      return null;
    }
    const target = this.repo.members(p.guild.id).find((m) => m.characterId === targetId);
    if (!target || target.rank <= p.guild.rank) {
      this.notify(p, 'error.guild.permission');
      return null;
    }
    return target;
  }

  /** Moves a member of a lower rank to another rank below the player's own. */
  setMemberRank(p: PlayerSession, targetId: number, rank: number): void {
    if (!p.guild || !Number.isInteger(rank) || rank < 0 || rank >= GUILD_RANKS) return;
    // The leader hands over the lead: it becomes second (atomic transaction so the guild never has 0 or 2 leaders).
    if (rank === 0 && p.guild.rank === 0) {
      const guildId = p.guild.id;
      const target = this.repo.members(guildId).find((m) => m.characterId === targetId);
      if (!target || targetId === p.characterId) return;
      this.world.ctx.db.transaction(() => {
        this.repo.setRank(targetId, 0);
        this.repo.setRank(p.characterId, 1);
        this.repo.log(guildId, p.characterId, 'leader', { name: target.name });
      })();
      p.guild.rank = 1;
      const online = this.world.player(targetId);
      if (online?.guild) online.guild.rank = 0;
      this.pushAll(guildId);
      return;
    }
    const target = this.memberBelow(p, targetId, GuildPermission.Ranks);
    if (!target || rank <= p.guild.rank) return;
    this.repo.setRank(targetId, rank);
    const online = this.world.player(targetId);
    if (online?.guild) online.guild.rank = rank;
    this.repo.log(p.guild.id, p.characterId, 'rank', { name: target.name, rank });
    this.pushAll(p.guild.id);
  }

  /** Renames a rank below the player's and sets its permissions. */
  editRank(p: PlayerSession, rank: number, name: string, permissions: number): void {
    if (!p.guild || !this.can(p, GuildPermission.Ranks) || !Number.isInteger(rank) || rank <= p.guild.rank || rank >= GUILD_RANKS) return this.notify(p, 'error.guild.permission');
    if (this.world.social.isMuted(p)) return;
    // Same cleaning as the chat: no control, invisible or direction-changing characters in what other members read.
    const n = cleanPlayerText(name, 20) || `#${rank}`;
    // A rank never gets permissions its editor does not have.
    const mine = p.guild.rank === 0 ? 63 : (this.repo.ranks(p.guild.id)[p.guild.rank]?.permissions ?? 0);
    this.repo.setRankInfo(p.guild.id, rank, n, (permissions & 63) & mine);
    this.repo.log(p.guild.id, p.characterId, 'rank_edit', { rank, name: n });
    this.pushAll(p.guild.id);
  }

  /** Changes the message of the day. */
  setMotd(p: PlayerSession, motd: string): void {
    if (!p.guild || !this.can(p, GuildPermission.Motd)) return this.notify(p, 'error.guild.permission');
    if (this.world.social.isMuted(p)) return;
    this.repo.setMotd(p.guild.id, cleanPlayerText(motd, 300));
    this.repo.log(p.guild.id, p.characterId, 'motd');
    this.pushAll(p.guild.id);
  }

  // --- Bank ----------------------------------------------------------------------------

  /** Deposits or withdraws items. */
  bankItems(p: PlayerSession, kind: ItemKind, id: number, quantity: number, deposit: boolean): void {
    if (!p.guild || !this.can(p, deposit ? GuildPermission.Deposit : GuildPermission.Withdraw)) return this.notify(p, 'error.guild.permission');
    if (deposit && kind === 'item' && this.world.ctx.gameData.get('item', id)?.kind !== 'regular') return this.notify(p, 'error.item.cannot_bank');
    const guild = this.repo.get(p.guild.id);
    if (!guild) return;
    const inv = this.world.ctx.inventoryService;
    const moved = this.repo.moveItems(guild.id, p.characterId, kind, id, Math.max(1, Math.min(9999, quantity)), deposit, guildBankSlots(guild.level), inv.maxOf(kind, id), inv.hasRoomFor(p.characterId, kind, id));
    if (moved === 0) return this.notify(p, deposit ? 'error.guild.bank_full' : 'error.bag.full');
    this.world.pushInventory(p);
    this.world.refreshEvents(p);
    this.pushAll(guild.id);
  }

  /** Deposits (positive) or withdraws (negative) gold. */
  bankGold(p: PlayerSession, amount: number): void {
    if (!p.guild || !this.can(p, amount > 0 ? GuildPermission.Deposit : GuildPermission.Withdraw)) return this.notify(p, 'error.guild.permission');
    if (!this.repo.moveGold(p.guild.id, p.characterId, Math.trunc(amount))) {
      const wanted = Math.trunc(amount);
      if (wanted !== 0) this.notify(p, wanted > 0 ? 'error.shop.not_enough_gold' : 'error.guild.bank_short', { currency: this.world.currencyName() });
      return;
    }
    p.socket.emit('playerUpdate', { gold: this.world.ctx.inventory.gold(p.characterId) });
    this.world.pushInventory(p);
    this.pushAll(p.guild.id);
  }

  // --- Level ---------------------------------------------------------------------------

  /** A member gained experience: part of it goes to the guild. */
  memberGainedExp(p: PlayerSession, exp: number): void {
    if (!p.guild || exp <= 0) return;
    const guild = this.repo.get(p.guild.id);
    if (!guild) return;
    let xp = guild.xp + Math.max(1, Math.floor(exp * GUILD_XP_RATE));
    let level = guild.level;
    while (xp >= guildLevelXp(level)) {
      xp -= guildLevelXp(level);
      level++;
    }
    this.repo.setProgress(guild.id, level, xp);
    if (level > guild.level) {
      this.repo.log(guild.id, null, 'level', { level });
      for (const m of this.onlineMembers(guild.id)) this.notify(m, 'notify.guild_level', { level });
      this.pushAll(guild.id);
    }
  }
}
