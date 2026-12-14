import { Module } from '@nestjs/common';
import { PeopleService } from './people.service';
import { PeopleImportService } from './people-import.service';
import { PeopleController } from './people.controller';
import { EnbekService } from './enbek.service';

@Module({
  controllers: [PeopleController],
  providers: [PeopleService, PeopleImportService, EnbekService],
  exports: [PeopleService],
})
export class PeopleModule {}
