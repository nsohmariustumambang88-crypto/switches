/**
 * Password hashing and signed tokens, on Web Crypto only (works in the proxy
 * and in route handlers). Used by the owner login and customer accounts.
 *
 * Passwords: PBKDF2-SHA256, 310,000 iterations, 16-byte random salt, stored as
 *   pbkdf2-sha256:<iterations>:<salt>:<hash>   (":" because .env files expand "$")
 * Tokens: base64url(JSON payload) + "." + base64url(HMAC-SHA256), with an
 *   expiry inside the payload. Tampering, expiry or a wrong secret → null.
 */

const enc = new TextEncoder();
export const PBKDF2_ITERATIONS = 310_000;

export const b64u = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const fromB64u = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

/** Comparison whose time doesn't depend on where the inputs differ. */
export function sameBytes(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
export const sameText = (a: string, b: string) => sameBytes(enc.encode(a), enc.encode(b));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256:${iterations}:${b64u(salt)}:${b64u(await pbkdf2(password, salt, iterations))}`;
}

/** Checks a password against a stored hash. Malformed or weak hashes never match. */
export async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, salt, hash] = stored.split(":");
  const iterations = Number(iter);
  if (scheme !== "pbkdf2-sha256" || !Number.isInteger(iterations) || iterations < 100_000 || !salt || !hash) return false;
  return sameBytes(await pbkdf2(password, fromB64u(salt), iterations), fromB64u(hash));
}

// A valid hash of a random value: verifying against it when an account doesn't
// exist keeps sign-in timing the same whether or not the email is registered.
let decoy: Promise<string> | null = null;
export const decoyHash = () => (decoy ??= hashPassword(b64u(crypto.getRandomValues(new Uint8Array(24)))));

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signToken(payload: Record<string, unknown> & { exp: number }, secret: string) {
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body)));
  return `${body}.${b64u(sig)}`;
}

export async function verifyToken<T extends { exp: number }>(token: string | null | undefined, secret: string): Promise<T | null> {
  if (!token || secret.length < 32) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64u(sig) as BufferSource, enc.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64u(body))) as T;
    return typeof payload.exp === "number" && payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}
