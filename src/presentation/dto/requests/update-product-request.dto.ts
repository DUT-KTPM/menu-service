import { PartialType } from '@nestjs/swagger';
import { CreateProductRequestDto } from './create-product-request.dto';

// Omitted values are optional; null is accepted only by the nullable text fields.
export class UpdateProductRequestDto extends PartialType(
  CreateProductRequestDto,
  {
    skipNullProperties: false,
  },
) {}
