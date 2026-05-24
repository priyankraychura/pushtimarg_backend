import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateUserDto } from './dto/create-user.dto';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  async create(dto: CreateUserDto & { passwordHash: string }): Promise<UserDocument> {
    const existing = await this.userModel.exists({ email: dto.email.toLowerCase() });

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    return this.userModel.create({
      name: dto.name,
      email: dto.email.toLowerCase(),
      passwordHash: dto.passwordHash,
    });
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() }).exec();
  }

  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+passwordHash')
      .exec();
  }

  findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async setEmailVerificationToken(
    userId: Types.ObjectId,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.userModel
      .updateOne(
        { _id: userId },
        {
          emailVerificationTokenHash: tokenHash,
          emailVerificationTokenExpiresAt: expiresAt,
        },
      )
      .exec();
  }

  async verifyEmail(tokenHash: string): Promise<boolean> {
    const result = await this.userModel
      .updateOne(
        {
          emailVerificationTokenHash: tokenHash,
          emailVerificationTokenExpiresAt: { $gt: new Date() },
        },
        {
          isEmailVerified: true,
          $unset: {
            emailVerificationTokenHash: '',
            emailVerificationTokenExpiresAt: '',
          },
        },
      )
      .exec();

    return result.modifiedCount > 0;
  }

  async setPasswordResetOtp(
    userId: Types.ObjectId,
    otpHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.userModel
      .updateOne(
        { _id: userId },
        {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: expiresAt,
          $unset: {
            passwordResetTokenHash: '',
            passwordResetTokenExpiresAt: '',
          },
        },
      )
      .exec();
  }

  async setPasswordResetToken(
    email: string,
    otpHash: string,
    resetTokenHash: string,
    resetTokenExpiresAt: Date,
  ): Promise<boolean> {
    const result = await this.userModel
      .updateOne(
        {
          email: email.toLowerCase(),
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpiresAt: { $gt: new Date() },
        },
        {
          passwordResetTokenHash: resetTokenHash,
          passwordResetTokenExpiresAt: resetTokenExpiresAt,
          $unset: {
            passwordResetOtpHash: '',
            passwordResetOtpExpiresAt: '',
          },
        },
      )
      .exec();

    return result.modifiedCount > 0;
  }

  async resetPassword(
    email: string,
    resetTokenHash: string,
    passwordHash: string,
  ): Promise<boolean> {
    const result = await this.userModel
      .updateOne(
        {
          email: email.toLowerCase(),
          passwordResetTokenHash: resetTokenHash,
          passwordResetTokenExpiresAt: { $gt: new Date() },
        },
        {
          passwordHash,
          $unset: {
            passwordResetTokenHash: '',
            passwordResetTokenExpiresAt: '',
            passwordResetOtpHash: '',
            passwordResetOtpExpiresAt: '',
          },
        },
      )
      .exec();

    return result.modifiedCount > 0;
  }
}
