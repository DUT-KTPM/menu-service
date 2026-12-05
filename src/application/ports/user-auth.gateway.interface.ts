export type UserRole = 'MANAGER' | 'STAFF';

/** Application data, mapped from the User service by a future adapter. */
export interface UserAuthStatus {
  readonly id: string;
  readonly role: UserRole;
  readonly status: 'ACTIVE' | 'LOCKED';
}

export interface IUserAuthGateway {
  /** Null only for a missing user; failure to verify must reject. */
  getAuthStatus(userId: string): Promise<UserAuthStatus | null>;
}
