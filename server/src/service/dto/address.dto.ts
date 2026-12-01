import { AddressRegionDTO } from './address-region.dto';
/* eslint-disable @typescript-eslint/no-unused-vars */
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsLatitude, IsLongitude, IsIn } from 'class-validator';

/**
 * A AddressDTO object.
 */
export class AddressDTO extends AddressRegionDTO {
  id?: number;

  @IsNotEmpty()
  @ApiProperty({ description: 'neighborhood field' })
  neighborhood: string;

  @ApiProperty({ description: 'street field', required: false })
  street?: string;

  @ApiProperty({ description: 'houseNumber field', required: false })
  houseNumber?: string;

  @IsNotEmpty()
  @ApiProperty({ description: 'city field' })
  city: string;

  @ApiProperty({ description: 'latitude field', required: false })
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiProperty({ description: 'longitude field', required: false })
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  // jhipster-needle-entity-add-field - JHipster will add fields here, do not remove
  @IsOptional()
  @IsIn(['address', 'street', 'neighborhood', 'city', 'manual'])
  locationAccuracy?: string;
}
