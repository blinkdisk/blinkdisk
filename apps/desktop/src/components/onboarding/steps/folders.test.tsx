import { OnboardingPlan } from "@desktop/components/onboarding/plan";
import { OnboardingFolders } from "@desktop/components/onboarding/steps/folders";
import { renderToStaticMarkup } from "react-dom/server";

const folder = {
  name: "Family album",
  path: "/private/photos",
  emoji: "🌻",
  selected: true,
};
const state = {
  size: 400 as number | null | undefined,
  isMeasuring: true,
};

beforeEach(() => {
  folder.selected = true;
  state.size = 400;
  state.isMeasuring = true;
});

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
      selected: folder.selected ? [folder] : [],
      sizes: { [folder.path]: state.size },
      summary: { count: Number(folder.selected) },
      isMeasuring: state.isMeasuring,
      checkSizes: state.isMeasuring ? undefined : () => {},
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
  expect(tile).toMatch(/<span[^>]*ph-no-capture ph-mask[^>]*>400 B/);
  expect(tile).not.toContain(">/private/photos");
  const checkbox = tile?.match(/<[^>]*data-slot="checkbox"[^>]*>/)?.[0];
  expect(checkbox).toContain("ph-no-capture ph-mask");
});

it.each([
  [400, "400 B"],
  [0, "0 B"],
  [null, "unavailable"],
  [undefined, "calculating"],
] as const)("shows %s on an unchecked tile and reserves the path for the tooltip", (size, text) => {
  folder.selected = false;
  state.size = size;
  const markup = renderToStaticMarkup(<OnboardingFolders />);
  const tile = markup.match(/<label[^>]*>[\s\S]*?<\/label>/)?.[0];
  expect(tile).toContain(text);
  expect(tile).toContain('title="/private/photos"');
  expect(tile).not.toContain(">/private/photos");
});

it("offers an explicit size check when folder permissions are deferred", () => {
  state.size = undefined;
  state.isMeasuring = false;
  const markup = renderToStaticMarkup(<OnboardingFolders />);
  expect(markup).toContain("notMeasured");
  expect(markup).toContain("checkSizes");
});

it("makes the folder picker a secondary action", () => {
  const markup = renderToStaticMarkup(<OnboardingFolders />);
  expect(markup).toMatch(
    /<button[^>]*data-button-variant="secondary"[^>]*>.*add<\/span><\/button>/,
  );
});

it("protects selected folder names in the live plan and its native tooltip", () => {
  const markup = renderToStaticMarkup(<OnboardingPlan step="folders" />);
  expect(markup).toMatch(/<ol[^>]*ph-no-capture ph-mask/);
  const detail = markup.match(/<p[^>]*title="Family album"[^>]*>/)?.[0];
  expect(detail).toContain("ph-no-capture ph-mask");
});
