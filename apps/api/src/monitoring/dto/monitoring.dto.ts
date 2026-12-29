import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class IngestNetworkClientDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  mac?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ip?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsNumber()
  signalDbm?: number;

  @IsOptional()
  @IsIn(['LAN', 'WLAN'])
  connectionType?: 'LAN' | 'WLAN';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  port?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ssid?: string;
}

export class IngestNetworkNodeDto {
  @IsInt()
  @Min(1)
  librenmsDeviceId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  hostname?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ipAddress?: string;

  @IsOptional()
  @IsIn(['ROUTER', 'TOWER', 'REPEATER', 'SWITCH', 'AP', 'MESH'])
  deviceType?: 'ROUTER' | 'TOWER' | 'REPEATER' | 'SWITCH' | 'AP' | 'MESH';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  siteArea?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60_000)
  pingMs?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60_000)
  jitterMs?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  packetLoss?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  clientCount?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IngestNetworkClientDto)
  clients?: IngestNetworkClientDto[];
}

export class IngestNetworkLinkDto {
  @IsInt()
  @Min(1)
  fromDeviceId!: number;

  @IsInt()
  @Min(1)
  toDeviceId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  localPort?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  remotePort?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  status?: string;

  @IsOptional()
  @IsIn(['LAN', 'WLAN', 'MESH'])
  linkType?: 'LAN' | 'WLAN' | 'MESH';

  @IsOptional()
  @IsNumber()
  @Min(-120)
  @Max(0)
  signalDbm?: number;
}

export class IngestMonitoringPayloadDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  siteId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  siteName?: string;

  @IsOptional()
  @IsISO8601()
  timestamp?: string;

  @IsIn(['fast', 'full'])
  syncType!: 'fast' | 'full';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IngestNetworkNodeDto)
  nodes!: IngestNetworkNodeDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IngestNetworkLinkDto)
  links?: IngestNetworkLinkDto[];
}

export class UpdateNetworkAssetDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  displayName?: string;

  @IsOptional()
  @IsIn(['ROUTER', 'TOWER', 'REPEATER', 'SWITCH', 'AP', 'MESH'])
  deviceType?: 'ROUTER' | 'TOWER' | 'REPEATER' | 'SWITCH' | 'AP' | 'MESH';

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  siteArea?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;
}

export class CreateManualNetworkLinkDto {
  @IsString()
  @MinLength(4)
  @MaxLength(64)
  fromAssetId!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(64)
  toAssetId!: string;

  @IsOptional()
  @IsIn(['LAN', 'WLAN', 'MESH'])
  linkType?: 'LAN' | 'WLAN' | 'MESH';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  localPort?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  remotePort?: string;

  @IsOptional()
  @IsNumber()
  @Min(-120)
  @Max(0)
  signalDbm?: number | null;
}
