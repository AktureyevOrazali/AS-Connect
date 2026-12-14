import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class EnbekOrganizationDto {
  @IsUUID()
  organizationId: string;
}

export class EnbekImportDto extends EnbekOrganizationDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  periodBegin?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  periodEnd?: string;
}

export class EnbekSubmitDto {
  @IsUUID('4')
  requestId: string;

  @IsString()
  @Length(1, 250000)
  signedXml: string;
}
