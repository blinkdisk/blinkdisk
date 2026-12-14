export const LANGUAGE_CODES = ["en", "ar"] as const;
export const DEFAULT_LANGUAGE_CODE = "en";

export const LANGUAGE_NAMES = {
  en: {
    name: "English",
  },
  ar: {
    name: "العربية",
  },
};

export type LanguageCode = (typeof LANGUAGE_CODES)[number];
