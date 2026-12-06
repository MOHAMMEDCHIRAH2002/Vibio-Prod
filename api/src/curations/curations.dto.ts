import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateCurationDto {
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(180) title: string;
  @IsOptional() @IsString() @MaxLength(180) title_ar?: string;
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(180)
  slug: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsString() @MaxLength(10000) description_ar?: string;
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Matches(/^(?:\/(?!\/)[^\s\\]*|https?:\/\/[^\s]+|)$/)
  image?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @ArrayUnique()
  @IsString({ each: true })
  productIds?: string[];
}
export class UpdateCurationDto extends PartialType(CreateCurationDto) {}
export class ReorderCurationsDto {
  @IsArray()
  @ArrayMaxSize(5000)
  @ArrayUnique()
  @IsString({ each: true })
  ids: string[];
}
