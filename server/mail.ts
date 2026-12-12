/**
 * @file Sending e-mails: the "forgotten password" links.
 *
 * The mail server is given by `SMTP_URL` (and the sender by `MAIL_FROM`).
 * Without it no e-mail can leave the server: in development a summary of the
 * message is written in the server log instead (the whole message, with its
 * link, when `MAIL_LOG_CONTENT=1`: handy to try the feature locally, but whoever
 * reads the log could then take over an account), in production the "forgotten
 * password" page says to contact the team.
 * Messages are plain text, built by the server only.
 */
import nodemailer from 'nodemailer';
import type { Config } from './config.js';

/** An e-mail to send. */
export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Something that sends e-mails. */
export interface Mailer {
  /** E-mails can be delivered (a mail server is set, or the development log stands in for it). */
  readonly enabled: boolean;
  /** Sends a message; rejects when the mail server refuses it. */
  send(mail: Mail): Promise<void>;
}

/** `alice@example.com` → `a***@example.com`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email[0]}***${email.slice(at)}` : '***';
}

/** What the development log says of an e-mail: never its recipient or its link, which would open the account. */
function summary(mail: Mail): string {
  const link = /https?:\/\//.test(mail.text) ? ', with a link' : '';
  return `to ${maskEmail(mail.to)}, "${mail.subject}"${link} (set MAIL_LOG_CONTENT=1 to write whole messages here)`;
}

/**
 * Creates the mailer of the server.
 * @param config - `smtpUrl`, `mailFrom`, `mailLogContent` and `production`.
 */
export function createMailer(config: Pick<Config, 'smtpUrl' | 'mailFrom' | 'mailLogContent' | 'production'>): Mailer {
  if (config.smtpUrl) {
    const transport = nodemailer.createTransport(config.smtpUrl, { disableFileAccess: true, disableUrlAccess: true });
    const from = config.mailFrom ?? 'Brindiwanko <no-reply@localhost>';
    return {
      enabled: true,
      async send(mail) {
        await transport.sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text, disableFileAccess: true, disableUrlAccess: true });
      },
    };
  }
  if (!config.production) {
    return {
      enabled: true,
      async send(mail) {
        const shown = config.mailLogContent ? `to ${mail.to}\n  ${mail.subject}\n  ${mail.text.replaceAll('\n', '\n  ')}` : summary(mail);
        console.log(`[brindiwanko] e-mail (no SMTP_URL, development): ${shown}`);
      },
    };
  }
  return {
    enabled: false,
    async send() {
      throw new Error('No mail server (SMTP_URL) is configured');
    },
  };
}

/** Mailer keeping the messages in a list (tests). */
export function memoryMailer(): Mailer & { outbox: Mail[] } {
  const outbox: Mail[] = [];
  return {
    enabled: true,
    outbox,
    async send(mail) {
      outbox.push(mail);
    },
  };
}
