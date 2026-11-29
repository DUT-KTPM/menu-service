import { ApiProperty } from '@nestjs/swagger';
import type { InternalProductOutput } from '../../../application/dto/product-output';
import { ProductStatus } from '../../../domain/enums/product-status';

export class InternalProductDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ maxLength: 150 }) name!: string;
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  sellingPrice!: number;
  @ApiProperty({ enum: ProductStatus }) status!: ProductStatus;
}

export class InternalProductResponseDto {
  @ApiProperty({ type: InternalProductDto }) data!: InternalProductDto;

  static from(output: InternalProductOutput): InternalProductResponseDto {
    return {
      data: {
        id: output.id,
        name: output.name,
        sellingPrice: output.sellingPrice,
        status: output.status,
      },
    };
  }
}
