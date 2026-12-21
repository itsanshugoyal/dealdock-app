import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DOCKY_MOODS } from "../src/components/docky";

/** WCAG 2 contrast ratio between two #RRGGBB colours. */
function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("Docky", () => {
  it("has the site rig's moods and ships its small web images", () => {
    expect(DOCKY_MOODS).toEqual(["happy", "laughing", "excited", "curious", "thinking", "focused", "love", "surprised", "wink", "sad", "sleepy", "celebrating", "concerned"]);
    for (const file of ["docky-body", "docky-wave", "face-eye", "face-arc", "face-mouth-open", "face-mouth-small", "face-blush"]) {
      const path = join(__dirname, "../public/docky", `${file}.webp`);
      expect(existsSync(path), file).toBe(true);
      expect(statSync(path).size, file).toBeLessThan(40_000);
    }
  });

  it("keeps Docky's text colour readable (AA) on white, his tint and dark surfaces", () => {
    expect(contrastRatio("#A3410B", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#A3410B", "#FFF1E8")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#A3410B", "#F3F3F6")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFA370", "#141417")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFA370", "#2B1A10")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFA370", "#09090B")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the brand orange readable (AA) as text and under button labels, in both themes", () => {
    // Light: --dd-brand on white, the canvas, inset, fill and its tint; white text on a brand button.
    for (const surface of ["#FFFFFF", "#F3F3F6", "#ECECF0", "#E4E4EA", "#FFF1E8"]) expect(contrastRatio("#B63D0A", surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", "#B63D0A")).toBeGreaterThanOrEqual(4.5);
    // Dark: the lighter orange on the surface, canvas and tint; dark text on a brand button.
    for (const surface of ["#141417", "#09090B", "#2B1A10"]) expect(contrastRatio("#FF8A4C", surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#1A0B03", "#FF8A4C")).toBeGreaterThanOrEqual(4.5);
  });
});
