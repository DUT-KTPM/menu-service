import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { UpdateProductRequestDto } from '../dto/requests/update-product-request.dto';

export class NonemptyProductPatchPipe implements PipeTransform {
  transform(value: UpdateProductRequestDto): UpdateProductRequestDto {
    if (!value || !Object.values(value).some((field) => field !== undefined)) {
      throw new BadRequestException(
        'Provide at least one product information or price field',
      );
    }
    return value;
  }
}
