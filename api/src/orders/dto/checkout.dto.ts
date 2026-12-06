import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  IsDefined,
} from 'class-validator';
export class CheckoutAddressDto {
  @IsString() @MinLength(2) @MaxLength(200) fullName: string;
  @IsString() @MinLength(8) @MaxLength(40) phone: string;
  @IsString() @MinLength(5) @MaxLength(500) line1: string;
  @IsOptional() @IsString() @MaxLength(500) line2?: string;
  @IsString() @MinLength(2) @MaxLength(120) city: string;
  @IsOptional() @IsString() @MaxLength(120) state?: string;
  @IsOptional() @IsString() @MaxLength(30) postalCode?: string;
  @IsString() @MinLength(2) @MaxLength(120) country: string;
}
export class DirectPurchaseDto {
  @IsString() @MinLength(1) variantId: string;
  @IsInt() @Min(1) @Max(999) quantity: number;
}
export class CheckoutDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => CheckoutAddressDto)
  shippingAddress: CheckoutAddressDto;
  @IsIn(['cod', 'card']) paymentMethod: string;
  @IsOptional() @IsString() shippingMethodId?: string;
  @IsOptional() @IsNumber() @Min(0) expectedShippingCost?: number;
  @IsOptional()
  @ValidateNested()
  @Type(() => DirectPurchaseDto)
  directPurchase?: DirectPurchaseDto;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(100) promoCode?: string;
  @IsOptional() @IsNumber() @Min(0) redeemPoints?: number;
  @IsOptional() @IsString() @MaxLength(200) idempotencyKey?: string;
}
