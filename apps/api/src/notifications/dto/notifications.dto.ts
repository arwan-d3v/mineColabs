import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PushChannel } from '@prisma/client';

export class RegisterPushSubscriptionDto {
  @IsEnum(PushChannel)
  channel!: PushChannel;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  endpoint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  p256dh?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  auth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  deviceToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  userAgent?: string;
}
