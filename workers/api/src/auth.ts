// Sign-in as day35 does it: WorkOS AuthKit on the shared 40 for 40 app, the session sealed in a cookie the
// Worker sets. Simpler than day35 because nothing is shared yet: everything a person uploads is theirs alone,
// so their WorkOS user id owns it and there are no organizations.
//
// Without WorkOS secrets, `DEV_SIGN_IN=1` in .dev.vars signs anyone in as one local user, for trying it on a laptop.
import { WorkOS } from "@workos-inc/node";

export interface AuthEnv {
  WORKOS_API_KEY?: string;
  WORKOS_CLIENT_ID?: string;
  WORKOS_COOKIE_PASSWORD?: string;
  DEV_SIGN_IN?: string;
}

export interface User {
  id: string;
  email: string;
  name: string | null;
}

const SESSION_COOKIE = "day39_session";
const STATE_COOKIE = "day39_auth_state";
const DEV_COOKIE = "day39_dev";
const MAX_AGE = 60 * 60 * 24 * 30;
const HOME = "/day39/";
/** Where signing in lands: the studio, past the landing page. */
const STUDIO = "/day39/studio";
const DEV_USER: User = { id: "local-user", email: "you@localhost", name: "Local you" };

const json = (body: unknown, status = 200) => Response.json(body, { status });

function readCookie(request: Request, name: string): string | null {
  for (const part of request.headers.get("Cookie")?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

/** `Secure` only over https, so the cookie also works on http://localhost in Safari. */
function cookie(request: Request, name: string, value: string, maxAge: number, path = "/day39") {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

function redirect(location: string, cookies: string[] = [], status = 302): Response {
  const headers = new Headers({ Location: location });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status, headers });
}

function workosFor(env: AuthEnv) {
  const { WORKOS_API_KEY: apiKey, WORKOS_CLIENT_ID: clientId, WORKOS_COOKIE_PASSWORD: cookiePassword } = env;
  if (!apiKey || !clientId || !cookiePassword) return null;
  return { users: new WorkOS(apiKey, { clientId }).userManagement, clientId, cookiePassword };
}

/** Only .dev.vars sets DEV_SIGN_IN, and it gives way to WorkOS as soon as WorkOS is configured. */
const devSignIn = (env: AuthEnv) => env.DEV_SIGN_IN === "1";

const userOf = (u: { id: string; email: string; firstName: string | null; lastName: string | null }): User => ({
  id: u.id,
  email: u.email,
  name: [u.firstName, u.lastName].filter(Boolean).join(" ") || null,
});

/** The signed-in user, with a refreshed session cookie to send back when the old one had expired. */
export async function identify(request: Request, env: AuthEnv): Promise<{ user: User; setCookie?: string } | null> {
  const workos = workosFor(env);
  if (!workos) return devSignIn(env) && readCookie(request, DEV_COOKIE) === "1" ? { user: DEV_USER } : null;

  const sealed = readCookie(request, SESSION_COOKIE);
  if (!sealed) return null;
  const session = workos.users.loadSealedSession({ sessionData: sealed, cookiePassword: workos.cookiePassword });
  const auth = await session.authenticate();
  if (auth.authenticated) return { user: userOf(auth.user) };
  if (String(auth.reason) !== "invalid_jwt") return null;
  const refreshed = await session.refresh({ cookiePassword: workos.cookiePassword }).catch(() => null);
  if (!refreshed?.authenticated || !refreshed.sealedSession) return null;
  return { user: userOf(refreshed.user), setCookie: cookie(request, SESSION_COOKIE, refreshed.sealedSession, MAX_AGE) };
}

/** `/auth/login`, `/auth/callback`, `/auth/logout`. Null for any other route. */
export async function handleAuth(request: Request, route: string, env: AuthEnv): Promise<Response | null> {
  const workos = workosFor(env);
  const home = new URL(HOME, request.url).toString();
  const studio = new URL(STUDIO, request.url).toString();

  if (route === "/auth/login" && request.method === "GET") {
    if (!workos) return devSignIn(env) ? redirect(studio, [cookie(request, DEV_COOKIE, "1", MAX_AGE)]) : json({ error: "Sign-in isn't switched on yet" }, 503);
    const state = crypto.randomUUID();
    const redirectUri = new URL("/day39/api/auth/callback", request.url).toString();
    const url = workos.users.getAuthorizationUrl({ provider: "authkit", clientId: workos.clientId, redirectUri, state });
    return redirect(url, [cookie(request, STATE_COOKIE, state, 600, "/day39/api/auth")]);
  }

  if (route === "/auth/callback" && request.method === "GET") {
    if (!workos) return json({ error: "Sign-in isn't switched on yet" }, 503);
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.get("state") !== readCookie(request, STATE_COOKIE)) {
      return json({ error: "That sign-in link has gone stale. Start again from /day39/api/auth/login" }, 400);
    }
    const auth = await workos.users
      .authenticateWithCode({ code, clientId: workos.clientId, session: { sealSession: true, cookiePassword: workos.cookiePassword } })
      .catch(() => null);
    if (!auth?.sealedSession) return json({ error: "WorkOS didn't accept that sign-in. Try again" }, 400);
    return redirect(studio, [cookie(request, SESSION_COOKIE, auth.sealedSession, MAX_AGE), cookie(request, STATE_COOKIE, "", 0, "/day39/api/auth")]);
  }

  if (route === "/auth/logout" && request.method === "POST") {
    const cleared = [cookie(request, SESSION_COOKIE, "", 0), cookie(request, DEV_COOKIE, "", 0)];
    const sealed = readCookie(request, SESSION_COOKIE);
    const logout =
      workos && sealed
        ? await workos.users
            .loadSealedSession({ sessionData: sealed, cookiePassword: workos.cookiePassword })
            .getLogoutUrl({ returnTo: home })
            .catch(() => null)
        : null;
    return jsonWithCookies({ redirect: logout ?? home }, 200, cleared);
  }

  return null;
}

function jsonWithCookies(body: unknown, status: number, cookies: string[]) {
  const response = json(body, status);
  for (const c of cookies) response.headers.append("Set-Cookie", c);
  return response;
}

/** What the page needs to know before anyone signs in. */
export const signInMode = (env: AuthEnv, request: Request) => (workosFor(env) ? "workos" : devSignIn(env) ? "local" : "off");

/** SameSite=Lax still lets other build40for40.com apps post here, so writes check the origin too. */
export function sameOrigin(request: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  return new URL(origin).host === new URL(request.url).host;
}
