import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class BrandDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) name_ar?: string;
}
export class DeliveryZoneDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  cities: string[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999) fee: number;
}
export class DeliveryDto {
  @IsString() @MinLength(1) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) name_ar?: string;
  @IsBoolean() enabled: boolean;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999999) fee: number;
  @IsInt() @Min(0) @Max(365) minDays: number;
  @IsInt() @Min(0) @Max(365) maxDays: number;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999)
  freeAbove?: number | null;
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DeliveryZoneDto)
  zones: DeliveryZoneDto[];
}
export class PaymentsDto {
  @IsBoolean() codEnabled: boolean;
  @IsBoolean() cardEnabled: boolean;
}
