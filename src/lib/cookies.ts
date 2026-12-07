/** Cookie names shared by the proxy, server and browser code (no server imports here). */
export const SESSION_COOKIE = "sid"; // HttpOnly signed customer session
export const SIGNED_IN_HINT = "signed_in"; // readable "1" so the browser can skip /api/auth/me when signed out
export const OWNER_COOKIE_NAME = "owner_session"; // HttpOnly signed back-office session
