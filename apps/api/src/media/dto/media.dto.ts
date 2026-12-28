import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MediaCategory, MediaEntityType } from '@prisma/client';

export class UploadMediaDto {
  @IsEnum(MediaEntityType)
  entityType!: MediaEntityType;

  @IsString()
  @MaxLength(80)
  entityId!: string;

  @IsOptional()
  @IsEnum(MediaCategory)
  category?: MediaCategory;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  caption?: string;

  @IsOptional()
  @IsDateString()
  capturedAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  gpsLat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  gpsLng?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5_000_000)
  gpsAccuracyM?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientMutationId?: string;
}

export class ListMediaQueryDto {
  @IsEnum(MediaEntityType)
  entityType!: MediaEntityType;

  @IsString()
  @MaxLength(80)
  entityId!: string;

  @IsOptional()
  @IsEnum(MediaCategory)
  category?: MediaCategory;
}

export class BulkDeleteMediaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids!: string[];
}
