import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Input } from "@blinkdisk/ui/input";
import { cn } from "@blinkdisk/utils/class";
import { providerIcons } from "@desktop/components/icons/providers";
import { useProviderSearch } from "@desktop/hooks/use-provider-search";
import { SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import { useRef } from "react";

export type CreateVaultProvidersProps = {
  selectProvider: (provider: StorageProviderType) => void;
};

export function CreateVaultProviders({
  selectProvider,
}: CreateVaultProvidersProps) {
  const { t } = useAppTranslation("vault.createDialog.providers");
  const { search, setSearch, filteredProviders } = useProviderSearch();
  const searchInput = useRef<HTMLInputElement>(null);

  function clearSearch() {
    setSearch("");
    searchInput.current?.focus();
  }

  return (
    <div className="@container flex min-h-0 flex-col gap-5 compact:gap-3">
      <div className="relative">
        <Input
          ref={searchInput}
          className="px-10"
          placeholder={t("search.placeholder")}
          aria-label={t("search.placeholder")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              filteredProviders.length === 1
            ) {
              const provider = filteredProviders[0];
              if (provider) selectProvider(provider.type);
            }
          }}
        />
        <SearchIcon className="text-muted-foreground pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2" />
        {search && (
          <button
            type="button"
            aria-label={t("search.clear")}
            className="text-muted-foreground hover:bg-muted hover:text-foreground absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg"
            onClick={clearSearch}
          >
            <XIcon className="size-4" />
          </button>
        )}
      </div>
      <div className="-m-1 flex h-[min(27rem,58vh)] min-h-0 flex-col gap-5 overflow-y-auto p-1 compact:gap-3">
        <ProviderGroup
          title={t("drives")}
          providers={filteredProviders.filter((provider) => provider.local)}
          selectProvider={selectProvider}
          local
        />
        <ProviderGroup
          title={t("remote")}
          providers={filteredProviders.filter((provider) => !provider.local)}
          selectProvider={selectProvider}
        />
        {!filteredProviders.length && (
          <div
            role="status"
            className="m-auto flex flex-col items-center gap-2 p-5 text-center"
          >
            <SearchXIcon className="text-muted-foreground mb-1 size-6" />
            <p className="font-medium">{t("search.empty")}</p>
            <button
              type="button"
              className="text-accent-foreground hover:underline"
              onClick={clearSearch}
            >
              {t("search.reset")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type ProviderGroupProps = CreateVaultProvidersProps & {
  title: string;
  providers: ReturnType<typeof useProviderSearch>["filteredProviders"];
  local?: boolean;
};

function ProviderGroup({
  title,
  providers,
  local,
  selectProvider,
}: ProviderGroupProps) {
  if (!providers.length) return null;

  return (
    <section>
      <h3 className="text-muted-foreground mb-2 text-[13px] font-medium compact:mb-1.5 compact:leading-4">
        {title}
      </h3>
      <div
        className={cn(
          "grid gap-2 compact:gap-1.5",
          local ? "grid-cols-3" : "@sm:grid-cols-2",
        )}
      >
        {providers.map((provider) => {
          const Icon = providerIcons[provider.type];
          return (
            <button
              key={provider.type}
              type="button"
              className={cn(
                "group bg-card hover:border-primary/40 hover:bg-accent/50 flex min-h-16 min-w-0 items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors compact:min-h-[clamp(2.375rem,7.6vh,3rem)] compact:rounded-lg compact:py-1.5",
                local &&
                  "flex-col gap-1 text-center @xl:flex-row @xl:gap-2.5 @xl:text-left",
              )}
              onClick={() => selectProvider(provider.type)}
            >
              <span
                aria-hidden="true"
                className="shrink-0 transition-transform duration-300 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110"
              >
                <Icon className="size-7 @xl:size-8 compact:size-5 compact:@xl:size-6" />
              </span>
              <span className="grid gap-0.5">
                <span className="text-[13px] font-medium leading-4 @xl:text-sm">
                  {provider.name}
                </span>
                <span className="text-muted-foreground hidden text-xs @xl:block compact:@xl:hidden">
                  {provider.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
