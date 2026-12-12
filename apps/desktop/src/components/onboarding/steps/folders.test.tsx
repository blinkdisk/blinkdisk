import { OnboardingPlan } from "@desktop/components/onboarding/plan";
import { OnboardingFolders } from "@desktop/components/onboarding/steps/folders";
import { renderToStaticMarkup } from "react-dom/server";

const folder = {
  name: "Family album",
  path: "/private/photos",
  emoji: "🌻",
  selected: true,
};

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
vi.mock("@desktop/components/dialogs/create-vault/storage-note", () => ({
  CloudBlinkStorageNote: () => null,
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({}),
}));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({
  useOnboarding: () => ({}),
}));
vi.mock("@desktop/components/onboarding/progress", () => ({
  useOnboardingProgress: () => ({
    folderSelection: {
      folders: [folder],
      selected: [folder],
      sizes: {},
      summary: { count: 1 },
    },
  }),
}));

it("protects the entire folder tile, its tooltip, custom emoji and selection control", () => {
  const markup = renderToStaticMarkup(<OnboardingFolders />);
  const tile = markup.match(/<label[^>]*>[\s\S]*?<\/label>/)?.[0];
  expect(tile).toMatch(/<label[^>]*ph-no-capture ph-mask/);
  expect(tile).toContain('title="/private/photos"');
  expect(tile).toContain("🌻");
  expect(tile).toMatch(/<span[^>]*ph-no-capture ph-mask[^>]*>Family album/);
  expect(tile).toMatch(
    /<span[^>]*ph-no-capture ph-mask[^>]*>\/private\/photos/,
  );
  const checkbox = tile?.match(/<[^>]*data-slot="checkbox"[^>]*>/)?.[0];
  expect(checkbox).toContain("ph-no-capture ph-mask");
});

it("protects selected folder names in the live plan and its native tooltip", () => {
  const markup = renderToStaticMarkup(<OnboardingPlan step="folders" />);
  expect(markup).toMatch(/<ol[^>]*ph-no-capture ph-mask/);
  const detail = markup.match(/<p[^>]*title="Family album"[^>]*>/)?.[0];
  expect(detail).toContain("ph-no-capture ph-mask");
});
