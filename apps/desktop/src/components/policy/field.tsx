import { useFieldContext, useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import { PolicyContext } from "@desktop/components/policy/context";
import {
  getPolicyDefinedFieldPath,
  type PolicyDefinedFields,
  setPolicyFieldDefined,
} from "@desktop/hooks/forms/use-policy-form";
import { Link2Icon, Unlink2Icon } from "lucide-react";
import { useContext } from "react";

type PolicyFieldProps = {
  children: React.ReactNode;
};

export function PolicyField({ children }: PolicyFieldProps) {
  const { t } = useAppTranslation("policy.page");
  const field = useFieldContext();
  const { inherited, definedFields: savedFields } = useContext(PolicyContext);
  const definedFieldPath = getPolicyDefinedFieldPath(field.name);

  const definedFields = useStore(field.form.store, (state) =>
    definedFieldPath
      ? (state.values.definedFields as PolicyDefinedFields | undefined)?.[
          definedFieldPath.section
        ]
      : undefined,
  );

  if (!inherited || !definedFieldPath) {
    return (
      <div className="px-5 py-4 compact:px-4 compact:py-2.5">{children}</div>
    );
  }

  const overriding = definedFields?.includes(definedFieldPath.field) || false;
  const pendingReset =
    !overriding &&
    savedFields?.[definedFieldPath.section]?.includes(definedFieldPath.field);
  const StateIcon = overriding ? Unlink2Icon : Link2Icon;
  const setting = t(
    `policy:${definedFieldPath.section}.${definedFieldPath.field}.label`,
  );

  const setOverriding = (to: boolean) => {
    setPolicyFieldDefined({
      formApi: field.form,
      section: definedFieldPath.section,
      field: definedFieldPath.field,
      defined: to,
    });
  };

  return (
    <div className="px-5 py-4 compact:px-4 compact:py-2.5">
      <button
        type="button"
        aria-pressed={overriding}
        aria-label={t("override.toggle", { setting })}
        title={t(overriding ? "override.reset" : "override.enable")}
        onClick={() => setOverriding(!overriding)}
        className={cn(
          "hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring -mt-1 mb-2 -ml-1.5 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 compact:mb-1",
          overriding ? "text-accent-foreground" : "text-muted-foreground",
        )}
      >
        <StateIcon className="size-3.5" />
        {t(
          overriding
            ? "override.custom"
            : pendingReset
              ? "override.pendingReset"
              : "override.inherited",
        )}
        <span aria-hidden="true" className="text-muted-foreground font-normal">
          · {t(overriding ? "override.useParent" : "override.enable")}
        </span>
      </button>
      {children}
    </div>
  );
}
