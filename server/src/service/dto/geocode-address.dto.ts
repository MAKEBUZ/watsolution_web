import { AddressRegionDTO } from './address-region.dto';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
export class GeocodeAddressDTO extends AddressRegionDTO {
  @IsString() @IsNotEmpty() @MaxLength(100)
  city: string;
  @IsOptional() @IsString() @MaxLength(200)
  neighborhood?: string;
  @IsOptional() @IsString() @MaxLength(200)
  street?: string;
  @IsOptional() @IsString() @MaxLength(100)
  houseNumber?: string;
}
