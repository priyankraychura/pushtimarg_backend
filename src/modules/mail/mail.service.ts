import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter?: Transporter;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');

    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.config.get<number>('SMTP_PORT', 587),
        secure: this.config.get<string>('SMTP_SECURE') === 'true',
        auth: this.config.get<string>('SMTP_USER')
          ? {
              user: this.config.get<string>('SMTP_USER'),
              pass: this.config.get<string>('SMTP_PASS'),
            }
          : undefined,
      });
    }
  }

  async sendVerificationEmail(email: string, name: string, verificationUrl: string): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`Email verification link for ${email}: ${verificationUrl}`);
      return;
    }

    await this.transporter.sendMail({
      to: email,
      from: this.config.get<string>('MAIL_FROM', 'no-reply@example.com'),
      subject: 'Verify your email',
      text: `Hi ${name}, verify your email using this link: ${verificationUrl}`,
      html: `<p>Hi ${name},</p><p>Please verify your email:</p><p><a href="${verificationUrl}">Verify email</a></p>`,
    });
  }

  async sendPasswordResetOtp(email: string, name: string, otp: string): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`Password reset OTP for ${email}: ${otp}`);
      return;
    }

    await this.transporter.sendMail({
      to: email,
      from: this.config.get<string>('MAIL_FROM', 'no-reply@example.com'),
      subject: 'Reset your password',
      text: `Hi ${name}, use this OTP to reset your password: ${otp}. It expires in 10 minutes.`,
      html: `<p>Hi ${name},</p><p>Use this OTP to reset your password:</p><p><strong>${otp}</strong></p><p>This OTP expires in 10 minutes.</p>`,
    });
  }
}
