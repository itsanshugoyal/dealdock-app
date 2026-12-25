import { describe, expect, it } from "vitest";
import { describeSharedContent, UNSENT_CONTENT } from "../src/shared-content";

describe("describeSharedContent", () => {
  it("says a message was unsent, and marks it", () => {
    expect(describeSharedContent(UNSENT_CONTENT)).toEqual({ label: "Unsent a message", url: null, unsent: true });
  });

  it("names what a webhook attachment is", () => {
    const of = (type: string, url = "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1") => describeSharedContent({ message: { mid: "m", attachments: [{ type, payload: { url } }] } });
    expect(of("ig_reel")).toEqual({ label: "Shared a reel", url: null });
    expect(of("share", "https://www.instagram.com/p/ABC/")).toEqual({ label: "Shared a post", url: "https://www.instagram.com/p/ABC/" });
    expect(of("image").label).toBe("Sent a photo");
    expect(of("story_mention").label).toBe("Mentioned you in their story");
  });

  it("reads the Conversations API's shares, media and story shapes", () => {
    expect(describeSharedContent({ id: "1", message: "", shares: { data: [{ type: "ig_reel", url: "https://www.instagram.com/reel/XYZ/" }] } })).toEqual({ label: "Shared a reel", url: "https://www.instagram.com/reel/XYZ/" });
    expect(describeSharedContent({ shares: { data: [{ link: "https://www.instagram.com/reel/XYZ/" }] } }).label).toBe("Shared a reel");
    expect(describeSharedContent({ attachments: { data: [{ image_data: { url: "https://scontent.cdninstagram.com/a.jpg" } }] } })).toEqual({ label: "Sent a photo", url: null });
    expect(describeSharedContent({ story: { link: "https://cdn", id: "s" } }).label).toBe("Sent a story reply or mention");
  });

  it("says so when nothing in it can be read, and never links outside instagram.com", () => {
    const plain = "Sent something only Instagram can show";
    expect(describeSharedContent(null)).toEqual({ label: plain, url: null });
    expect(describeSharedContent({ id: "1", message: "", is_unsupported: true })).toEqual({ label: plain, url: null });
    expect(describeSharedContent({ shares: { data: [{ type: "ig_post", url: "https://instagram.com.evil.example/p/1/" }] } }).url).toBeNull();
    expect(describeSharedContent({ shares: { data: [{ type: "ig_post", url: "javascript:alert(1)" }] } }).url).toBeNull();
  });
});
