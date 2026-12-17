import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { SourceType } from "@blinkdisk/schemas/source";
import { EmojiPicker } from "@blinkdisk/ui/emoji-picker";
import { SourceCard } from "@desktop/components/sources/card";
import { PencilIcon } from "lucide-react";
import { useContext } from "react";

type SourceIconPickerProps = {
  type: SourceType;
  emoji?: string;
  disabled?: boolean;
  onChange: (emoji?: string) => void;
};

export function SourceIconPicker({
  type,
  emoji,
  disabled,
  onChange,
}: SourceIconPickerProps) {
  const { t } = useAppTranslation("folder.createDialog.emoji");
  const formDisabled = useContext(FormDisabledContext);
  const locked = disabled || formDisabled;

  return (
    <EmojiPicker
      clearLabel={t("clear")}
      onEmojiClear={emoji && !locked ? () => onChange(undefined) : undefined}
      onEmojiSelect={locked ? undefined : onChange}
    >
      <button
        type="button"
        disabled={locked}
        title={t("change")}
        aria-label={t("change")}
        className="ph-no-capture ph-mask group focus-visible:ring-ring relative shrink-0 rounded-xl p-1 outline-none focus-visible:ring-2"
      >
        <SourceCard emoji={emoji} type={type} size={3.25} />
        <span className="bg-secondary text-muted-foreground group-hover:text-accent-foreground group-hover:border-primary/40 absolute right-0 bottom-0 flex size-5.5 items-center justify-center rounded-full border shadow-sm transition-colors">
          <PencilIcon className="size-3" />
        </span>
      </button>
    </EmojiPicker>
  );
}
