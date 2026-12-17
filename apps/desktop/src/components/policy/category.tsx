import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Artwork } from "@desktop/components/artwork";
import { PolicyContext } from "@desktop/components/policy/context";
import { SettingsPanel } from "@desktop/components/settings";
import { type ReactNode, useContext } from "react";

const categoryIcons = {
  general: "note",
  schedule: "calendar",
  files: "exclude",
  compression: "bundle",
  retention: "history",
} as const;

type SettingsCategoryProps = {
  id: keyof typeof categoryIcons;
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

export function SettingsCategory(props: SettingsCategoryProps) {
  const { loading } = useContext(PolicyContext);
  return loading ? (
    <SettingsCategorySkeleton id={props.id} />
  ) : (
    <CategoryLayout {...props} />
  );
}

function CategoryLayout({
  id,
  title,
  description,
  action,
  children,
  loading,
}: SettingsCategoryProps & { loading?: boolean }) {
  return (
    <section
      id={id}
      aria-hidden={loading}
      className="ph-no-capture ph-mask grid min-w-0 scroll-mt-6 gap-3 compact:gap-2"
    >
      <div className="flex items-center gap-3">
        <Artwork
          name={categoryIcons[id]}
          className="-ml-1 size-12 compact:size-9"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold tracking-tight compact:text-base">
            {title}
          </h2>
          <p className="text-muted-foreground mt-1 text-[13px] leading-5 compact:sr-only">
            {description}
          </p>
        </div>
        {action}
      </div>
      <SettingsPanel>{children}</SettingsPanel>
    </section>
  );
}

export function SettingsCategorySkeleton({
  id,
}: Pick<SettingsCategoryProps, "id">) {
  return (
    <CategoryLayout
      id={id}
      loading
      title={<Skeleton width="min(100%, 150px)" />}
      description={<Skeleton width="min(100%, 260px)" />}
    >
      <div className="grid gap-3 px-5 py-4">
        <Skeleton count={2} height="2.75rem" />
      </div>
    </CategoryLayout>
  );
}
