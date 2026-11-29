import { Controller, Get, Param, Req } from '@nestjs/common';
import {
  ApiExtension,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { GetInternalProductUseCase } from '../../application/use-cases/get-internal-product.use-case';
import { UnauthorizedError } from '../../application/errors/application-errors';
import { InternalServiceAuth } from '../decorators/internal-service-auth.decorator';
import { ProductApiErrors } from '../decorators/product-api-errors.decorator';
import { InternalProductResponseDto } from '../dto/internal/internal-product-response.dto';
import { ProductIdParamsDto } from '../dto/requests/product-id-params.dto';
import type { AuthenticatedRequest } from '../guards/authenticated-request';

@ApiTags('internal-products')
@ApiSecurity({ serviceName: [], serviceToken: [] })
@InternalServiceAuth()
@Controller('internal/products')
export class InternalProductController {
  constructor(private readonly getInternalProduct: GetInternalProductUseCase) {}

  @Get(':id')
  @ApiExtension('x-allowed-callers', ['order'])
  @ApiOperation({
    operationId: 'get_internal_products_id',
    summary: 'Current price/status; UNAVAILABLE still returns 200.',
    servers: [
      {
        url: 'http://menu-service:3002',
        description: 'Internal Docker network',
      },
    ],
  })
  @ApiOkResponse({ type: InternalProductResponseDto })
  @ProductApiErrors(true, true)
  async get(
    @Param() params: ProductIdParamsDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<InternalProductResponseDto> {
    if (!request.caller) throw new UnauthorizedError();
    return InternalProductResponseDto.from(
      await this.getInternalProduct.execute({
        productId: params.id,
        caller: request.caller,
      }),
    );
  }
}
