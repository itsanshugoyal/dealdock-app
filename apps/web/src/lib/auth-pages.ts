/**
 * Our own sign-in and sign-up pages, not Clerk's hosted ones on accounts.dealdock.io (production instances don't
 * inherit the dashboard's paths). Clerk then refreshes this app's session cookie on its own origin before returning,
 * and a new account lands back in the app (onboarding) instead of on dealdock.io.
 */
export const AUTH_PAGES = { signInUrl: "/sign-in", signUpUrl: "/sign-up" } as const;
