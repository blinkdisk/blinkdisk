import { Skeleton } from "@blinkdisk/ui/skeleton";
import { PolicyContext } from "@desktop/components/policy/context";
import { SettingsPanel } from "@desktop/components/settings";
import {
  ArchiveIcon,
  CalendarClockIcon,
  FilePenLineIcon,
  FolderMinusIcon,
  HistoryIcon,
} from "lucide-react";
import { type ReactNode, useContext } from "react";

const categoryIcons = {
  general: FilePenLineIcon,
  schedule: CalendarClockIcon,
  files: FolderMinusIcon,
  compression: ArchiveIcon,
  retention: HistoryIcon,
};

type SettingsCategoryProps = {
  id: keyof typeof categoryIcons;
  title: string;
  description: string;
  children: ReactNode;
};

export function SettingsCategory({
  id,
  title,
  description,
  children,
}: SettingsCategoryProps) {
  const { loading } = useContext(PolicyContext);
  const Icon = categoryIcons[id];
  if (loading) return <SettingsCategorySkeleton id={id} />;

  return (
    <section
      id={id}
      className="ph-no-capture ph-mask grid min-w-0 scroll-mt-6 gap-3 compact:gap-2"
    >
      <div className="flex items-start gap-3">
        <Icon
          className="text-accent-foreground mt-0.5 size-5 shrink-0"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight compact:text-base">
            {title}
          </h2>
          <p className="text-muted-foreground mt-1 text-[13px] leading-5 compact:sr-only">
            {description}
          </p>
        </div>
      </div>
      <SettingsPanel>{children}</SettingsPanel>
    </section>
  );
}

export function SettingsCategorySkeleton({ id }: { id: string }) {
  return (
    <section id={id} className="grid min-w-0 gap-3">
      <div className="grid gap-1">
        <Skeleton width={150} height="1.25rem" />
        <Skeleton width={260} />
      </div>
      <SettingsPanel>
        <div className="grid gap-3 px-5 py-4">
          <Skeleton count={2} height="2.75rem" />
        </div>
      </SettingsPanel>
    </section>
  );
}
