import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { BatchImportTarget } from '@minecolabs/shared';

export class BatchImportRowInputDto {
  @IsInt()
  @Min(1)
  rowNumber!: number;

  @IsObject()
  values!: Record<string, string>;
}

export class ExecuteBatchImportDto {
  @IsEnum(BatchImportTarget)
  target!: BatchImportTarget;

  @IsOptional()
  @IsIn(['UPSERT', 'SKIP_EXISTING'])
  mode?: 'UPSERT' | 'SKIP_EXISTING';

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsOptional()
  @IsBoolean()
  skipInvalidRows?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BatchImportRowInputDto)
  rows!: BatchImportRowInputDto[];
}
