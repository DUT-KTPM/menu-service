import { isUUID } from 'class-validator';

/** User OpenAPI wire format; never imported by Application or Presentation. */
export interface UserAuthStatusResponseDto {
  data: { id: string; role: 'MANAGER' | 'STAFF'; status: 'ACTIVE' | 'LOCKED' };
}

function hasKeys(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

export function isUserAuthStatusResponse(
  value: unknown,
): value is UserAuthStatusResponseDto {
  if (
    !hasKeys(value, ['data']) ||
    !hasKeys(value.data, ['id', 'role', 'status'])
  )
    return false;
  const { id, role, status } = value.data;
  return (
    typeof id === 'string' &&
    isUUID(id) &&
    (role === 'MANAGER' || role === 'STAFF') &&
    (status === 'ACTIVE' || status === 'LOCKED')
  );
}

export function isUserNotFoundResponse(value: unknown): boolean {
  return (
    hasKeys(value, ['error']) &&
    hasKeys(value.error, ['code', 'message', 'details']) &&
    value.error.code === 'USER_NOT_FOUND' &&
    typeof value.error.message === 'string' &&
    (value.error.details === null ||
      (!!value.error.details &&
        typeof value.error.details === 'object' &&
        !Array.isArray(value.error.details)))
  );
}
