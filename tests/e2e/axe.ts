import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * An accessibility scan of the page at rest. Axe reads the colours on screen, so a button caught halfway through a fade
 * fails contrast it passes a moment later: this waits until nothing with an end is animating, twice in a row. Spinners
 * and other endless animations don't count.
 */
export async function settledAxe(page: Page): Promise<AxeBuilder> {
  await page.evaluate(async () => {
    const moving = () => document.getAnimations().some((animation) => animation.playState === "running" && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime ?? 0)));
    const until = performance.now() + 5_000;
    for (let still = 0; still < 2 && performance.now() < until; still = moving() ? 0 : still + 1) await new Promise((done) => setTimeout(done, 100));
  });
  return new AxeBuilder({ page });
}
