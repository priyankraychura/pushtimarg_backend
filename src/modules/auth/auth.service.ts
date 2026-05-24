import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { MailService } from '../mail/mail.service';
import { UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyPasswordResetOtpDto } from './dto/verify-password-reset-otp.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.create({ ...dto, passwordHash });

    void this.createAndSendVerificationEmail(user).catch((error: unknown) => {
      this.logger.warn(`Failed to send verification email: ${String(error)}`);
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.buildAuthResponse(user);
  }

  async verifyEmail(token: string) {
    const tokenHash = this.hashToken(token);
    const verified = await this.usersService.verifyEmail(tokenHash);

    if (!verified) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    return { verified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmail(dto.email);

    if (user) {
      const otp = this.createOtp();
      const otpHash = this.hashToken(otp);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await this.usersService.setPasswordResetOtp(user._id, otpHash, expiresAt);

      void this.mailService.sendPasswordResetOtp(user.email, user.name, otp).catch((error: unknown) => {
        this.logger.warn(`Failed to send password reset OTP: ${String(error)}`);
      });
    }

    return {
      message: 'If an account exists for this email, a password reset OTP has been sent.',
    };
  }

  async verifyPasswordResetOtp(dto: VerifyPasswordResetOtpDto) {
    const resetToken = randomBytes(32).toString('hex');
    const verified = await this.usersService.setPasswordResetToken(
      dto.email,
      this.hashToken(dto.otp),
      this.hashToken(resetToken),
      new Date(Date.now() + 10 * 60 * 1000),
    );

    if (!verified) {
      throw new BadRequestException('Invalid or expired OTP');
    }

    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const reset = await this.usersService.resetPassword(
      dto.email,
      this.hashToken(dto.resetToken),
      passwordHash,
    );

    if (!reset) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    return { reset: true };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return this.serializeUser(user);
  }

  private async createAndSendVerificationEmail(user: UserDocument): Promise<void> {
    const token = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(token);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await this.usersService.setEmailVerificationToken(user._id, tokenHash, expiresAt);

    const appUrl = this.config.get<string>('APP_URL', 'http://localhost:3000');
    const apiPrefix = this.config.get<string>('API_PREFIX', 'api/v1');
    const verificationUrl = `${appUrl}/${apiPrefix}/auth/verify-email?token=${token}`;

    await this.mailService.sendVerificationEmail(user.email, user.name, verificationUrl);
  }

  private buildAuthResponse(user: UserDocument) {
    const serializedUser = this.serializeUser(user);
    const accessToken = this.jwtService.sign({
      sub: serializedUser.id,
      email: serializedUser.email,
    });

    return {
      accessToken,
      user: serializedUser,
    };
  }

  private serializeUser(user: UserDocument) {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      isEmailVerified: user.isEmailVerified,
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private createOtp(): string {
    return randomBytes(3).readUIntBE(0, 3).toString().padStart(8, '0').slice(0, 6);
  }
}
