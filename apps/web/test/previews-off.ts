import { DEMO_PREVIEWS } from "../src/lib/demo-previews";

/**
 * A demo test's previews: every preview off, then the ones it covers switched on, so a "while the preview
 * is off" test stays honest now that most features default to on.
 */
export const previewsOff = (on: Record<string, boolean> = {}): Record<string, boolean> => ({
  ...Object.fromEntries(DEMO_PREVIEWS.map(({ name }) => [name, false])),
  ...on,
});
