import {
  DynamicField,
  type DynamicFieldProps,
} from "@blinkdisk/components/dynamic-field";
import { Button } from "@blinkdisk/ui/button";
import { cn } from "@blinkdisk/utils/class";
import { pickSinglePath } from "@forms/pick-single-path";
import { FormDisabledContext, useFieldContext } from "@forms/use-app-form";
import { FileIcon, FolderIcon, TrashIcon } from "lucide-react";
import React, { useCallback, useContext, useRef, useState } from "react";

type ElectronDialogBridge = {
  electron?: {
    dialog: {
      open: (options: {
        properties: (
          | "openDirectory"
          | "createDirectory"
          | "openFile"
          | "showHiddenFiles"
        )[];
        title: string;
      }) => Promise<{ canceled: boolean; filePaths: string[] }>;
      save: (options: {
        title: string;
        defaultFileName?: string;
      }) => Promise<{ canceled: boolean; filePath?: string }>;
    };
  };
};

const Path = React.forwardRef<
  HTMLButtonElement,
  {
    className?: string;
    disabled?: boolean;
    label: DynamicFieldProps;
    placeholder?: string;
    title: string;
    clearLabel?: string;
    type: "directory" | "file";
    defaultFileName?: string;
    mode?: "open" | "save";
  }
>(
  (
    {
      className,
      label,
      placeholder,
      title,
      clearLabel = "Clear selection",
      type,
      mode,
      defaultFileName,
      disabled,
    },
    ref,
  ) => {
    const field = useFieldContext<string>();
    const disabledContext = useContext(FormDisabledContext);

    const [loading, setLoading] = useState(false);
    const trigger = useRef<HTMLButtonElement | null>(null);

    const onClickCallback = useCallback(async () => {
      setLoading(true);

      const electron = (window as Window & ElectronDialogBridge).electron;

      try {
        const path = await pickSinglePath(() =>
          mode === "save"
            ? electron?.dialog.save({ title, defaultFileName })
            : electron?.dialog.open({
                properties:
                  type === "directory"
                    ? ["openDirectory", "createDirectory"]
                    : ["openFile", "showHiddenFiles"],
                title,
              }),
        );
        if (path && trigger.current) field.handleChange(path);
      } finally {
        setLoading(false);
        if (trigger.current) {
          field.handleBlur();
          requestAnimationFrame(() => {
            if (document.activeElement === document.body)
              trigger.current?.focus({ preventScroll: true });
          });
        }
      }
    }, [field, defaultFileName, mode, title, type]);

    const clearValue = useCallback(() => {
      field.handleChange("");
      field.handleBlur();
      trigger.current?.focus();
    }, [field]);

    return (
      <DynamicField
        {...label}
        containerClassName={cn("w-full min-w-0", label.containerClassName)}
        innerClassName={cn("relative min-w-0", label.innerClassName)}
        errors={field.state.meta.errors}
        name={field.name}
      >
        <Button
          type="button"
          id={field.name}
          aria-invalid={field.state.meta.errors.length > 0}
          title={field.state.value || title}
          variant="secondary"
          className={cn("min-w-0 justify-start pl-4 pr-11", className)}
          innerClassName={cn(
            "min-w-0 gap-3",
            !field.state.value
              ? "text-muted-foreground"
              : "[&>svg]:text-muted-foreground",
          )}
          ref={(element) => {
            trigger.current = element;
            if (typeof ref === "function") return ref(element);
            if (ref) ref.current = element;
          }}
          value={field.state.value}
          onClick={onClickCallback}
          loading={loading}
          aria-busy={loading || field.state.meta.isValidating}
          disabled={disabledContext || disabled}
        >
          {type === "directory" ? <FolderIcon /> : <FileIcon />}
          <span className={cn("truncate", field.state.value && "ph-mask")}>
            {field.state.value || placeholder}
          </span>
        </Button>
        {field.state.value && !disabledContext && !disabled ? (
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute bottom-0 right-0 flex size-11 items-center justify-center rounded-lg border-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset"
            title={clearLabel}
            aria-label={clearLabel}
            disabled={loading}
            onClick={clearValue}
          >
            <TrashIcon className="size-4" />
          </button>
        ) : null}
      </DynamicField>
    );
  },
);

Path.displayName = "Path";

export { Path };
