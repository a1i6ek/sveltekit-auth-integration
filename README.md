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
Browser ──cookie──▶ this app (5180) ──Bearer at+jwt──▶ store API (8081)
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
    authorize.ts                the authorize request (PKCE S256, state, nonce, resource; PAR when asked)
                                and the sign-in waiting for its callback
    tokens.ts                   back-channel logout token checks (jose)
    session.ts                  server-side sessions; refresh, one at a time per session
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
  PAR (RFC 9126) with `USE_PAR=true`, or whenever the provider requires it.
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

Sessions live in memory: restarting signs everyone out.

## Known limits

- **Back-channel logout in a production build**: SvelteKit refuses form posts without a matching
  `Origin`, and a server-to-server post has none. `vite dev` does not check. In production, route
  that path around SvelteKit (a proxy rule or a small separate listener).
- `client_secret_basic` for simplicity; `private_key_jwt` is stronger for a web client.
