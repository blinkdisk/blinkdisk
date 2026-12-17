import { CreateVaultProviders } from "@desktop/components/dialogs/create-vault/providers";
import { renderToStaticMarkup } from "react-dom/server";

type SearchInput = {
  onKeyDown: (event: {
    key: string;
    nativeEvent: { isComposing: boolean };
  }) => void;
};

const state = vi.hoisted(() => ({
  input: vi.fn((_props: SearchInput) => null),
  providers: [] as string[],
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/input", () => ({ Input: state.input }));
vi.mock("@desktop/hooks/use-provider-search", () => ({
  useProviderSearch: () => ({
    search: "cloud",
    filteredProviders: state.providers.map((type) => ({ type, name: type })),
  }),
}));

it.each([
  { results: [], choice: "CLOUDBLINK" },
  { results: ["GOOGLE_CLOUD_STORAGE"], choice: "GOOGLE_CLOUD_STORAGE" },
  { results: ["GOOGLE_CLOUD_STORAGE", "AMAZON_S3"], choice: null },
])("handles Enter when CloudBlink appears alongside $results", ({
  results,
  choice,
}) => {
  state.providers = results;
  state.input.mockClear();
  const select = vi.fn();
  renderToStaticMarkup(
    <CreateVaultProviders
      selectProvider={select}
      cloudBlink={{
        label: "Sign in",
        description: "CloudBlink",
        onSelect: () => select("CLOUDBLINK"),
      }}
    />,
  );
  const input = state.input.mock.calls.at(-1)?.[0];
  if (!input) throw new Error("Missing provider search field");
  input.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false } });
  if (choice) expect(select).toHaveBeenCalledExactlyOnceWith(choice);
  else expect(select).not.toHaveBeenCalled();
});
