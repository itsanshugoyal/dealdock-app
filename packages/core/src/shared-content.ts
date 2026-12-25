/**
 * What an Instagram message with no text holds, in words: a shared reel or post, a photo, a story mention. Read from
 * the stored payload, in both shapes Meta sends: a webhook's `message.attachments[]` and the Conversations API's
 * `attachments.data[]`, `shares.data[]` and `story`. DealDock doesn't show the media; the link opens it on Instagram.
 */
export interface SharedContent {
  /** "Shared a reel". Never empty. */
  label: string;
  /** The reel's or post's own Instagram page; null when Meta sent none (its media links expire, so they aren't kept). */
  url: string | null;
  /** They unsent it: DealDock erased what it said. */
  unsent?: true;
}

/** What a message's stored payload becomes once it's unsent on Instagram: nothing of the message itself. */
export const UNSENT_CONTENT = { unsent: true } as const;

const UNREADABLE: SharedContent = { label: "Sent something only Instagram can show", url: null };

const WORDS: Record<string, string> = {
  ig_reel: "Shared a reel",
  reel: "Shared a reel",
  ig_post: "Shared a post",
  post: "Shared a post",
  share: "Shared a post",
  ig_story: "Shared a story",
  story_mention: "Mentioned you in their story",
  image: "Sent a photo",
  video: "Sent a video",
  audio: "Sent a voice note",
  file: "Sent a file",
  ephemeral: "Sent a view-once photo or video",
};

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields | null => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : null);
const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
/** `[x]`, `{ data: [x] }` or `x` itself: Meta uses all three. */
function first(value: unknown): Fields | null {
  if (Array.isArray(value)) return fields(value[0]);
  const node = fields(value);
  return node && Array.isArray(node.data) ? fields(node.data[0]) : node;
}

/** Only a page on instagram.com: a CDN link is signed, expires, and could carry the picture itself. */
function instagramPage(...values: unknown[]): string | null {
  for (const value of values) {
    const raw = text(value);
    if (!raw || raw.length > 2048) continue;
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" && (url.hostname === "instagram.com" || url.hostname.endsWith(".instagram.com"))) return url.toString();
    } catch {
      // Not a link: try the next one.
    }
  }
  return null;
}

/** A share without a type still says what it is in its link. */
function kindOfPage(url: string | null): string | null {
  if (!url) return null;
  const path = new URL(url).pathname;
  return /^\/(?:[^/]+\/)?reels?\//.test(path) ? "reel" : /^\/(?:[^/]+\/)?p\//.test(path) ? "post" : /^\/stories\//.test(path) ? "ig_story" : null;
}

export function describeSharedContent(raw: unknown): SharedContent {
  const root = fields(raw);
  if (!root) return UNREADABLE;
  if (root.unsent === true) return { label: "Unsent a message", url: null, unsent: true };
  const node = fields(root.message) ?? root;

  const share = first(node.shares);
  if (share) {
    const url = instagramPage(share.url, share.link);
    const kind = text(share.type) ?? kindOfPage(url) ?? "share";
    return { label: WORDS[kind] ?? WORDS.share!, url };
  }
  const attachment = first(node.attachments);
  if (attachment) {
    const payload = fields(attachment.payload);
    const mime = text(attachment.mime_type) ?? "";
    const url = instagramPage(payload?.url, payload?.link);
    const kind = text(attachment.type)
      ?? (fields(attachment.audio_data) || mime.startsWith("audio/") ? "audio"
        : fields(attachment.video_data) || mime.startsWith("video/") ? "video"
        : fields(attachment.image_data) || mime.startsWith("image/") ? "image"
        : fields(attachment.generic_template) ? "share"
        : text(attachment.file_url) ? "file" : null);
    if (kind && WORDS[kind]) return { label: WORDS[kind]!, url };
  }
  if (first(node.story)) return { label: "Sent a story reply or mention", url: null };
  return UNREADABLE;
}
