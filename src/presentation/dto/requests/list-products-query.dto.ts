import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsEnum, IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';
import { ProductCategory } from '../../../domain/enums/product-category';
import { ProductStatus } from '../../../domain/enums/product-status';

// Do not coerce arrays, blanks or arbitrary values with Number().
const queryInteger = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

export class ListProductsQueryDto {
  @ApiPropertyOptional()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ProductCategory })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(ProductCategory)
  category?: ProductCategory;

  @ApiPropertyOptional({ enum: ProductStatus })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 2147483647,
    default: 1,
  })
  @Transform(queryInteger)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @Transform(queryInteger)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
