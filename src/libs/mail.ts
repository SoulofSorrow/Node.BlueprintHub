import nodemailer from 'nodemailer';
import type { Config } from '../config.ts';

export async function sendMail(config: Config, to: string, subject: string, text: string) {
  if (!config.smtpUrl) {
    console.log(`\n--- mail (SMTP_URL not set) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
    return;
  }
  await nodemailer.createTransport(config.smtpUrl).sendMail({ from: config.mailFrom, to, subject, text });
}
