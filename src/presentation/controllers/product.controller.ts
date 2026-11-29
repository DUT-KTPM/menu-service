import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtension,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ChangeProductStatusUseCase } from '../../application/use-cases/change-product-status.use-case';
import { CreateProductUseCase } from '../../application/use-cases/create-product.use-case';
import { GetProductUseCase } from '../../application/use-cases/get-product.use-case';
import { ListProductsUseCase } from '../../application/use-cases/list-products.use-case';
import { UpdateProductUseCase } from '../../application/use-cases/update-product.use-case';
import { UnauthorizedError } from '../../application/errors/application-errors';
import { Roles } from '../decorators/roles.decorator';
import { ProductApiErrors } from '../decorators/product-api-errors.decorator';
import { ChangeProductStatusRequestDto } from '../dto/requests/change-product-status-request.dto';
import { CreateProductRequestDto } from '../dto/requests/create-product-request.dto';
import { ListProductsQueryDto } from '../dto/requests/list-products-query.dto';
import { ProductIdParamsDto } from '../dto/requests/product-id-params.dto';
import { UpdateProductRequestDto } from '../dto/requests/update-product-request.dto';
import {
  ProductListResponseDto,
  ProductResponseDto,
} from '../dto/responses/product-response.dto';
import type { AuthenticatedRequest } from '../guards/authenticated-request';
import { NonemptyProductPatchPipe } from '../pipes/nonempty-product-patch.pipe';

@ApiTags('products')
@ApiBearerAuth('bearerAuth')
@Controller('api/products')
export class ProductController {
  constructor(
    private readonly listProducts: ListProductsUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly createProduct: CreateProductUseCase,
    private readonly updateProduct: UpdateProductUseCase,
    private readonly changeProductStatus: ChangeProductStatusUseCase,
  ) {}

  @Get()
  @Roles('MANAGER', 'STAFF')
  @ApiExtension('x-roles', ['MANAGER', 'STAFF'])
  @ApiOperation({
    operationId: 'get_api_products',
    summary: 'Search/filter products; all statuses by default.',
  })
  @ApiOkResponse({ type: ProductListResponseDto })
  @ProductApiErrors()
  async list(
    @Query() query: ListProductsQueryDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ProductListResponseDto> {
    return ProductListResponseDto.from(
      await this.listProducts.execute({ ...query, actor: this.actor(request) }),
    );
  }

  @Get(':id')
  @Roles('MANAGER', 'STAFF')
  @ApiExtension('x-roles', ['MANAGER', 'STAFF'])
  @ApiOperation({
    operationId: 'get_api_products_id',
    summary: 'Get product details.',
  })
  @ApiOkResponse({ type: ProductResponseDto })
  @ProductApiErrors(true)
  async get(
    @Param() params: ProductIdParamsDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ProductResponseDto> {
    return ProductResponseDto.from(
      await this.getProduct.execute({
        productId: params.id,
        actor: this.actor(request),
      }),
    );
  }

  @Post()
  @Roles('MANAGER')
  @ApiExtension('x-roles', ['MANAGER'])
  @ApiOperation({
    operationId: 'post_api_products',
    summary: 'Create an AVAILABLE product.',
  })
  @ApiCreatedResponse({ type: ProductResponseDto })
  @ProductApiErrors()
  async create(
    @Body() body: CreateProductRequestDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ProductResponseDto> {
    return ProductResponseDto.from(
      await this.createProduct.execute({ ...body, actor: this.actor(request) }),
    );
  }

  @Patch(':id')
  @Roles('MANAGER')
  @ApiExtension('x-roles', ['MANAGER'])
  @ApiOperation({
    operationId: 'patch_api_products_id',
    summary: 'Update product information/price with a nonempty body.',
  })
  @ApiOkResponse({ type: ProductResponseDto })
  @ProductApiErrors(true)
  async update(
    @Param() params: ProductIdParamsDto,
    @Body(NonemptyProductPatchPipe) body: UpdateProductRequestDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ProductResponseDto> {
    return ProductResponseDto.from(
      await this.updateProduct.execute({
        productId: params.id,
        changes: body,
        actor: this.actor(request),
      }),
    );
  }

  @Patch(':id/status')
  @Roles('MANAGER')
  @ApiExtension('x-roles', ['MANAGER'])
  @ApiOperation({
    operationId: 'patch_api_products_id_status',
    summary: 'Enable or disable selling.',
  })
  @ApiOkResponse({ type: ProductResponseDto })
  @ProductApiErrors(true)
  async changeStatus(
    @Param() params: ProductIdParamsDto,
    @Body() body: ChangeProductStatusRequestDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ProductResponseDto> {
    return ProductResponseDto.from(
      await this.changeProductStatus.execute({
        productId: params.id,
        status: body.status,
        actor: this.actor(request),
      }),
    );
  }

  private actor(request: AuthenticatedRequest) {
    if (!request.user) throw new UnauthorizedError();
    return { userId: request.user.id };
  }
}
