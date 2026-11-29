import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ROUTE_METADATA = 'menu:public-route';
export const INTERNAL_ROUTE_METADATA = 'menu:internal-route';

/** Business routes must declare their roles; liveness alone is public. */
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE_METADATA, true);
