import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '../dto/responses/error-response.dto';

export function ProductApiErrors(notFound = false, internal = false) {
  return applyDecorators(
    ...[
      { status: 400, description: 'VALIDATION_ERROR' },
      { status: 401, description: 'UNAUTHORIZED' },
      {
        status: 403,
        description: internal ? 'FORBIDDEN' : 'ACCOUNT_LOCKED, FORBIDDEN',
      },
      ...(notFound ? [{ status: 404, description: 'PRODUCT_NOT_FOUND' }] : []),
      { status: 500, description: 'INTERNAL_SERVER_ERROR' },
      { status: 503, description: 'DEPENDENCY_UNAVAILABLE' },
    ].map((response) => ApiResponse({ ...response, type: ErrorResponseDto })),
  );
}
