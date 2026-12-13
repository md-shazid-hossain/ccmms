import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
} from 'class-validator';
import { Visibility } from '../../common/enums/ccmms.enums';

export class AssignJobDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsUUID()
  technicianId: string;

  @IsString()
  @Length(5, 2000)
  instructions: string;

  @IsOptional()
  @IsString()
  @Length(5, 2000)
  reason?: string; // Required when reassigning an existing job
}

export class UnassignJobDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @Length(5, 2000)
  reason: string;
}

export class DeclineJobDto {
  @IsString()
  @Length(5, 2000)
  reason: string;
}

export class AddWorkNoteDto {
  @IsString()
  @Length(5, 2000)
  noteText: string;

  @IsOptional()
  @IsEnum(Visibility)
  visibility?: Visibility = Visibility.RESIDENT_VISIBLE;
}

export class HoldJobDto {
  @IsString()
  @Length(5, 2000)
  reason: string;
}

export class ResumeJobDto {
  @IsOptional()
  @IsString()
  @Length(5, 2000)
  noteText?: string;
}

export class CompleteJobDto {
  @IsString()
  @Length(5, 2000)
  summary: string;
}
