import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import * as React from 'react';
import { AppState, Text } from 'react-native';

import { authApi, type AuthTokens } from '@/api/authApi';
import { http } from '@/api/client';
import { ApiError } from '@/api/errors';

import { AuthProvider, useAuth } from '../AuthProvider';
import { readToken, writeSession } from '../tokenStore';
import { HOUR, tokenExpiringIn } from '@/test-utils/token';

jest.mock('@/api/authApi', () => ({
  authApi: {
    login: jest.fn(),
    logout: jest.fn(async () => {}),
    refresh: jest.fn(),
  },
}));

const mocked = authApi as jest.Mocked<typeof authApi>;
const refreshToken = 'r'.repeat(43);
const session = (token: string): AuthTokens => ({ token, refreshToken, expiresAt: new Date(Date.now() + 24 * HOUR).toISOString() });

let appStateHandler: ((s: string) => void) | undefined;

beforeEach(() => {
  (SecureStore as unknown as { __reset: () => void }).__reset();
  jest.clearAllMocks();
  appStateHandler = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateHandler = handler as (s: string) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

let api: ReturnType<typeof useAuth>;
function Probe() {
  const auth = useAuth();
  React.useEffect(() => {
    api = auth;
  });
  return <Text testID="status">{auth.status}</Text>;
}

async function renderAuth(queryClient?: QueryClient) {
  await render(
    <AuthProvider queryClient={queryClient}>
      <Probe />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByTestId('status').props.children).not.toBe('loading'));
}

test('no stored token → guest', async () => {
  await renderAuth();
  expect(api.status).toBe('guest');
  expect(api.claims).toBeNull();
});

test('a delayed stored token cannot overwrite an account signed in during startup', async () => {
  let resolve!: (token: string) => void;
  jest.spyOn(SecureStore, 'getItemAsync').mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const b = tokenExpiringIn(24 * HOUR, { sub: 'b' });
  mocked.login.mockResolvedValue(session(b));
  await render(<AuthProvider><Probe /></AuthProvider>);
  await act(async () => { await api.signIn('b', 'pw'); });
  await act(async () => { resolve(JSON.stringify(session(tokenExpiringIn(24 * HOUR, { sub: 'old-a' })))); });
  expect(api.claims?.sub).toBe('b');
  expect(await readToken()).toBe(b);
});

test('expired stored token → guest and cleared', async () => {
  mocked.refresh.mockRejectedValue(new ApiError(401, { code: 1006 }));
  await writeSession(session(tokenExpiringIn(-HOUR)));
  await renderAuth();
  expect(api.status).toBe('guest');
  expect(await readToken()).toBeNull();
});

test('valid stored token → signedIn with claims', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR, { sub: 'an', providerId: 'p1' })));
  await renderAuth();
  expect(api.status).toBe('signedIn');
  expect(api.claims?.sub).toBe('an');
  expect(api.claims?.providerId).toBe('p1');
});

test('AppState active with token near expiry → refresh called and new token stored', async () => {
  const old = tokenExpiringIn(10 * HOUR);
  await writeSession(session(old));
  await renderAuth();
  expect(mocked.refresh).not.toHaveBeenCalled();

  const fresh = tokenExpiringIn(34 * HOUR, { sub: 'an' });
  mocked.refresh.mockResolvedValue(session(fresh));
  // Access is refreshed in its final minute.
  const realNow = Date.now();
  const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(realNow + 10 * HOUR - 30_000);

  await act(async () => {
    appStateHandler?.('active');
  });

  await waitFor(() => expect(mocked.refresh).toHaveBeenCalledWith(refreshToken));
  await waitFor(async () => expect(await readToken()).toBe(fresh));
  expect(api.token).toBe(fresh);
  nowSpy.mockRestore();
});

test('AppState active with plenty of time left → no refresh', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  await renderAuth();
  await act(async () => {
    appStateHandler?.('active');
  });
  expect(mocked.refresh).not.toHaveBeenCalled();
});

test('refresh rejected by server clears the revoked session', async () => {
  const old = tokenExpiringIn(HOUR);
  mocked.refresh.mockRejectedValue(new ApiError(401, { code: 1006 }));
  await writeSession(session(old));
  await renderAuth();

  let ok = true;
  await act(async () => {
    ok = await api.refresh();
  });
  expect(ok).toBe(false);
  expect(api.status).toBe('guest');
  expect(await readToken()).toBeNull();
});

test('refresh arriving after logout cannot restore the old session', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  await renderAuth();
  let resolve!: (tokens: AuthTokens) => void;
  mocked.refresh.mockReturnValue(new Promise(r => { resolve = r; }));
  let pending!: Promise<boolean>;
  await act(async () => { pending = api.refresh(); await api.signOut(); });
  await act(async () => { resolve(session(tokenExpiringIn(24 * HOUR))); await pending; });
  expect(api.status).toBe('guest');
  expect(await readToken()).toBeNull();
});

test('switching account clears private queries and discards an old refresh', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR, { sub: 'a' })));
  const queryClient = new QueryClient();
  await renderAuth(queryClient);
  queryClient.setQueryData(['private'], 'account-a');
  let resolve!: (tokens: AuthTokens) => void;
  mocked.refresh.mockReturnValue(new Promise(r => { resolve = r; }));
  let pending!: Promise<boolean>;
  const b = tokenExpiringIn(24 * HOUR, { sub: 'b' });
  mocked.login.mockResolvedValue(session(b));
  await act(async () => { pending = api.refresh(); await api.signIn('b', 'pw'); });
  await act(async () => { resolve(session(tokenExpiringIn(24 * HOUR, { sub: 'a' }))); await pending; });
  expect(api.claims?.sub).toBe('b');
  expect(await readToken()).toBe(b);
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
});

test('signIn stores the token returned by login', async () => {
  const t = tokenExpiringIn(24 * HOUR);
  mocked.login.mockResolvedValue(session(t));
  await renderAuth();
  await act(async () => {
    await api.signIn('an', 'pw');
  });
  expect(mocked.login).toHaveBeenCalledWith('an', 'pw');
  expect(api.status).toBe('signedIn');
  expect(await readToken()).toBe(t);
});

test('signOut clears token, calls logout, clears query cache', async () => {
  const t = tokenExpiringIn(10 * HOUR);
  await writeSession(session(t));
  await SecureStore.setItemAsync('workgo.pendingChatMessages', '[{"clientMessageId":"pending"}]');
  const queryClient = new QueryClient();
  const clear = jest.spyOn(queryClient, 'clear');
  await renderAuth(queryClient);

  await act(async () => {
    await api.signOut();
  });
  expect(api.status).toBe('guest');
  expect(await readToken()).toBeNull();
  expect(await SecureStore.getItemAsync('workgo.pendingChatMessages')).toBeNull();
  expect(mocked.logout).toHaveBeenCalledWith(t, refreshToken);
  expect(clear).toHaveBeenCalled();
});

test('client onUnauthorized → guest', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  await renderAuth();
  global.fetch = jest.fn(async () => ({ ok: false, status: 401, json: async () => ({ code: 1006 }) })) as never;

  await act(async () => {
    await http.get('/order/orders').catch(() => {});
  });
  expect(api.status).toBe('guest');
  await waitFor(async () => expect(await readToken()).toBeNull());
});

test('a 401 for the token that was just refreshed away does not sign out', async () => {
  const old = tokenExpiringIn(HOUR);
  const fresh = tokenExpiringIn(24 * HOUR);
  await writeSession(session(old));
  await renderAuth();

  // A request goes out with the old token, the refresh lands, then the old request 401s.
  let reject!: (r: unknown) => void;
  global.fetch = jest.fn()
    .mockImplementationOnce(() => new Promise((resolve) => (reject = () => resolve({ ok: false, status: 401, json: async () => ({ code: 1006 }) }))))
    .mockResolvedValue({ ok: true, status: 200, json: async () => ({ code: 1000 }) }) as never;
  const inFlight = http.get('/order/orders').catch(() => {});
  mocked.refresh.mockResolvedValue(session(fresh));
  await act(async () => {
    await api.refresh();
  });
  await act(async () => {
    reject(null);
    await inFlight;
  });

  expect(api.status).toBe('signedIn');
  expect(api.token).toBe(fresh);
  expect(await readToken()).toBe(fresh);
});

test('overlapping refresh calls hit the server once', async () => {
  // 10h left: no automatic refresh at mount, only the two manual calls below.
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  await renderAuth();
  let resolve!: (tokens: AuthTokens) => void;
  mocked.refresh.mockReturnValue(new Promise<AuthTokens>((r) => (resolve = r)));

  let results: boolean[] = [];
  await act(async () => {
    const both = Promise.all([api.refresh(), api.refresh()]);
    resolve(session(tokenExpiringIn(24 * HOUR)));
    results = await both;
  });
  expect(mocked.refresh).toHaveBeenCalledTimes(1);
  expect(results).toEqual([true, true]);
});

test('a session dropped by a 401 also clears cached user data', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  const queryClient = new QueryClient();
  const clear = jest.spyOn(queryClient, 'clear');
  await renderAuth(queryClient);
  global.fetch = jest.fn(async () => ({ ok: false, status: 401, json: async () => ({ code: 1006 }) })) as never;

  await act(async () => {
    await http.get('/order/orders').catch(() => {});
  });
  expect(clear).toHaveBeenCalled();
});

test('AppState active with an expired token and revoked refresh → guest', async () => {
  await writeSession(session(tokenExpiringIn(10 * HOUR)));
  await renderAuth();
  mocked.refresh.mockRejectedValue(new ApiError(401, { code: 1006 }));
  const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * HOUR);
  await act(async () => {
    appStateHandler?.('active');
  });
  expect(api.status).toBe('guest');
  await waitFor(() => expect(mocked.refresh).toHaveBeenCalledWith(refreshToken));
  nowSpy.mockRestore();
});
