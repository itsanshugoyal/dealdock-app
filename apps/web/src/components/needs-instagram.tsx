import Link from "next/link";
import { EmptyState } from "./ui/feedback";
import { buttonClasses } from "./ui/button";
import { ChannelMark } from "./ui/channel-mark";

/** The one thing to do before a creator's Instagram is connected, wherever a page would otherwise offer something that can't work yet. */
export function ConnectInstagramButton({ size = "md", className }: { size?: "sm" | "md"; className?: string }) {
  return <Link href="/settings#instagram" className={buttonClasses({ variant: "primary", size, className })}><ChannelMark channel="instagram" size={16} />Connect Instagram</Link>;
}

/** A page that belongs to an Instagram account, before one is connected: what it will hold, and the one thing to do. */
export function NeedsInstagram({ title, children }: { title: string; children: string }) {
  return <EmptyState as="h1" docky="happy" title={title} description={children} action={<ConnectInstagramButton />} className="min-h-[60dvh] justify-center" />;
}
