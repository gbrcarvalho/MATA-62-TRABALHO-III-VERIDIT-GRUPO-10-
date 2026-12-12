import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CaptureType } from '../../domain/enums.js';

export class CreateCaptureDto {
  @IsString()
  @IsNotEmpty()
  readonly url!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly title!: string;

  @IsEnum(CaptureType)
  readonly type!: CaptureType;
}
