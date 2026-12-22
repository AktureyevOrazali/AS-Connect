import {
  IsBase64,
  IsString,
  IsUUID,
  IsOptional,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SubmitDocumentDto {
  @IsOptional()
  @IsUUID()
  approverId?: string;
  @IsOptional()
  @IsUUID()
  secondApproverId?: string;
}

export class PreflightDocumentDto {
  @IsOptional() @IsUUID() approverId?: string;
  @IsOptional() @IsUUID() secondApproverId?: string;
}

export class SigningVersionDto {
  @IsString()
  @MinLength(64)
  @MaxLength(64)
  hash: string;
}

export class SignDocumentDto extends SigningVersionDto {
  @IsBase64(
    {},
    {
      message:
        'CMS-подпись должна быть передана в формате Base64 без PEM-заголовков и переносов строк.',
    },
  )
  @MaxLength(250000)
  cms: string;
}
