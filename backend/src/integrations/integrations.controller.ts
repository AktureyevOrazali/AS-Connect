import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CsvJobsService } from './csv-jobs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { IntegrationsService } from './integrations.service';
import { CsvWatcherService } from './csv-watcher.service';
import {
  TestIntegrationDto,
  UpsertIntegrationDto,
} from './dto/upsert-integration.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR', 'DEPUTY')
@Controller('integrations')
export class IntegrationsController {
  constructor(
    private readonly integrationsService: IntegrationsService,
    private readonly csvWatcherService: CsvWatcherService,
    private readonly csvJobsService: CsvJobsService,
  ) {}

  @Get()
  findAll() {
    return this.integrationsService.findAll();
  }

  @Post(':type/csv-jobs')
  enqueueScan(@Param('type') type: string) {
    return this.csvJobsService.enqueue(type);
  }

  @Get('csv-jobs/:id')
  scanStatus(@Param('id', ParseUUIDPipe) id: string) {
    return this.csvJobsService.status(id);
  }

  @Get(':type')
  findOne(@Param('type') type: string) {
    return this.integrationsService.findByType(type.toUpperCase());
  }

  @Put(':type')
  async upsert(@Param('type') type: string, @Body() dto: UpsertIntegrationDto) {
    const result = await this.integrationsService.upsert(
      type.toUpperCase(),
      dto,
    );
    if (type.toUpperCase() === 'HIKCENTRAL') {
      await this.csvWatcherService.restart();
    }
    return result;
  }

  @Post(':type/test')
  test(@Param('type') type: string, @Body() dto: TestIntegrationDto) {
    return this.integrationsService.testConnection(type.toUpperCase(), dto);
  }

  @Post(':type/scan-csv')
  async scanCsv(@Param('type') type: string) {
    if (type.toUpperCase() !== 'HIKCENTRAL') {
      return { message: 'Only HIKCENTRAL supports CSV scan' };
    }
    await this.csvWatcherService.restart();
    return { message: 'CSV watcher restarted' };
  }

  @Post(':type/scan-csv-now')
  async scanCsvNow(@Param('type') type: string) {
    if (type.toUpperCase() !== 'HIKCENTRAL') {
      return { message: 'Only HIKCENTRAL supports CSV scan' };
    }
    return this.csvWatcherService.scanNow();
  }
}
