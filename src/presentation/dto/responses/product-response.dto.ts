import { ApiProperty } from '@nestjs/swagger';
import type {
  ListProductsOutput,
  ProductOutput,
} from '../../../application/dto/product-output';
import { ProductCategory } from '../../../domain/enums/product-category';
import { ProductStatus } from '../../../domain/enums/product-status';

export class ProductDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ maxLength: 150 }) name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  sellingPrice!: number;
  @ApiProperty({ enum: ProductCategory }) category!: ProductCategory;
  @ApiProperty({ type: String, nullable: true }) imageUrl!: string | null;
  @ApiProperty({ enum: ProductStatus }) status!: ProductStatus;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;

  static from(output: ProductOutput): ProductDto {
    return {
      id: output.id,
      name: output.name,
      description: output.description,
      sellingPrice: output.sellingPrice,
      category: output.category,
      imageUrl: output.imageUrl,
      status: output.status,
      createdAt: output.createdAt.toISOString(),
      updatedAt: output.updatedAt.toISOString(),
    };
  }
}

export class ProductResponseDto {
  @ApiProperty({ type: ProductDto }) data!: ProductDto;

  static from(output: ProductOutput): ProductResponseDto {
    return { data: ProductDto.from(output) };
  }
}

export class ProductPageMetaDto {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  page!: number;
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 100 }) limit!: number;
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  total!: number;
}

export class ProductListResponseDto {
  @ApiProperty({ type: [ProductDto] }) data!: ProductDto[];
  @ApiProperty({ type: ProductPageMetaDto }) meta!: ProductPageMetaDto;

  static from(output: ListProductsOutput): ProductListResponseDto {
    return {
      data: output.items.map(ProductDto.from),
      meta: { page: output.page, limit: output.limit, total: output.total },
    };
  }
}
