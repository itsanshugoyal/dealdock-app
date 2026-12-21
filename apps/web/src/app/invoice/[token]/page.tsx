import type { Metadata } from "next";
import { InvoiceLinkView } from "../../../components/invoice-link-view";

// A private link: never indexed or followed, whatever the root layout says.
export const metadata: Metadata = {
  title: "Your invoice",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

/** An invoice behind its private link: public, read-only, and gone once it's turned off. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvoiceLinkView token={decodeURIComponent(token)} />;
}
