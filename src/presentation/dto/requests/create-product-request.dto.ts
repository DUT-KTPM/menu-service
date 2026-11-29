import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  ValidateBy,
  Max,
  Min,
} from 'class-validator';
import { ProductCategory } from '../../../domain/enums/product-category';

export class CreateProductRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 150 })
  @IsString()
  @ValidateBy({
    name: 'productNameLength',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' &&
        Array.from(value).length >= 1 &&
        Array.from(value).length <= 150,
      defaultMessage: () => 'name must contain 1 to 150 Unicode characters',
    },
  })
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  sellingPrice!: number;

  @ApiProperty({ enum: ProductCategory })
  @IsEnum(ProductCategory)
  category!: ProductCategory;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  imageUrl?: string | null;
}
