import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { BaseDTO } from './base.dto';

// Optional for compatibility with existing addresses and API clients.
export class AddressRegionDTO extends BaseDTO {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  stateCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;
}
