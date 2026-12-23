import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

const DOCUMENT_TYPES = ['cnh', 'profile_photo', 'other'] as const;
const MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;

export class UploadCourierDocumentDto {
  @IsIn(DOCUMENT_TYPES)
  type: (typeof DOCUMENT_TYPES)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName: string;

  @IsIn(MIME_TYPES)
  mimeType: (typeof MIME_TYPES)[number];

  @IsString()
  @MinLength(4)
  @MaxLength(7_000_000)
  contentBase64: string;
}
