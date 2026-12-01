import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindManyOptions, FindOneOptions, Repository } from 'typeorm';
import { Person } from '../domain/person.entity';
import { PersonDTO } from '../service/dto/person.dto';
import { PersonMapper } from '../service/mapper/person.mapper';
import { matchingId, pickFields } from '../security/entity-input';
import { Address } from '../domain/address.entity';
import { User } from '../domain/user.entity';
import { CreatePersonWithAccountDTO } from './dto/create-person-with-account.dto';
import { PersonStatus } from '../domain/enumeration/person-status';
import { AddressService } from './address.service';
import { enrollRegistration, registrationPhone } from './whatsapp-registration';
import { encodePassword } from '../security/password-util';

const relations = {
  address: true,
} as const;

@Injectable()
export class PersonService {
  logger = new Logger('PersonService');

  constructor(@InjectRepository(Person) private personRepository: Repository<Person>, private readonly addresses: AddressService) {}

  async createWithAccount(dto: CreatePersonWithAccountDTO, creator: string): Promise<PersonDTO> {
    const documentNumber = dto.documentNumber.trim();
    if (!documentNumber || Buffer.byteLength(documentNumber, 'utf8') > 72) {
      throw new HttpException('Invalid document number', HttpStatus.BAD_REQUEST);
    }
    dto = await this.addresses.prepareLocation({ ...dto, documentNumber, phone: registrationPhone(dto.phone) });
    const email = dto.email?.trim().toLowerCase() || null;
    const login = email || documentNumber;
    const password = await encodePassword(documentNumber);
    try {
      return await this.personRepository.manager.transaction('SERIALIZABLE', async manager => {
        const users = manager.getRepository(User);
        if (await users.exists({ where: email ? [{ login }, { email }] : { login } })) {
          throw new HttpException('Account already exists', HttpStatus.BAD_REQUEST);
        }
        const audit = { createdBy: creator, lastModifiedBy: creator };
        const address = await manager.getRepository(Address).save({
          ...pickFields<Address>(dto, ['neighborhood', 'street', 'houseNumber', 'city', 'countryCode', 'country', 'stateCode', 'state', 'latitude', 'longitude', 'locationAccuracy']),
          ...audit,
        });
        const user = await users.save({
          login,
          email,
          password,
          firstName: dto.fullName,
          activated: true,
          authorities: [{ name: 'ROLE_USER' }],
          ...audit,
        });
        const person = await manager.getRepository(Person).save({
          ...pickFields<Person>(dto, ['fullName', 'documentNumber', 'phone', 'subscriberNumber']),
          email,
          stratum: dto.stratum ?? 1,
          status: PersonStatus.ACTIVE,
          createdAt: new Date(),
          address,
          userId: String(user.id),
          ...audit,
        });
        await enrollRegistration(manager, user.id, person.id, dto.phone);
        return PersonMapper.fromEntityToDTO(person);
      });
    } catch (error) {
      if (error?.code === '23505' || error?.code === '40001') {
        throw new HttpException('Record already exists or changed. Review and retry.', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  async findById(id: number): Promise<PersonDTO | undefined> {
    const result = await this.personRepository.findOne({
      relations,
      where: { id },
    });
    return PersonMapper.fromEntityToDTO(result);
  }

  async findByFields(options: FindOneOptions<PersonDTO>): Promise<PersonDTO | undefined> {
    const result = await this.personRepository.findOne(options);
    return PersonMapper.fromEntityToDTO(result);
  }

  async findAndCount(options: FindManyOptions<PersonDTO>): Promise<[PersonDTO[], number]> {
    const resultList = await this.personRepository.findAndCount({ ...options, relations });
    const personDTO: PersonDTO[] = [];
    if (resultList && resultList[0]) {
      resultList[0].forEach(person => personDTO.push(PersonMapper.fromEntityToDTO(person)));
      resultList[0] = personDTO;
    }
    return resultList;
  }

  async save(personDTO: PersonDTO, creator?: string): Promise<PersonDTO | undefined> {
    const entity = PersonMapper.fromDTOtoEntity(personDTO);
    if (creator) {
      if (!entity.createdBy) {
        entity.createdBy = creator;
      }
      entity.lastModifiedBy = creator;
    }
    const result = await this.personRepository.save(entity);
    return PersonMapper.fromEntityToDTO(result);
  }

  async update(personDTO: PersonDTO, updater?: string): Promise<PersonDTO | undefined> {
    const id = matchingId(personDTO);
    if (!(await this.personRepository.existsBy({ id }))) throw new HttpException('Record not found', HttpStatus.NOT_FOUND);
    const entity = PersonMapper.fromDTOtoEntity(
      pickFields<PersonDTO>(personDTO, [
        'id',
        'fullName',
        'documentNumber',
        'phone',
        'email',
        'status',
        'subscriberNumber',
        'stratum',
        'address',
      ]),
    );
    if (updater) {
      entity.lastModifiedBy = updater;
    }
    const result = await this.personRepository.save(entity);
    return PersonMapper.fromEntityToDTO(result);
  }

  async deleteById(id: number): Promise<void | undefined> {
    await this.personRepository.delete(id);
    const entityFind = await this.findById(id);
    if (entityFind) {
      throw new HttpException('Error, entity not deleted!', HttpStatus.NOT_FOUND);
    }
  }
}
