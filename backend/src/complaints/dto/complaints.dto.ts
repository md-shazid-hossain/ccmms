import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { ComplaintStatus } from '../../common/enums/ccmms.enums';

export class CreateComplaintDto {
  @IsUUID()
  categoryId: string;

  @IsUUID()
  locationId: string;

  @IsString()
  @Length(5, 120)
  title: string;

  @IsString()
  @Length(10, 2000)
  originalDescription: string;

  @IsString()
  @Length(8, 128)
  submissionToken: string;
}

export class ComplaintQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  priorityId?: string;

  @IsOptional()
  @IsUUID()
  technicianId?: string;

  @IsOptional()
  @IsString()
  overdue?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class ReviewComplaintDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  priorityId?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;
}

export class RequestClarificationDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @Length(5, 2000)
  requestText: string;
}

export class RespondClarificationDto {
  @IsString()
  @Length(5, 2000)
  responseText: string;
}

export class RejectComplaintDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @Length(5, 2000)
  reason: string;
}
