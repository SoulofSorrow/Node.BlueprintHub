import nodemailer from 'nodemailer';
import type { Config } from '../config.ts';

export async function sendMail(config: Config, to: string, subject: string, text: string) {
  if (!config.smtp) {
    console.log(`\n--- mail (SMTP not configured) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
    return;
  }
  await nodemailer.createTransport(config.smtp).sendMail({ from: config.mailFrom, to, subject, text });
}
