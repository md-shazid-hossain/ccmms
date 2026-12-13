import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @Length(2, 100)
  name: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(12, 128)
  password: string;

  @IsUUID()
  locationId: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(1, 128)
  password: string;
}

export class CompleteResetDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(10, 128)
  temporaryCredential: string;

  @IsString()
  @Length(12, 128)
  newPassword: string;
}
