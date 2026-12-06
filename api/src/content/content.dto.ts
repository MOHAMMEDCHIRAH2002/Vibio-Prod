import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ContentItemDto {
  @IsBoolean() enabled: boolean;
  @IsString() @MaxLength(180) title: string;
  @IsString() @MaxLength(180) title_ar: string;
  // Legacy card fields remain readable; curated cards are managed separately.
  @IsString() @MaxLength(500) @Matches(/^(?:\/(?!\/)[^\s\\]*|)$/) href: string;
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Matches(/^(?:\/(?!\/)[^\s\\]*|https?:\/\/[^\s]+|)$/)
  image?: string;
}
export class ContentSectionDto {
  @IsBoolean() enabled: boolean;
  @IsString() @MaxLength(180) title: string;
  @IsString() @MaxLength(180) title_ar: string;
  @IsOptional() @IsString() @MaxLength(500) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(500) subtitle_ar?: string;
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ContentItemDto)
  items: ContentItemDto[];
}
export class HomepageContentDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => ContentSectionDto)
  announcement: ContentSectionDto;
  @IsDefined()
  @ValidateNested()
  @Type(() => ContentSectionDto)
  selections: ContentSectionDto;
  @IsDefined()
  @ValidateNested()
  @Type(() => ContentSectionDto)
  rituals: ContentSectionDto;
}
