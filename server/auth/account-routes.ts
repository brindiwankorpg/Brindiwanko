/**
 * @file "My account" page and "forgotten password" pages.
 *
 * - `/account` (logged in): the account's details, and three forms that each
 *   ask for the current password: change the password, change the e-mail
 *   address, delete the account (its name typed again). A new password logs
 *   the account out everywhere else; a deleted account leaves the game at
 *   once, with its characters (a guild led by one of them gets a new leader).
 *   The server owner (first account) cannot delete its account.
 * - `/forgot-password`: asks a user name or an e-mail address and sends a link
 *   valid one hour. The answer is the same whether an account exists or not;
 *   requests are limited per address and per account.
 * - `/reset-password?token=…`: sets a new password from that link, then logs
 *   the account out everywhere.
 * - `/confirm-email?token=…`: confirms the address of an account. The link is
 *   sent at registration and at each change of address, when a mail server is
 *   configured; the account page sends it again on request. A confirmed address
 *   is only shown as such: nothing is refused to an address not confirmed.
 *
 * Forms are plain HTML posts protected by the CSRF token, like the login page.
 */
import { Router, type Request, type Response } from 'express';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../../shared/i18n.js';
import type { ServerContext } from '../context.js';
import { addressKey } from '../http/address.js';
import { newCsrfToken, verifyCsrf } from '../http/csrf.js';
import { field } from '../http/form.js';
import { SlidingWindowLimiter } from '../http/rate-limit.js';
import { sessionCookieName } from '../http/session.js';
import { translatorFor } from '../i18n.js';
import type { Account } from '../db/accounts.js';
import { deviceCookieName, DEVICE_MAX_AGE_MS } from './device.js';
import { currentAccount, requireAuth } from './middleware.js';
import { CONFIRM_TOKEN_MS, RESET_TOKEN_MS } from './service.js';

/** "Forgotten password" requests one address may make per hour. */
export const RESET_REQUESTS_PER_HOUR = 5;
/** New passwords one address may submit per hour from "forgotten password" links. */
export const RESET_ATTEMPTS_PER_HOUR = 20;
/** E-mail changes one account may submit per hour (prevents SMTP notice bombing). */
export const EMAIL_CHANGES_PER_HOUR = 5;
/** "E-mail taken" answers one address may receive per hour on `/account/email` (prevents enumeration). */
export const EMAIL_TAKEN_PER_HOUR = 20;

/** `Host` header naming this machine (`localhost`, `127.x.x.x`, `[::1]`, with an optional port). */
const LOOPBACK_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d{1,5})?$/i;

/** Tells whether a `Host` header names this machine. */
export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOST.test(host);
}

/** Messages the account page may show after a change (`?done=`). */
const DONE_KEYS: Record<string, string> = {
  password: 'account.done.password',
  email: 'account.done.email',
  confirm_sent: 'account.done.confirm_sent',
  email_confirmed: 'account.done.email_confirmed',
};
/** Messages the login page may show (`?notice=`). */
export const LOGIN_NOTICES: Record<string, string> = { reset: 'account.notice.reset', deleted: 'account.notice.deleted', email_confirmed: 'account.done.email_confirmed' };

/**
 * Address of the game used in the links sent by e-mail: the public one. Without `PUBLIC_URL`, only a development
 * server reached on this machine may use the address of the request: the `Host` header is chosen by the client,
 * and a link built from it would send the secret token to whatever site the requester named.
 */
export function publicBaseUrl(ctx: ServerContext, req: Request): string | null {
  if (ctx.config.publicUrl) return ctx.config.publicUrl;
  const host = req.get('host') ?? '';
  return !ctx.config.production && isLoopbackHost(host) ? `${req.protocol}://${host}` : null;
}

/** Tells whether addresses are confirmed on this server: a mail server is configured, and links can be built. */
export function emailConfirmationAvailable(ctx: ServerContext, req: Request): boolean {
  return Boolean(ctx.config.smtpUrl) && ctx.mailer.enabled && publicBaseUrl(ctx, req) !== null;
}

/**
 * Sends a link confirming the current address of an account, in the background (registration, change of address,
 * request from the account page).
 * @param fallbackLocale - Language of the e-mail when the account has none stored.
 * @returns Whether an e-mail left (not when confirmation is not available here, the address is already
 *   confirmed, or a link was sent a short while ago).
 */
export function sendEmailConfirmation(ctx: ServerContext, req: Request, account: Account, fallbackLocale: Locale): boolean {
  const base = publicBaseUrl(ctx, req);
  if (!emailConfirmationAvailable(ctx, req) || base === null) return false;
  const token = ctx.auth.createEmailConfirmation(account);
  if (!token) return false;
  const t = translatorFor(isLocale(account.locale) ? account.locale : fallbackLocale);
  const game = ctx.settings.get('gameTitle', 'Brindiwanko');
  void ctx.mailer
    .send({
      to: account.email,
      subject: t('account.confirm_mail.subject', { game }),
      text: t('account.confirm_mail.body', { name: account.username, game, link: `${base}/confirm-email?token=${token}`, hours: CONFIRM_TOKEN_MS / 3_600_000 }),
    })
    .catch((err: unknown) => console.error('[brindiwanko] the e-mail confirming an address could not be sent', err));
  return true;
}

/**
 * Creates the router of the account pages.
 * @param ctx - Server context.
 */
export function accountRouter(ctx: ServerContext): Router {
  const router = Router();
  const secure = ctx.config.production;
  const resetRequests = new SlidingWindowLimiter(RESET_REQUESTS_PER_HOUR, 60 * 60 * 1000);
  const resetAttempts = new SlidingWindowLimiter(RESET_ATTEMPTS_PER_HOUR, 60 * 60 * 1000);
  const emailChangesByAccount = new SlidingWindowLimiter(EMAIL_CHANGES_PER_HOUR, 60 * 60 * 1000);
  const emailTakenByAddress = new SlidingWindowLimiter(EMAIL_TAKEN_PER_HOUR, 60 * 60 * 1000);
  const setDeviceCookie = (res: Response, token: string) => res.cookie(deviceCookieName(secure), token, { httpOnly: true, sameSite: 'lax', secure, maxAge: DEVICE_MAX_AGE_MS, path: '/' });

  // --- My account ------------------------------------------------------------------

  const renderAccount = (res: Response, status: number, error: { form: string; key: string; params?: Record<string, string | number> } | null, doneKey: string | null = null) => {
    const account = ctx.accounts.findById(currentAccount(res)!.id);
    if (!account) {
      res.redirect(303, '/login');
      return;
    }
    // A refused form is shown at its own address (`/account/password`...), which only answers POST: the
    // language selector comes back to the account page instead of a page that does not exist.
    if (res.req.method !== 'GET') res.locals.currentPath = '/account';
    res.status(status).render('account', {
      details: { username: account.username, email: account.email, role: account.role, createdAt: account.createdAt, lastLogin: account.lastLogin },
      // Shown when the server confirms addresses (a mail server), or once an address was confirmed.
      emailStatus: account.emailConfirmedAt ? 'confirmed' : emailConfirmationAvailable(ctx, res.req) ? 'unconfirmed' : null,
      isOwner: account.id === ctx.accounts.ownerId(),
      error,
      doneKey,
    });
  };

  router.get('/account', requireAuth, (req, res) => {
    const done = typeof req.query.done === 'string' && Object.hasOwn(DONE_KEYS, req.query.done) ? DONE_KEYS[req.query.done]! : null;
    renderAccount(res, 200, null, done);
  });

  router.post('/account/password', requireAuth, verifyCsrf, async (req, res) => {
    const id = currentAccount(res)!.id;
    const result = await ctx.auth.changePassword(id, field(req, 'current'), field(req, 'password'), field(req, 'passwordConfirm'));
    if (!result.ok) {
      const status = result.errorKey === 'error.auth.too_many_attempts' ? 429 : result.errorKey === 'error.auth.busy' ? 503 : 400;
      renderAccount(res, status, { form: 'password', key: result.errorKey, params: result.params });
      return;
    }
    // Whoever knew the old password is logged out everywhere else (other browsers, the game).
    ctx.sessionStore.destroyAccountSessions(id, req.sessionID);
    ctx.world.kickAccount(id, 'error.account.password_changed');
    ctx.editLocks.releaseAll(id);
    setDeviceCookie(res, result.deviceToken);
    // A new session id too, as after a login.
    req.session.regenerate((err) => {
      if (err) {
        res.status(500).render('error', { code: 500, messageKey: 'error.http.server' });
        return;
      }
      req.session.accountId = id;
      req.session.locale = result.account.locale;
      req.session.csrfToken = newCsrfToken();
      req.session.save((saveErr) => {
        if (saveErr) {
          res.status(500).render('error', { code: 500, messageKey: 'error.http.server' });
          return;
        }
        res.redirect(303, '/account?done=password');
      });
    });
  });

  router.post('/account/email', requireAuth, verifyCsrf, async (req, res) => {
    const id = currentAccount(res)!.id;
    const accountKey = String(id);
    const address = addressKey(req.ip ?? 'unknown');
    const wait = Math.max(emailChangesByAccount.retryAfter(accountKey), emailTakenByAddress.retryAfter(address));
    if (wait > 0) {
      renderAccount(res, 429, { form: 'email', key: 'error.account.too_many_email_changes', params: { minutes: Math.max(1, Math.ceil(wait / 60_000)) } });
      return;
    }
    // The address being replaced, read before the change.
    const before = ctx.accounts.findById(id);
    const result = await ctx.auth.changeEmail(id, field(req, 'current'), field(req, 'email'));
    if (!result.ok) {
      if (result.errorKey === 'error.auth.email_taken') emailTakenByAddress.record(address);
      const status = result.errorKey === 'error.auth.too_many_attempts' ? 429 : result.errorKey === 'error.auth.busy' ? 503 : 400;
      renderAccount(res, status, { form: 'email', key: result.errorKey, params: result.params });
      return;
    }
    if (before && result.account.email !== before.email) {
      emailChangesByAccount.record(accountKey);
      // Whoever else is logged in to the site or the game with this account is logged out (this browser stays).
      ctx.sessionStore.destroyAccountSessions(before.id, req.sessionID);
      ctx.world.kickAccount(before.id, 'error.auth.not_authenticated');
      ctx.editLocks.releaseAll(before.id);
      // Only notify the replaced address when it was confirmed (or when confirmation is unavailable on this server),
      // preventing an attacker from relaying unsolicited notices to arbitrary unconfirmed third-party addresses.
      if (ctx.mailer.enabled && (before.emailConfirmedAt || !emailConfirmationAvailable(ctx, req))) {
        const t = translatorFor(isLocale(result.account.locale) ? result.account.locale : (res.locals.locale ?? DEFAULT_LOCALE));
        const game = ctx.settings.get('gameTitle', 'Brindiwanko');
        void ctx.mailer
          .send({ to: before.email, subject: t('account.email_changed_mail.subject', { game }), text: t('account.email_changed_mail.body', { name: before.username, game }) })
          .catch((err: unknown) => console.error('[brindiwanko] the "e-mail address changed" e-mail could not be sent', err));
      }
      // The new address is not confirmed yet: a link goes to it.
      sendEmailConfirmation(ctx, req, result.account, res.locals.locale ?? DEFAULT_LOCALE);
    }
    res.redirect(303, '/account?done=email');
  });

  /** Sends the confirmation link of the account's address again. */
  router.post('/account/email/confirm', requireAuth, verifyCsrf, (req, res) => {
    const account = ctx.accounts.findById(currentAccount(res)!.id);
    if (!account || account.emailConfirmedAt) {
      res.redirect(303, '/account');
      return;
    }
    if (!sendEmailConfirmation(ctx, req, account, res.locals.locale ?? DEFAULT_LOCALE)) {
      renderAccount(res, emailConfirmationAvailable(ctx, req) ? 429 : 503, { form: 'email', key: emailConfirmationAvailable(ctx, req) ? 'error.account.too_many_confirmations' : 'error.account.confirm_unavailable' });
      return;
    }
    res.redirect(303, '/account?done=confirm_sent');
  });

  /** Shows a confirmation button (GET never consumes single-use tokens, so mail pre-fetchers cannot burn links). */
  router.get('/confirm-email', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.slice(0, 100) : '';
    const valid = ctx.auth.emailConfirmationValid(token);
    res.status(valid ? 200 : 400).render('auth/confirm-email', { token, valid });
  });

  /** Consumes an e-mail confirmation token (CSRF-protected POST). */
  router.post('/confirm-email', verifyCsrf, (req, res) => {
    const token = field(req, 'token').slice(0, 100);
    res.locals.currentPath = `/confirm-email?token=${encodeURIComponent(token)}`;
    const account = ctx.auth.confirmEmail(token);
    if (!account) {
      res.status(400).render('error', { code: 400, messageKey: 'error.account.confirm_invalid', currentPath: '/' });
      return;
    }
    res.redirect(303, currentAccount(res)?.id === account.id ? '/account?done=email_confirmed' : '/login?notice=email_confirmed');
  });

  router.post('/account/delete', requireAuth, verifyCsrf, async (req, res) => {
    const id = currentAccount(res)!.id;
    const result = await ctx.auth.checkDeletion(id, field(req, 'current'), field(req, 'confirmName'));
    if (!result.ok) {
      const status = result.errorKey === 'error.auth.too_many_attempts' ? 429 : result.errorKey === 'error.auth.busy' ? 503 : 400;
      renderAccount(res, status, { form: 'delete', key: result.errorKey, params: result.params });
      return;
    }
    deleteAccount(ctx, id);
    console.log(`[brindiwanko] account "${result.account.username}" (#${id}) deleted by its owner`);
    req.session.destroy(() => {
      res.clearCookie(sessionCookieName(secure), { path: '/', httpOnly: true, sameSite: 'lax', secure });
      res.clearCookie(deviceCookieName(secure), { path: '/', httpOnly: true, sameSite: 'lax', secure });
      res.redirect(303, '/login?notice=deleted');
    });
  });

  // --- Forgotten password ------------------------------------------------------------

  const baseUrl = (req: Request): string | null => publicBaseUrl(ctx, req);
  const available = (req: Request) => ctx.mailer.enabled && baseUrl(req) !== null;

  router.get('/forgot-password', (req, res) => {
    res.render('auth/forgot', { available: available(req), sent: false, errorKey: null, errorParams: {}, values: {} });
  });

  router.post('/forgot-password', verifyCsrf, (req, res) => {
    const identifier = field(req, 'identifier').trim().slice(0, 254);
    const address = addressKey(req.ip ?? 'unknown');
    const wait = resetRequests.retryAfter(address);
    if (wait > 0) {
      res.status(429).render('auth/forgot', { available: available(req), sent: false, errorKey: 'error.account.too_many_resets', errorParams: { minutes: Math.ceil(wait / 60_000) }, values: { identifier } });
      return;
    }
    const base = baseUrl(req);
    if (!ctx.mailer.enabled || base === null) {
      res.status(503).render('auth/forgot', { available: false, sent: false, errorKey: null, errorParams: {}, values: {} });
      return;
    }
    resetRequests.record(address);
    const reset = ctx.auth.createPasswordReset(identifier);
    if (reset) {
      const locale: Locale = isLocale(reset.account.locale) ? reset.account.locale : (res.locals.locale ?? DEFAULT_LOCALE);
      const t = translatorFor(locale);
      const game = ctx.settings.get('gameTitle', 'Brindiwanko');
      const link = `${base}/reset-password?token=${reset.token}`;
      // Sent in the background: the answer comes as fast whether an account exists or not.
      void ctx.mailer
        .send({
          to: reset.account.email,
          subject: t('account.reset_mail.subject', { game }),
          text: t('account.reset_mail.body', { name: reset.account.username, game, link, minutes: RESET_TOKEN_MS / 60_000 }),
        })
        .catch((err: unknown) => console.error('[brindiwanko] the "forgotten password" e-mail could not be sent', err));
    }
    res.render('auth/forgot', { available: true, sent: true, errorKey: null, errorParams: {}, values: {} });
  });

  const tokenOf = (req: Request) => (typeof req.query.token === 'string' ? req.query.token : field(req, 'token')).slice(0, 100);

  router.get('/reset-password', (req, res) => {
    const token = tokenOf(req);
    res.render('auth/reset', { token, valid: ctx.auth.passwordResetAccount(token) !== undefined, errorKey: null, errorParams: {} });
  });

  router.post('/reset-password', verifyCsrf, async (req, res) => {
    const token = tokenOf(req);
    // The token came in the form: the language selector must keep it, or the page it comes back to
    // says that the link is no longer valid.
    res.locals.currentPath = `/reset-password?token=${encodeURIComponent(token)}`;
    // Each try may hash a password: one client cannot keep the hashing threads busy.
    const address = addressKey(req.ip ?? 'unknown');
    const wait = resetAttempts.retryAfter(address);
    if (wait > 0) {
      res.status(429).render('auth/reset', { token, valid: true, errorKey: 'error.account.too_many_resets', errorParams: { minutes: Math.ceil(wait / 60_000) } });
      return;
    }
    resetAttempts.record(address);
    const result = await ctx.auth.resetPassword(token, field(req, 'password'), field(req, 'passwordConfirm'));
    if (!result.ok) {
      const valid = result.errorKey !== 'error.account.reset_invalid';
      res.status(result.errorKey === 'error.auth.busy' ? 503 : 400).render('auth/reset', { token, valid, errorKey: result.errorKey, errorParams: {} });
      return;
    }
    // Logged out everywhere: whoever had the account (the reason for the reset, maybe) is out.
    ctx.sessionStore.destroyAccountSessions(result.account.id);
    ctx.world.kickAccount(result.account.id, 'error.account.password_changed');
    ctx.editLocks.releaseAll(result.account.id);
    res.redirect(303, '/login?notice=reset');
  });

  return router;
}

/**
 * Deletes an account for good: it leaves the game, its characters leave their
 * guilds (a new leader is chosen), and the account goes with its characters and
 * sessions. The logs keep its number, without its IP addresses.
 */
export function deleteAccount(ctx: ServerContext, accountId: number): void {
  ctx.world.kickAccount(accountId, 'error.account.deleted');
  ctx.editLocks.releaseAll(accountId);
  const notifyGuilds = new Set<number>();
  const deletedCharacters: number[] = [];
  ctx.db.transaction(() => {
    for (const c of ctx.characters.listByAccount(accountId)) {
      deletedCharacters.push(c.id);
      const guildId = ctx.world.guilds.characterDeleted(c.id, c.name, false);
      if (guildId !== null) notifyGuilds.add(guildId);
    }
    ctx.sessionStore.destroyAccountSessions(accountId);
    ctx.accounts.delete(accountId);
    // The logs keep the account's number for the moderators, but not where it connected from.
    ctx.admin.forgetAddresses(accountId);
  })();
  for (const guildId of notifyGuilds) ctx.world.guilds.notifyGuildUpdated(guildId);
  for (const characterId of deletedCharacters) ctx.world.party.characterDeleted(characterId);
}
