import { vi } from "vitest";
import { FEATURE_FLAGS } from "@dealdock/core";

/**
 * A test file's starting point: every optional feature off (invoices keep their default), so each test
 * switches on exactly what it covers and the "while the flag is off" tests stay honest now that most
 * features default to on. Pair it with afterEach(vi.unstubAllEnvs).
 */
export function featuresOff() {
  for (const [name, flag] of Object.entries(FEATURE_FLAGS)) if (name !== "invoices") vi.stubEnv(flag.env, "false");
}
