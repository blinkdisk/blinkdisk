import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@ui/button";
import { Loader } from "@ui/loader";
import { Popover, PopoverContent, PopoverTrigger } from "@ui/popover";
import {
  type EmojiPickerListCategoryHeaderProps,
  type EmojiPickerListEmojiProps,
  EmojiPicker as Picker,
} from "frimousse";
import { EraserIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

export type EmojiPickerProps = {
  children?: ReactElement;
  clearLabel?: string;
  onEmojiSelect?: (emoji: string) => void;
  onEmojiClear?: () => void;
};

export function EmojiPicker({
  children,
  clearLabel,
  onEmojiSelect,
  onEmojiClear,
}: EmojiPickerProps) {
  const { t } = useAppTranslation("folder.emojiPicker");

  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover onOpenChange={setIsOpen} open={isOpen} modal>
      <PopoverTrigger render={children} />
      <PopoverContent
        aria-label={t("search")}
        className="ph-no-capture ph-mask w-fit overflow-hidden rounded-xl p-0"
      >
        <Picker.Root
          onEmojiSelect={({ emoji }) => {
            onEmojiSelect?.(emoji);
            setIsOpen(false);
          }}
          className="bg-popover flex h-[min(23rem,var(--available-height,23rem))] w-88 flex-col"
          columns={10}
          emojibaseUrl="./emoji"
          locale="en"
        >
          <div className="z-10 flex items-center gap-2 p-2">
            <Picker.Search
              aria-label={t("search")}
              className="bg-secondary border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/40 h-9 min-w-0 flex-1 rounded-lg border px-3 text-sm outline-none focus-visible:ring-2"
              placeholder={t("search")}
            />
            {onEmojiClear ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={clearLabel}
                aria-label={clearLabel}
                onClick={() => {
                  onEmojiClear();
                  setIsOpen(false);
                }}
              >
                <EraserIcon />
              </Button>
            ) : null}
          </div>
          <Picker.Viewport className="outline-hidden relative min-h-0 flex-1">
            <Picker.Loading className="text-muted-foreground absolute inset-0 flex items-center justify-center text-sm">
              <Loader />
            </Picker.Loading>
            <Picker.Empty className="text-muted-foreground absolute inset-0 flex items-center justify-center text-sm">
              {t("empty")}
            </Picker.Empty>
            <Picker.List
              className="select-none pb-1.5"
              components={{
                CategoryHeader: ({
                  category,
                  ...props
                }: EmojiPickerListCategoryHeaderProps) => (
                  <div
                    className="bg-popover text-muted-foreground px-3 pb-1.5 pt-2 text-xs font-medium"
                    {...props}
                  >
                    {category.label}
                  </div>
                ),
                Row: ({ children, ...props }) => (
                  <div className="scroll-my-1.5 px-1.5" {...props}>
                    {children}
                  </div>
                ),
                Emoji: ({ emoji, ...props }: EmojiPickerListEmojiProps) => (
                  <button
                    type="button"
                    className="data-[active]:bg-accent grid size-8 shrink-0 place-items-center rounded-lg text-xl leading-none"
                    {...props}
                  >
                    {emoji.emoji}
                  </button>
                ),
              }}
            />
          </Picker.Viewport>
        </Picker.Root>
      </PopoverContent>
    </Popover>
  );
}
