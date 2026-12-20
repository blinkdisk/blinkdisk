import { cn } from "@blinkdisk/utils/class";
import type { ReactNode } from "react";

type EmptyProps = {
  title: string;
  description: ReactNode;
  icon: ReactNode;
  heading?: "h1" | "h2";
  containerClassName?: string;
  children?: ReactNode;
};

export function Empty({
  title,
  description,
  icon,
  heading: Heading = "h2",
  containerClassName,
  children,
}: EmptyProps) {
  return (
    <div
      className={cn(
        "flex w-full flex-1 flex-col items-center justify-center px-6 py-10 text-center compact:py-6",
        containerClassName,
      )}
    >
      <div className="text-muted-foreground mb-4 flex items-center justify-center [&>svg]:size-8">
        {icon}
      </div>
      <Heading className="text-xl font-semibold">{title}</Heading>
      <p className="text-muted-foreground mt-2 max-w-xs text-balance text-sm leading-5">
        {description}
      </p>
      {children && (
        <div className="mt-6 flex items-center gap-3">{children}</div>
      )}
    </div>
  );
}
