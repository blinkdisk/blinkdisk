export const paulPortfolioUrl = "https://paul.koeck.dev";
export const paulProfileUrl = `${paulPortfolioUrl}/about`;

export function isPaulKoeck(name: string) {
  return name === "Paul Koeck" || name === "Paul Köck";
}

export function getAuthorStructuredData(name: string) {
  const person = { "@type": "Person", name };
  if (!isPaulKoeck(name)) return person;

  return {
    ...person,
    url: paulProfileUrl,
    jobTitle: "Founder, BlinkDisk",
    sameAs: [
      paulPortfolioUrl,
      "https://github.com/poeck",
      "https://www.linkedin.com/in/paul-koeck-1221a3219/",
    ],
  };
}
