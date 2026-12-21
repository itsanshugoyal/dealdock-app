import type { Metadata } from "next";
import { ShortlistView } from "../../../components/creators/shortlist-view";

// A private link: never indexed or followed, whatever the root layout says.
export const metadata: Metadata = {
  title: "Creators for you",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

/** A brand's shortlist behind its private link: public, read-only, and gone once it's turned off or runs out. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ShortlistView token={decodeURIComponent(token)} />;
}
