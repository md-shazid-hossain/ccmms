import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ReopenDecision } from '../../common/enums/ccmms.enums';

export class CloseComplaintDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @Length(5, 2000)
  closureNote: string;
}

export class ReworkComplaintDto {
  @IsInt()
  @Min(1)
  version: number;

  @IsString()
  @Length(5, 2000)
  reason: string;

  @IsOptional()
  @IsUUID()
  technicianId?: string; // If omitted, returns to UNDER_REVIEW for triage

  @IsOptional()
  @IsString()
  @Length(5, 2000)
  instructions?: string;
}

export class SubmitFeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class CreateReopenRequestDto {
  @IsString()
  @Length(5, 2000)
  reason: string;
}

export class DecideReopenRequestDto {
  @IsEnum([ReopenDecision.APPROVED, ReopenDecision.DENIED])
  decision: ReopenDecision.APPROVED | ReopenDecision.DENIED;

  @IsString()
  @Length(5, 2000)
  decisionReason: string;
}
