import { LocationCatalogService } from '../service/location-catalog.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Address } from '../domain/address.entity';
import { AddressController } from '../web/rest/address.controller';
import { AddressService } from '../service/address.service';
import { AddressGeocodingService } from '../service/address-geocoding.service';

@Module({
  imports: [TypeOrmModule.forFeature([Address])],
  controllers: [AddressController],
  providers: [AddressService, AddressGeocodingService, LocationCatalogService],
  exports: [AddressService],
})
export class AddressModule {}
