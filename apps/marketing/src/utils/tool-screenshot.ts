export function toolScreenshot(slug: string) {
  return slug === "blinkdisk"
    ? "/screenshots/home-light.webp"
    : `https://static.blinkdisk.com/compare/screenshots/${slug}.jpg`;
}
