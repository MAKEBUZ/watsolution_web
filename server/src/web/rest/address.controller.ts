import { LocationCatalogService } from '../../service/location-catalog.service';
import { allowedSortFields } from '../../domain/base/allowed-sort-fields';
import { matchingId } from '../../security/entity-input';
import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  Post as PostMethod,
  Put,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AddressDTO } from '../../service/dto/address.dto';
import { AddressService } from '../../service/address.service';
import { AddressGeocodingService } from '../../service/address-geocoding.service';
import { GeocodeAddressDTO } from '../../service/dto/geocode-address.dto';
import { Page, PageRequest } from '../../domain/base/pagination.entity';
import { AuthGuard, RoleType, Roles, RolesGuard } from '../../security';
import { HeaderUtil } from '../../client/header-util';
import { Request } from '../../client/request';
import { LoggingInterceptor } from '../../client/interceptors/logging.interceptor';

@Controller('api/addresses')
@UseGuards(AuthGuard, RolesGuard)
@UseInterceptors(LoggingInterceptor, ClassSerializerInterceptor)
@ApiBearerAuth()
@ApiTags('addresses')
export class AddressController {
  logger = new Logger('AddressController');

  constructor(private readonly addressService: AddressService, private readonly geocodingService: AddressGeocodingService, private readonly catalog: LocationCatalogService) {}

  @Get('/countries')
  @Roles(RoleType.ADMIN)
  countries() { return this.catalog.countries(); }

  @Get('/countries/:country/states')
  @Roles(RoleType.ADMIN)
  states(@Param('country') country: string) { return this.catalog.states(country); }

  @Get('/countries/:country/states/:state/cities')
  @Roles(RoleType.ADMIN)
  cities(@Param('country') country: string, @Param('state') state: string) { return this.catalog.cities(country, state); }

  @PostMethod('/locate')
  @Roles(RoleType.ADMIN)
  async locate(@Body() address: GeocodeAddressDTO) {
    return this.geocodingService.locate(address);
  }

  @Get('/')
  @Roles(RoleType.ADMIN)
  @ApiResponse({
    status: 200,
    description: 'List all records',
    type: AddressDTO,
  })
  async getAll(@Req() req: Request): Promise<AddressDTO[]> {
    const pageRequest: PageRequest = new PageRequest(req.query.page, req.query.size, req.query.sort ?? 'id,ASC', allowedSortFields.address);
    const [results, count] = await this.addressService.findAndCount({
      skip: +pageRequest.page * pageRequest.size,
      take: +pageRequest.size,
      order: pageRequest.sort.asOrder(),
    });
    HeaderUtil.addPaginationHeaders(req.res, new Page(results, count, pageRequest));
    return results;
  }

  @Get('/:id')
  @Roles(RoleType.ADMIN)
  @ApiResponse({
    status: 200,
    description: 'The found record',
    type: AddressDTO,
  })
  async getOne(@Param('id') id: number): Promise<AddressDTO> {
    return await this.addressService.findById(id);
  }

  @PostMethod('/')
  @Roles(RoleType.ADMIN)
  @ApiOperation({ summary: 'Create address' })
  @ApiResponse({
    status: 201,
    description: 'The record has been successfully created.',
    type: AddressDTO,
  })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  async post(@Req() req: Request, @Body() addressDTO: AddressDTO): Promise<AddressDTO> {
    const created = await this.addressService.save(addressDTO, req.user?.login);
    HeaderUtil.addEntityCreatedHeaders(req.res, 'Address', created.id);
    return created;
  }

  @Put('/')
  @Roles(RoleType.ADMIN)
  @ApiOperation({ summary: 'Update address' })
  @ApiResponse({
    status: 200,
    description: 'The record has been successfully updated.',
    type: AddressDTO,
  })
  async put(@Req() req: Request, @Body() addressDTO: AddressDTO): Promise<AddressDTO> {
    HeaderUtil.addEntityCreatedHeaders(req.res, 'Address', addressDTO.id);
    return await this.addressService.update(addressDTO, req.user?.login);
  }

  @Put('/:id')
  @Roles(RoleType.ADMIN)
  @ApiOperation({ summary: 'Update address with id' })
  @ApiResponse({
    status: 200,
    description: 'The record has been successfully updated.',
    type: AddressDTO,
  })
  async putId(@Req() req: Request, @Body() addressDTO: AddressDTO, @Param('id') id: string): Promise<AddressDTO> {
    addressDTO.id = matchingId(addressDTO, id);
    HeaderUtil.addEntityCreatedHeaders(req.res, 'Address', addressDTO.id);
    return await this.addressService.update(addressDTO, req.user?.login);
  }

  @Delete('/:id')
  @Roles(RoleType.ADMIN)
  @ApiOperation({ summary: 'Delete address' })
  @ApiResponse({
    status: 204,
    description: 'The record has been successfully deleted.',
  })
  async deleteById(@Req() req: Request, @Param('id') id: number): Promise<void> {
    HeaderUtil.addEntityDeletedHeaders(req.res, 'Address', id);
    return await this.addressService.deleteById(id);
  }
}
