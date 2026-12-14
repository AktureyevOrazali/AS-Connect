import { Module } from '@nestjs/common';
import { HonorsController } from './honors.controller';
import { HonorsService } from './honors.service';

@Module({ controllers: [HonorsController], providers: [HonorsService] })
export class HonorsModule {}
