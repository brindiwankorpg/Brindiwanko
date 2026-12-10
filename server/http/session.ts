/**
 * @file HTTP session middleware.
 *
 * The same middleware instance is mounted on Express and on the socket.io
 * engine, so a WebSocket connection is authenticated by the very same session
 * cookie as the web pages.
 */
import type { RequestHandler } from 'express';
import session from 'express-session';
import type { Config } from '../config.js';
import type { SqliteSessionStore } from '../db/session-store.js';
import './session-data.js';

/** Name of the session cookie (plain HTTP / development). */
export const SESSION_COOKIE = 'brindiwanko.sid';
/** Host-locked session cookie name used over HTTPS (production) to prevent subdomain cookie-tossing. */
export const HOST_SESSION_COOKIE = '__Host-brindiwanko.sid';

/** Effective session cookie name for the server's transport mode. */
export function sessionCookieName(production: boolean): string {
  return production ? HOST_SESSION_COOKIE : SESSION_COOKIE;
}

/**
 * Creates the session middleware.
 * @param config - Server configuration (lifetime, production flag).
 * @param store - SQLite session store.
 * @param secret - Cookie signing secret.
 */
export function createSessionMiddleware(config: Config, store: SqliteSessionStore, secret: string): RequestHandler {
  return session({
    name: sessionCookieName(config.production),
    secret,
    store,
    resave: false,
    // Anonymous visitors get no session row until something is stored in it.
    saveUninitialized: false,
    // Sliding expiration: every request pushes the expiry back.
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.production,
      path: '/',
      maxAge: config.sessionMaxAgeMs,
    },
  });
}
