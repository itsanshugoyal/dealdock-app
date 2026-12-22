import type { BrowserContext } from "@playwright/test";
import { DEMO_PREVIEWS } from "../../apps/web/src/lib/demo-previews";

/**
 * A spec's previews: every preview off, then the ones it covers switched on, so a spec sees exactly the
 * features it names now that most of them default to on.
 */
export const previewsOff = (on: Record<string, boolean> = {}): Record<string, boolean> => ({
  ...Object.fromEntries(DEMO_PREVIEWS.map(({ name }) => [name, false])),
  ...on,
});

/**
 * test.beforeEach in every demo spec but default-world.spec.ts: a fresh browser starts with every preview
 * off, which is how each spec was written; its own previews call switches on what it covers. Once the key
 * is set it's left alone, so a preview switched in Settings survives a reload.
 */
export async function startWithPreviewsOff({ context }: { context: BrowserContext }) {
  await context.addInitScript((value) => {
    if (window.localStorage.getItem("dealdock-demo-previews") === null) window.localStorage.setItem("dealdock-demo-previews", value);
  }, JSON.stringify(previewsOff()));
}
