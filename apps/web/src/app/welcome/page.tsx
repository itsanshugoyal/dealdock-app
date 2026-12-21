import type { Metadata } from "next";
import Link from "next/link";
import { AudioLines, ChartNoAxesCombined, Clock, MessagesSquare, ShieldCheck, Tag } from "lucide-react";
import { SITE_LINKS } from "../../components/auth-screen";
import { HeroCard, Logo } from "../../components/kit";
import { buttonClasses } from "../../components/ui/button-classes";

export const metadata: Metadata = {
  title: "DealDock: money in your DMs, answered in your voice",
  description: "DealDock finds the brand deals and paying leads in a creator's Instagram DMs and drafts replies they approve before anything is sent.",
};

const FEATURES = [
  { icon: MessagesSquare, title: "Finds the money in your DMs", text: "Reads your Instagram DMs through Meta’s official API and sorts brand deals and paying leads from everything else." },
  { icon: AudioLines, title: "Replies in your voice", text: "With your permission, learns how you write and drafts replies you can edit." },
  { icon: ShieldCheck, title: "Nothing sends on its own", text: "Every reply waits until you approve it. DealDock never posts or messages for you." },
  { icon: Clock, title: "Follow-up reminders", text: "Tells you when a brand is waiting on you, and when it’s time to check in." },
  { icon: ChartNoAxesCombined, title: "Revenue in one place", text: "Tracks each deal from the first message to paid, with CSV export." },
  { icon: Tag, title: "Your rates, one link", text: "Share a rate card that brands can open without an account." },
];

/**
 * The public front of app.dealdock.io (signed-out visitors to / land here; proxy.ts). Paddle's domain review needs
 * the product, features, prices, policies and a contact reachable without signing in.
 */
export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 pb-4 pt-[max(env(safe-area-inset-top),20px)] md:px-8">
        <div className="flex items-center gap-2.5">
          <Logo size={30} />
          <span className="text-[18px] font-semibold tracking-[-0.02em]">DealDock</span>
        </div>
        <nav aria-label="Account" className="flex gap-2">
          <Link href="/sign-in" className={buttonClasses({ size: "sm", variant: "ghost" })}>Sign in</Link>
          <Link href="/sign-up" className={buttonClasses({ size: "sm", variant: "primary" })}>Create account</Link>
        </nav>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 md:px-8">
        <HeroCard glow="brand" cool glowSize="lg" className="px-6 py-10 md:px-12 md:py-14">
          <h1 className="max-w-2xl text-display-xl text-balance">Money in your DMs, answered in your voice.</h1>
          <p className="mt-4 max-w-xl text-body text-on-hero/75">
            DealDock is for creators, coaches and the teams behind them. It finds the brand deals and paying leads in your
            Instagram DMs and drafts your replies. You approve every message before it goes out.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/sign-up" className={buttonClasses({ variant: "hero" })}>Create your account</Link>
            <a href="https://dealdock.io/pricing" className={buttonClasses({ variant: "on-hero" })}>See plans and prices</a>
          </div>
        </HeroCard>

        <section aria-labelledby="features" className="mt-12">
          <h2 id="features" className="text-title">What DealDock does</h2>
          <ul className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-strong"><Icon size={18} aria-hidden /></span>
                <div>
                  <h3 className="text-label text-ink">{title}</h3>
                  <p className="mt-1 text-body text-ink-2">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="plans" className="mt-12 max-w-2xl">
          <h2 id="plans" className="text-title">Plans and payment</h2>
          <p className="mt-3 text-body text-ink-2">
            Monthly plans for a creator on their own, a creator with a manager, or a team running several creators. Your first 30 days are free, counted from
            the day you connect Instagram. Outside India you pay in US dollars through Paddle.com, our merchant of record; in
            India you pay in rupees through Razorpay. Cancel any time from Settings.
          </p>
          <a href="https://dealdock.io/pricing" className="mt-3 inline-block text-label text-brand-strong underline-offset-4 hover:underline">See plans and prices</a>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl flex-col gap-3 border-t border-hairline px-4 py-6 text-caption text-ink-2 md:flex-row md:items-center md:justify-between md:px-8">
        <p>DealDock · <a href="mailto:hello@dealdock.io" className="underline-offset-4 hover:text-ink hover:underline">hello@dealdock.io</a></p>
        <nav aria-label="DealDock" className="flex flex-wrap gap-x-5 gap-y-2">
          {SITE_LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="underline-offset-4 hover:text-ink hover:underline">{label}</a>
          ))}
        </nav>
      </footer>
    </div>
  );
}
