import type {
  IUserAuthGateway,
  UserAuthStatus,
} from '../../application/ports/user-auth.gateway.interface';

/** Explicit, configured identities only: unknown subjects never receive access. */
export class StubUserAuthGateway implements IUserAuthGateway {
  private readonly users: ReadonlyMap<string, UserAuthStatus>;

  constructor(users: readonly UserAuthStatus[]) {
    this.users = new Map(users.map((user) => [user.id, { ...user }]));
  }

  getAuthStatus(userId: string): Promise<UserAuthStatus | null> {
    const user = this.users.get(userId);
    return Promise.resolve(user ? { ...user } : null);
  }
}
