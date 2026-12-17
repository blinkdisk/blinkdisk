import { cn } from "@blinkdisk/utils/class";
import type { ReactNode } from "react";

type SettingsGroupProps = {
  title: string;
  action?: ReactNode;
  children: ReactNode;
};

export function SettingsGroup({ title, action, children }: SettingsGroupProps) {
  return (
    <section className="grid gap-3">
      <header className="flex items-center justify-between gap-4">
        <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

type SettingsPanelProps = {
  children: ReactNode;
};

export function SettingsPanel({ children }: SettingsPanelProps) {
  return <div className="surface overflow-hidden">{children}</div>;
}

type SettingsRowProps = {
  title?: ReactNode;
  description?: string;
  titleClassName?: string;
  className?: string;
  fullWidth?: boolean;
  separated?: boolean;
  children: ReactNode;
};

export function SettingsRow({
  title,
  description,
  titleClassName,
  className,
  fullWidth,
  separated,
  children,
}: SettingsRowProps) {
  if (fullWidth) {
    return (
      <div
        className={cn(
          "border-border border-b px-5 py-4 last:border-b-0",
          className,
        )}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-5 border-b px-5 py-4 last:border-b-0 md:flex-row md:items-center md:justify-between",
        separated && "border-t",
        className,
      )}
    >
      <div className="min-w-0">
        {title != null ? (
          <p className={titleClassName || "text-sm font-medium"}>{title}</p>
        ) : null}
        {description ? (
          <p className="text-muted-foreground mt-1 max-w-sm text-[13px] leading-5">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 justify-start md:justify-end">
        {children}
      </div>
    </div>
  );
}
