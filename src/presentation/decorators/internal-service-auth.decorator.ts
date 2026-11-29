import { SetMetadata } from '@nestjs/common';
import { INTERNAL_ROUTE_METADATA } from './auth-metadata';

export function InternalServiceAuth() {
  return SetMetadata(INTERNAL_ROUTE_METADATA, true);
}
