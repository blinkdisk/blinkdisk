// These two published guides reference desktop screenshots by Directus ID.
// Keep them in sync with the app until an editor chooses a different asset.
const desktopScreenshots = new Map([
  ["/assets/a7cda599-0850-4d13-9b22-d146291a31f5", "home-light"],
  ["/assets/875d2eeb-9770-4c16-ba6b-b0d2d2de89d4", "create-cloudblink-vault"],
  ["/assets/f6d4b62e-ece8-4033-a3bf-36f5516b4388", "add-google-photos"],
  ["/assets/0ac3b4d1-7303-4a6f-9242-77842c1059eb", "google-photos-backup"],
]);

export function contentImageUrl(source: string | undefined, cmsUrl: string) {
  const assets = `${cmsUrl.replace(/\/$/, "")}/assets/`;
  if (!source?.startsWith("/assets/") && !source?.startsWith(assets))
    return source;

  const url = new URL(source, cmsUrl);
  const screenshot = desktopScreenshots.get(url.pathname);
  return screenshot ? `/screenshots/${screenshot}.webp` : url.href;
}
