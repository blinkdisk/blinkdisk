import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import { getStringHue } from "@desktop/lib/color";
import { PinIcon, XIcon } from "lucide-react";

type PinBadgeProps = {
  pin: string;
  size?: "sm" | "default";
  onRemove?: () => void;
};

export function PinBadge({ pin, size = "default", onRemove }: PinBadgeProps) {
  const { t } = useAppTranslation("backup.pinDialog");
  const hue = getStringHue(pin);

  return (
    <span
      className={cn(
        "ph-no-capture ph-mask inline-flex min-w-0 items-center rounded-md font-medium",
        size === "sm"
          ? "max-w-32 gap-1 px-1.5 py-0.5 text-[11px] leading-4"
          : "max-w-full gap-1.5 px-2.5 py-1 text-[13px]",
      )}
      style={{ backgroundColor: `hsl(${hue} 66% 55% / 0.13)` }}
    >
      <PinIcon
        className={cn("shrink-0", size === "sm" ? "size-3" : "size-3.5")}
        style={{
          color: `color-mix(in srgb, hsl(${hue} 70% 48%) 65%, var(--foreground))`,
        }}
      />
      <span className="truncate" title={pin}>
        {pin}
      </span>
      {onRemove && (
        <button
          type="button"
          aria-label={t("remove", { pin })}
          onClick={onRemove}
          className="ph-no-capture ph-mask -mr-1 rounded p-1 transition-colors hover:bg-foreground/10"
        >
          <XIcon className="size-3.5" />
        </button>
      )}
    </span>
  );
}
