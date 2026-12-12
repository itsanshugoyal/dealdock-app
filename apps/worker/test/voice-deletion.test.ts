import { beforeEach, describe, expect, it, vi } from "vitest";
import { SpeechProviderError, type SpeechProvider } from "@dealdock/speech";

const m = vi.hoisted(() => ({ get: vi.fn(), list: vi.fn(), settle: vi.fn(), purge: vi.fn() }));
vi.mock("@dealdock/db", () => ({
  getVendorVoiceDeletion: m.get,
  listPendingVendorVoiceDeletions: m.list,
  settleVendorVoiceDeletion: m.settle,
  purgeConfirmedVendorVoiceDeletions: m.purge,
  hardDeleteOrg: vi.fn(),
  listOrgsDueHardDelete: vi.fn(),
  processPendingMetaDeletions: vi.fn(),
  purgeExpiredAudioAssets: vi.fn(),
}));
vi.mock("../src/connection", () => ({ bullmqOptions: () => ({}) }));

import { deleteVendorVoice, sweepVendorVoiceDeletions } from "../src/consumers/retention";

const row = { id: "vvd_1", provider: "elevenlabs", externalVoiceId: "voice_1", deletedAt: null };
const vendor = (deleteVoice: SpeechProvider["deleteVoice"]) => vi.fn(() => ({ deleteVoice }) as unknown as SpeechProvider);

describe("vendor voice deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.get.mockResolvedValue(row);
    m.purge.mockResolvedValue(0);
  });

  it("settles a row only when the vendor confirms, at the vendor that holds the voice", async () => {
    const speech = vendor(vi.fn(async () => undefined));
    expect(await deleteVendorVoice("vvd_1", speech)).toBe(true);
    expect(speech).toHaveBeenCalledWith({ kind: "elevenlabs" });
    expect(m.settle).toHaveBeenCalledWith("vvd_1", { deleted: true });
  });

  it("keeps the row pending with the vendor's code when the call fails, for the retry", async () => {
    const speech = vendor(vi.fn(async () => { throw new SpeechProviderError("transient", "server_error", 503); }));
    expect(await deleteVendorVoice("vvd_1", speech)).toBe(false);
    expect(m.settle).toHaveBeenCalledWith("vvd_1", { error: "server_error" });
  });

  it("keeps the row pending when this worker has no credentials for that vendor", async () => {
    expect(await deleteVendorVoice("vvd_1", vi.fn(() => null))).toBe(false);
    expect(m.settle).toHaveBeenCalledWith("vvd_1", { error: "provider_unconfigured" });
  });

  it("treats a row already confirmed (or gone) as done without calling the vendor", async () => {
    const deleteVoice = vi.fn();
    m.get.mockResolvedValueOnce({ ...row, deletedAt: new Date() }).mockResolvedValueOnce(null);
    expect(await deleteVendorVoice("vvd_1", vendor(deleteVoice))).toBe(true);
    expect(await deleteVendorVoice("vvd_2", vendor(deleteVoice))).toBe(true);
    expect(deleteVoice).not.toHaveBeenCalled();
  });

  it("sweeps every pending row and counts what is left", async () => {
    m.list.mockResolvedValue([{ id: "vvd_1" }, { id: "vvd_2" }]);
    const deleteVoice = vi.fn(async () => undefined).mockRejectedValueOnce(new SpeechProviderError("transient", "timeout"));
    expect(await sweepVendorVoiceDeletions(vendor(deleteVoice))).toEqual({ deleted: 1, pending: 1, purgedReceipts: 0 });
  });
});
