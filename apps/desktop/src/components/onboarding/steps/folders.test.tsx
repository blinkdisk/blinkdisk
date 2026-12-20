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

it("masks only the folder name and custom emoji, keeping sizes and controls visible", () => {
  const markup = renderToStaticMarkup(<OnboardingFolders />);
  const tile = markup.match(/<label[^>]*>[\s\S]*?<\/label>/)?.[0];
  expect(markup).not.toContain("ph-no-capture");
  expect(markup.match(/ph-mask/g)).toHaveLength(2);
  expect(tile).toContain('title="/private/photos"');
  expect(tile).toMatch(/<span[^>]*ph-mask[^>]*>🌻<\/span>/);
  expect(tile).toMatch(/<span[^>]*ph-mask[^>]*>Family album<\/span>/);
  expect(tile).toContain(">400 B</span>");
  expect(tile).not.toContain(">/private/photos");
  expect(tile).toContain('data-slot="checkbox"');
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

it("masks selected folder names without hiding other plan details", () => {
  const markup = renderToStaticMarkup(<OnboardingPlan step="folders" />);
  expect(markup).not.toContain("ph-no-capture");
  expect(markup.match(/ph-mask/g)).toHaveLength(1);
  expect(markup).toMatch(
    /<p[^>]*ph-mask[^>]*title="Family album"[^>]*>Family album<\/p>/,
  );
  expect(markup).toContain("storage.pending");
  expect(markup).toContain("encryption.pending");

  folder.selected = false;
  const empty = renderToStaticMarkup(<OnboardingPlan step="folders" />);
  expect(empty).toContain("files.empty");
  expect(empty).not.toContain("ph-mask");
});
