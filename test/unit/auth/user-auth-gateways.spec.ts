import { DependencyUnavailableError } from '../../../src/application/errors/application-errors';
import { HttpUserAuthGateway } from '../../../src/infrastructure/gateways/http-user-auth.gateway';
import { StubUserAuthGateway } from '../../../src/infrastructure/gateways/stub-user-auth.gateway';
import {
  activeUser,
  otherId,
  serviceToken,
  userId,
} from '../../support/auth-fixtures';

describe('User auth-status adapters', () => {
  const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
  const options = {
    baseUrl: 'http://user-service.invalid:3001',
    serviceToken,
    timeoutMs: 100,
  };
  const gateway = new HttpUserAuthGateway(options, request);
  const respond = (body: unknown, status = 200) =>
    request.mockResolvedValue(new Response(JSON.stringify(body), { status }));
  beforeEach(() => request.mockReset());

  it('maps the strict wire envelope and sends menu credentials without a user JWT', async () => {
    respond({ data: activeUser });
    await expect(gateway.getAuthStatus(userId)).resolves.toEqual(activeUser);
    const [url, init] = request.mock.calls[0];
    expect(String(url)).toBe(
      `${options.baseUrl}/internal/users/${userId}/auth-status`,
    );
    expect(init).toMatchObject({
      method: 'GET',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        'X-Service-Name': 'menu',
        'X-Service-Token': serviceToken,
      },
    });
    expect(init?.headers).not.toHaveProperty('Authorization');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
  it('returns null only for the contract USER_NOT_FOUND response', async () => {
    respond(
      {
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
          details: null,
        },
      },
      404,
    );
    await expect(gateway.getAuthStatus(userId)).resolves.toBeNull();
    respond(
      { error: { code: 'NOT_FOUND', message: 'route missing', details: null } },
      404,
    );
    await expect(gateway.getAuthStatus(userId)).rejects.toBeInstanceOf(
      DependencyUnavailableError,
    );
  });
  it.each([400, 401, 403, 429, 500, 503, 302, 204])(
    'fails closed on upstream HTTP %s',
    async (status) => {
      request.mockResolvedValue(
        new Response(status === 204 ? null : 'sensitive upstream body', {
          status,
        }),
      );
      await expect(gateway.getAuthStatus(userId)).rejects.toThrow(
        DependencyUnavailableError,
      );
    },
  );
  it.each([
    null,
    {},
    { data: { ...activeUser, id: otherId } },
    { data: { ...activeUser, status: 'DISABLED' } },
    { data: { ...activeUser, role: 'ADMIN' } },
    { data: { ...activeUser, passwordHash: 'forbidden' } },
    { data: activeUser, extra: true },
  ])('rejects invalid or mismatched upstream data %j', async (body) => {
    respond(body);
    await expect(gateway.getAuthStatus(userId)).rejects.toThrow(
      DependencyUnavailableError,
    );
  });
  it('redacts invalid JSON and network errors', async () => {
    request.mockResolvedValue(new Response('not-json'));
    await expect(gateway.getAuthStatus(userId)).rejects.toThrow(
      DependencyUnavailableError,
    );
    request.mockRejectedValue(new Error('sensitive transport error'));
    await expect(gateway.getAuthStatus(userId)).rejects.toMatchObject({
      message: 'The current account authorization could not be verified',
    });
  });
  it('does not request HTTP without configuration or a valid UUID', async () => {
    await expect(
      new HttpUserAuthGateway({ timeoutMs: 100 }, request).getAuthStatus(
        userId,
      ),
    ).rejects.toThrow(DependencyUnavailableError);
    await expect(gateway.getAuthStatus('../path')).rejects.toThrow(
      DependencyUnavailableError,
    );
    expect(request).not.toHaveBeenCalled();
  });
  it('aborts a timed out request and clears its timer', async () => {
    jest.useFakeTimers();
    try {
      request.mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init!.signal!.addEventListener(
              'abort',
              () => reject(new Error('timeout')),
              { once: true },
            );
          }),
      );
      const result = expect(gateway.getAuthStatus(userId)).rejects.toThrow(
        DependencyUnavailableError,
      );
      await jest.advanceTimersByTimeAsync(100);
      await result;
      expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
  it('times out while reading the response body too', async () => {
    jest.useFakeTimers();
    try {
      request.mockImplementation(
        async (_url, init) =>
          ({
            status: 200,
            json: () =>
              new Promise((_resolve, reject) =>
                init!.signal!.addEventListener(
                  'abort',
                  () => reject(new Error('timeout')),
                  { once: true },
                ),
              ),
          }) as Response,
      );
      const result = expect(gateway.getAuthStatus(userId)).rejects.toThrow(
        DependencyUnavailableError,
      );
      await jest.advanceTimersByTimeAsync(100);
      await result;
    } finally {
      jest.useRealTimers();
    }
  });
  it('stub grants only configured records and returns copies', async () => {
    const input = { ...activeUser };
    const stub = new StubUserAuthGateway([input]);
    input.id = otherId;
    const user = await stub.getAuthStatus(userId);
    expect(user).toEqual(activeUser);
    expect(user).not.toBe(await stub.getAuthStatus(userId));
    await expect(stub.getAuthStatus(otherId)).resolves.toBeNull();
  });
});
