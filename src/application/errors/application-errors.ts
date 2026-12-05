export class ApplicationValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';

  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApplicationValidationError';
  }
}

export class UnauthorizedError extends Error {
  readonly code = 'UNAUTHORIZED';

  constructor() {
    super('An authenticated identity is required');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  readonly code = 'FORBIDDEN';

  constructor() {
    super('The actor is not allowed to perform this operation');
    this.name = 'ForbiddenError';
  }
}

export class AccountLockedError extends Error {
  readonly code = 'ACCOUNT_LOCKED';

  constructor() {
    super('The account is locked');
    this.name = 'AccountLockedError';
  }
}

export class DependencyUnavailableError extends Error {
  readonly code = 'DEPENDENCY_UNAVAILABLE';

  constructor() {
    super('The current account authorization could not be verified');
    this.name = 'DependencyUnavailableError';
  }
}
