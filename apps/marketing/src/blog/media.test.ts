import { existsSync } from "node:fs";
import { contentImageUrl } from "@marketing/blog/media";
import { describe, expect, it } from "vitest";

describe("CMS inline images", () => {
  it.each([
    ["a7cda599-0850-4d13-9b22-d146291a31f5", "home-light"],
    ["875d2eeb-9770-4c16-ba6b-b0d2d2de89d4", "create-cloudblink-vault"],
    ["f6d4b62e-ece8-4033-a3bf-36f5516b4388", "add-google-photos"],
    ["0ac3b4d1-7303-4a6f-9242-77842c1059eb", "google-photos-backup"],
  ])("uses the current desktop screenshot for %s", (id, name) => {
    const cms = "https://cms.example.com/";
    const expected = `/screenshots/${name}.webp`;
    const path = `/assets/${id}`;
    expect(contentImageUrl(path, cms)).toBe(expected);
    expect(contentImageUrl(`${cms}assets/${id}?width=900`, cms)).toBe(expected);
    expect(
      existsSync(new URL(`../../public${expected}`, import.meta.url)),
    ).toBe(true);

    const external = `https://other.example.com${path}`;
    expect(contentImageUrl(external, cms)).toBe(external);
  });

  it("omits a missing src instead of inventing an undefined URL", () => {
    expect(
      contentImageUrl(undefined, "https://cms.example.com"),
    ).toBeUndefined();
  });
  it("resolves CMS assets for Markdown and component images without redirecting site-local images", () => {
    expect(
      contentImageUrl("/assets/file-id?width=900", "https://cms.example.com"),
    ).toBe("https://cms.example.com/assets/file-id?width=900");
    expect(contentImageUrl("/brand/logo.png", "https://cms.example.com")).toBe(
      "/brand/logo.png",
    );
    expect(
      contentImageUrl(
        "https://other.example.com/image.png",
        "https://cms.example.com",
      ),
    ).toBe("https://other.example.com/image.png");
  });
});
