import type { Metadata } from "next";
import { ApproveView } from "../../../components/brand-review";

// A private link: never indexed or followed, whatever the root layout says.
export const metadata: Metadata = {
  title: "Draft for approval",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

/** A creator's draft behind their private approval link (flag brandReview): the brand approves or asks for changes, no login. */
export default async function ApprovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ApproveView token={decodeURIComponent(token)} />;
}
