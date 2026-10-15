import { IsString, MaxLength, MinLength } from 'class-validator';

/** Same rule as a reset or a doctor's first sign-in. */
export class SetPasswordDto {
  @IsString()
  @MinLength(12, { message: 'Password must be at least 12 characters' })
  @MaxLength(128)
  password!: string;
}
