import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindManyOptions, FindOneOptions, Repository } from 'typeorm';
import { Address } from '../domain/address.entity';
import { AddressDTO } from '../service/dto/address.dto';
import { AddressMapper } from '../service/mapper/address.mapper';
import { AddressGeocodingService } from './address-geocoding.service';
import { matchingId } from '../security/entity-input';

@Injectable()
export class AddressService {
  logger = new Logger('AddressService');

  constructor(@InjectRepository(Address) private addressRepository: Repository<Address>, private readonly geocoding: AddressGeocodingService) {}

  async prepareLocation<T extends AddressDTO>(address: T): Promise<T> {
    AddressService.validateCoordinates(address);
    if (address.latitude != null && address.longitude != null && ['address', 'manual'].includes(address.locationAccuracy)) return address;
    const { latitude, longitude, locationAccuracy } = await this.geocoding.locate(address);
    if (!['address', 'manual'].includes(locationAccuracy)) throw new HttpException('Confirma la ubicación exacta de la vivienda en el mapa.', HttpStatus.BAD_REQUEST);
    return { ...address, latitude, longitude, locationAccuracy };
  }

  static validateCoordinates(address: Pick<AddressDTO, 'latitude' | 'longitude'>) {
    const { latitude, longitude } = address;
    if (latitude == null && longitude == null) return;
    if (latitude == null || longitude == null ||
      String(latitude).trim() === '' || String(longitude).trim() === '' ||
      !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) ||
      Math.abs(Number(latitude)) > 90 || Math.abs(Number(longitude)) > 180) {
      throw new HttpException('La dirección debe incluir una latitud y longitud válidas.', HttpStatus.BAD_REQUEST);
    }
  }

  async findById(id: number): Promise<AddressDTO | undefined> {
    const result = await this.addressRepository.findOne({
      where: { id },
    });
    return AddressMapper.fromEntityToDTO(result);
  }

  async findByFields(options: FindOneOptions<AddressDTO>): Promise<AddressDTO | undefined> {
    const result = await this.addressRepository.findOne(options);
    return AddressMapper.fromEntityToDTO(result);
  }

  async findAndCount(options: FindManyOptions<AddressDTO>): Promise<[AddressDTO[], number]> {
    const resultList = await this.addressRepository.findAndCount(options);
    const addressDTO: AddressDTO[] = [];
    if (resultList && resultList[0]) {
      resultList[0].forEach(address => addressDTO.push(AddressMapper.fromEntityToDTO(address)));
      resultList[0] = addressDTO;
    }
    return resultList;
  }

  async save(addressDTO: AddressDTO, creator?: string): Promise<AddressDTO | undefined> {
    addressDTO = await this.prepareLocation(addressDTO);
    const entity = AddressMapper.fromDTOtoEntity(addressDTO);
    if (creator) {
      if (!entity.createdBy) {
        entity.createdBy = creator;
      }
      entity.lastModifiedBy = creator;
    }
    const result = await this.addressRepository.save(entity);
    return AddressMapper.fromEntityToDTO(result);
  }

  async update(addressDTO: AddressDTO, updater?: string): Promise<AddressDTO | undefined> {
    AddressService.validateCoordinates(addressDTO);
    const id = matchingId(addressDTO);
    if (!(await this.addressRepository.existsBy({ id }))) throw new HttpException('Record not found', HttpStatus.NOT_FOUND);
    addressDTO = await this.prepareLocation(addressDTO);
    const entity = AddressMapper.fromDTOtoEntity(addressDTO);
    if (updater) {
      entity.lastModifiedBy = updater;
    }
    const result = await this.addressRepository.save(entity);
    return AddressMapper.fromEntityToDTO(result);
  }

  async deleteById(id: number): Promise<void | undefined> {
    await this.addressRepository.delete(id);
    const entityFind = await this.findById(id);
    if (entityFind) {
      throw new HttpException('Error, entity not deleted!', HttpStatus.NOT_FOUND);
    }
  }
}
