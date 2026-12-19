# SvelteKit auth integration

An online store (products, cart, likes, orders, profile) that signs people in through an
OpenID Connect provider and calls a protected API with the user's access token. It is a
**backend-for-frontend**: tokens stay on the SvelteKit server, and the browser holds only an
HttpOnly session cookie.

Its API is [spring-boot-auth-integration](https://github.com/a1i6ek/spring-boot-auth-integration).

The protocol is [`openid-client`](https://github.com/panva/openid-client) (OpenID Certified,
built on `oauth4webapi`); back-channel logout tokens, which it leaves to the application, are
checked with [`jose`](https://github.com/panva/jose) by the same author. This app's own code is
what a library cannot decide: where sessions live, which cookies, where to return.

```text
Browser ──cookie──▶ this app (5180) ──Bearer at+jwt──▶ store API (8088)
                      │  authorize + PKCE, code, refresh, revoke, userinfo, logout
                      ▼
                    identity server (5173) ──back-channel logout──▶ /auth/backchannel-logout
```

## Where the auth and security code lives

```text
src/
  hooks.server.ts               reads the session; sets security headers
  env.ts                        every setting, typed (see .env.example)
  lib/types.ts                  what the store API answers; safe for components
  lib/server/auth/
    discovery.ts                openid-client's Configuration: discovery, client_secret_basic,
                                ID-token signatures checked; plain http only on loopback
    client.ts                   code exchange, refresh, revoke, userinfo, logout URL (openid-client)
    authorize.ts                the authorize request (PKCE S256, state, nonce, resource)
                                and the sign-in waiting for its callback
    tokens.ts                   back-channel logout token checks (jose)
    session.ts                  server-side sessions; refresh, one at a time per session
    logout-token.ts             back-channel logout token rules, pure and tested
    guards.ts                   requireSession, requireAdmin, isAdmin, signInAgain
    cookies.ts                  cookie names and options (HttpOnly, SameSite=Lax, Secure outside dev)
    return-to.ts                only paths on this site are returned to after sign-in
  lib/server/security/
    headers.ts                  nosniff, frame denial, referrer and permissions policies, no-store
  lib/server/store-api.ts       calls the API with the user's token; retries a 401 after a refresh
  routes/auth/
    login/                      starts a sign-in
    callback/                   checks state and iss, exchanges the code, verifies the ID token
    logout/                     revokes the refresh token, ends the provider's session
    backchannel-logout/         ends sessions when the provider says so
```

The Content-Security-Policy is set in `vite.config.ts`: SvelteKit hashes its own inline
scripts, and nothing else runs.

## What it checks

- **Sign-in**: authorization code flow with PKCE S256, `state` (bound to the browser by a
  cookie, single use, ten minutes), `nonce` and `resource`. openid-client checks the callback:
  `state`, RFC 9207 `iss`, an error answer, then the ID token.
  Every parameter goes in the authorize URL; a server that requires PAR is refused at start-up.
- **ID token**: signature against the JWKS (`enableNonRepudiationChecks`), `iss`, `aud`, `exp`,
  `nonce`, `azp`. A refreshed ID token must name the same `sub`; userinfo must too.
- **Refresh**: rotated tokens, one refresh in flight per session; `invalid_grant` ends the
  session and asks the person to sign in again.
- **Back-channel logout**: `typ: logout+jwt`, the logout event, no `nonce`, a `sid` or `sub`, a
  `jti`; at most ten minutes old.
- **Redirects**: `returnTo` must be a path on this site. `//host`, `/\host` and control characters
  are refused, since browsers drop tabs and newlines and would read `/<tab>/host` as `//host`.

## Run

Register a **web** application at the provider with:

- redirect URI `http://localhost:5180/auth/callback`
- post-logout redirect URI `http://localhost:5180/`
- back-channel logout URI `http://localhost:5180/auth/backchannel-logout`
- scopes `openid profile email phone offline_access roles`, and the store API's
  `store.read` and `store.write`

```sh
cp .env.example .env.local   # fill in CLIENT_ID and CLIENT_SECRET
bun install
bun run dev                  # http://localhost:5180
```

| Command         | What                 |
| --------------- | -------------------- |
| `bun run check` | svelte-check (types) |
| `bun run lint`  | Prettier and ESLint  |
| `bun run test`  | unit tests (Vitest)  |

Without `REDIS_URL`, sessions live in this process: restarting signs everyone out.

## Helpers

On the server (`$lib/server/auth`):

```ts
const session = requireSession(event); // sign in first, then back here
const session = requireScope(event, 'store.write'); // …and 403 without the scope
const session = requireRole(event, 'support'); // …and 403 without the role
const session = requireGlobalRole(event, 'staff'); // a global role (global_roles)
hasScope(session, 'store.write');
hasRole(session, 'support');
hasGlobalRole(session, 'staff'); // never mixed with the application's roles
scopesOf(session);
rolesOf(session);
globalRolesOf(session);
tokenStatus(session); // seconds left, refreshes so far

await storeApi<Order[]>(event, '/api/orders'); // as the user; refresh and retry built in
await storeApiResult(event, '/api/examples/admin'); // the same, a refusal returned not thrown
```

In components (`$lib/auth.ts`, browser-safe; the user is `data.user` from the root layout):

```svelte
{#if can(data.user, { scope: 'store.write', role: 'store-admin' })}…{/if}
{#if can(data.user, { globalRole: 'staff' })}…{/if}
<a href={loginHref(page.url)}>Sign in</a>
{displayName(claims)}
{initials(data.user.name)}
{timeLeft(seconds)}
```

Hiding a button is a courtesy; the server checks, and the store API checks the token.

**Playground** (`/playground`) calls each of the store API's example routes as you and shows the
answers: status, body, `WWW-Authenticate`. Change your scopes or roles in the admin panel and sign
in again to see them change.

## Tests

`bun run test` covers what the security rests on:

| Spec                   | Proves                                                                                                                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access.spec.ts`       | scopes and roles from the token or its fallbacks; requireScope and requireRole answer 403 or send to sign in                                                                                                    |
| `auth.spec.ts`         | displayName, initials, can, loginHref, timeLeft                                                                                                                                                                 |
| `authorize.spec.ts`    | the authorize URL (PKCE S256, state, nonce, resource, no PAR); a sign-in comes back once, only to its browser                                                                                                   |
| `session.spec.ts`      | the cookie is random and HttpOnly; tokens are sealed at rest; back-channel ends by sid and by sub; one refresh for concurrent requests; a refused refresh, a changed `sub` or no refresh token ends the session |
| `logout-token.spec.ts` | a logout token is refused when signed by another key, unsigned, of another `typ`, for another client, without the event, with a nonce, without sid and sub or jti, or too old                                   |
| `seal.spec.ts`         | sealed values open only under their key and storage key, untampered                                                                                                                                             |
| `memory.spec.ts`       | expiry, add-once, take-once, indexes                                                                                                                                                                            |
| `return-to.spec.ts`    | only paths on this site are returned to                                                                                                                                                                         |

## Production

Fill in `.env.prod` (git-ignored; it lists every setting) and run
`bun run build && node --env-file=.env.prod server.js`. Or set the variables yourself:

```sh
bun run build
NODE_ENV=production PORT=3000 ORIGIN=https://shop.example.com \
  ISSUER=https://auth.example.com ACCOUNT_URL=https://my.example.com CLIENT_ID=… CLIENT_SECRET=… \
  STORE_API_URL=https://api.example.com STORE_API_RESOURCE=https://api.example.com \
  REDIS_URL=redis://… SESSION_SECRET="$(openssl rand -base64 48)" \
  node server.js
```

- **`server.js`** runs the build (adapter-node). SvelteKit refuses cross-site form posts before
  any hook runs, and the identity server's back-channel logout is one, with no `Origin`. For that
  one path, which reads no cookie and trusts only the signed logout token, a request with no
  `Origin` is given the app's own. Browsers always send `Origin` on a cross-site post, so they
  still meet the check there.
- **Redis** (`REDIS_URL`) holds sessions, sign-ins waiting for their callback and seen logout
  tokens, so instances share them and a restart keeps them. Values are sealed with AES-256-GCM
  under `SESSION_SECRET`, each bound to its key.
- **`SESSION_SECRET`** is required outside development.
- **Cookies** are `__Host-` prefixed, `Secure`, `HttpOnly`, `SameSite=Lax`.
- **The issuer** must be `https` unless it is on this machine.
- Serve it over https behind a proxy that passes the client's address; `ORIGIN` is the address
  people use.

## Known limits

- `client_secret_basic` for simplicity; `private_key_jwt` is stronger for a web client.
