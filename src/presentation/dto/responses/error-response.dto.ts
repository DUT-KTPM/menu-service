import { ApiProperty } from '@nestjs/swagger';

export class ErrorDto {
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ type: 'object', nullable: true, additionalProperties: true })
  details!: Record<string, unknown> | null;
}

export class ErrorResponseDto {
  @ApiProperty({ type: ErrorDto }) error!: ErrorDto;
}
