import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SiteTextChangeDto {
  @IsString() @MaxLength(200) key: string;
  @IsOptional() @IsString() @MaxLength(20000) fr?: string | null;
  @IsOptional() @IsString() @MaxLength(20000) ar?: string | null;
}
export class SaveSiteContentDto {
  @IsDefined() @IsInt() @Min(0) revision: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SiteTextChangeDto)
  changes: SiteTextChangeDto[];
}
