import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PeopleService } from './people.service';
import { PeoplePageQueryDto } from './dto/people-page-query.dto';
import { PeopleImportService } from './people-import.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { UpdatePersonStatusDto } from './dto/update-person-status.dto';
import {
  EnbekImportDto,
  EnbekOrganizationDto,
  EnbekSubmitDto,
} from './dto/enbek.dto';
import { EnbekService } from './enbek.service';
import { UpdatePersonNotesDto } from './dto/update-person-notes.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

@UseGuards(JwtAuthGuard)
@Controller('people')
export class PeopleController {
  constructor(
    private readonly peopleService: PeopleService,
    private readonly peopleImportService: PeopleImportService,
    private readonly enbek: EnbekService,
  ) {}

  @Get()
  findAll(
    @CurrentUser() user: RequestUser,
    @Query('compact') compact?: string,
  ) {
    return this.peopleService.findAll(user, compact === 'true');
  }

  @Get('page')
  findPage(
    @CurrentUser() user: RequestUser,
    @Query() query: PeoplePageQueryDto,
  ) {
    return this.peopleService.findPage(user, query);
  }

  @Get('fired')
  findAllFired(@CurrentUser() user: RequestUser) {
    return this.peopleService.findAllFired(user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
    @Query('organizationId', new ParseUUIDPipe({ optional: true }))
    organizationId?: string,
  ) {
    return this.peopleService.findCard(id, user, organizationId);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.peopleService.updateStatus(id, dto.status, user);
  }

  @Patch(':id/notes')
  @UseGuards(RolesGuard)
  @Roles('DIRECTOR', 'DEPUTY', 'HR')
  updateNotes(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonNotesDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.peopleService.updateNotes(id, dto.notes, user);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  create(@Body() dto: CreatePersonDto, @CurrentUser() user: RequestUser) {
    return this.peopleService.create(dto, user);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.peopleService.update(id, dto, user);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.peopleService.remove(id, user);
  }

  @Post('import-csv')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  async importCsv(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: RequestUser,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }
    const csv = file.buffer.toString('utf-8');
    return this.peopleImportService.importFromCsv(csv, user);
  }

  @Post('enbek/import/prepare')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  prepareEnbekImport(
    @Body() dto: EnbekImportDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enbek.prepareImport(dto, user);
  }

  @Post('enbek/import')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  importEnbek(@Body() dto: EnbekSubmitDto, @CurrentUser() user: RequestUser) {
    return this.enbek.importContracts(dto, user);
  }

  @Post('enbek/enroll/prepare')
  @UseGuards(RolesGuard)
  @Roles('DIRECTOR')
  prepareEnbekEnrollment(
    @Body() dto: EnbekOrganizationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.enbek.prepareEnrollment(dto.organizationId, user);
  }

  @Post('enbek/enroll')
  @UseGuards(RolesGuard)
  @Roles('DIRECTOR')
  enrollEnbek(@Body() dto: EnbekSubmitDto, @CurrentUser() user: RequestUser) {
    return this.enbek.enroll(dto, user);
  }
}
