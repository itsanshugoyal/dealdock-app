import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { AUTH_PAGES } from "./lib/auth-pages";

// A creator's rate-card link is opened by brands without an account: the token in the address is the access.
// /pay is Paddle's payment link: Paddle emails it to payers (card updates) who may be signed out.
// /welcome is the public front page; /robots.txt says what crawlers may read.
const isPublicRoute = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/rates/(.*)", "/pay", "/welcome", "/robots.txt"]);

/**
 * Next 16 proxy (formerly middleware.ts). Auth is ON by default and fails CLOSED. It's disabled only when
 * DEALDOCK_DISABLE_AUTH is the explicit string "true" — a server-only var read
 * at runtime, NOT a NEXT_PUBLIC_ flag. NEXT_PUBLIC_ values are inlined at
 * `next build`, so gating on one lets a build made before secrets are injected
 * permanently ship with auth off, silently (F7). With this flag absent in a
 * real deploy, clerkMiddleware runs and throws per-request if misconfigured —
 * fail closed, not open.
 */
const AUTH_DISABLED = process.env.NODE_ENV !== "production" && process.env.DEALDOCK_DISABLE_AUTH === "true";

export default AUTH_DISABLED
  ? () => NextResponse.next()
  : clerkMiddleware(async (auth, req) => {
      if (isPublicRoute(req)) return;
      // Signed out at the root: the public front page (product, features, plans, policies, contact), served at / itself
      // with a 200. Paddle's domain review reads this exact address and refused it three times while it was a redirect.
      if (req.nextUrl.pathname === "/" && !(await auth()).userId) return NextResponse.rewrite(new URL("/welcome", req.url));
      await auth.protect();
    }, AUTH_PAGES);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
