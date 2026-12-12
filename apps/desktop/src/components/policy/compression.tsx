import { DynamicField } from "@blinkdisk/components/dynamic-field";
import { COMPRESSION_ALGORITHMS } from "@blinkdisk/constants/algorithms";
import {
  FormDisabledContext,
  useFieldContext,
  useStore,
} from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  SelectContent,
  SelectItem,
  Select as SelectRoot,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@blinkdisk/ui/tabs";
import { cn } from "@blinkdisk/utils/class";
import { SettingsCategory } from "@desktop/components/policy/category";
import { PolicyField } from "@desktop/components/policy/field";
import { focusNewPolicyItem } from "@desktop/components/policy/form-focus";
import { PolicyListInput } from "@desktop/components/policy/list-input";
import type { PolicyForm } from "@desktop/hooks/forms/use-policy-form";
import {
  GaugeIcon,
  Minimize2Icon,
  PlusIcon,
  TrashIcon,
  ZapIcon,
} from "lucide-react";
import { useContext, useMemo } from "react";

const PRESET_MAP = {
  "s2-default": "faster",
  pgzip: "balanced",
  zstd: "smaller",
} as const;

const ALGORITHM_MAP = {
  faster: "s2-default",
  balanced: "pgzip",
  smaller: "zstd",
} as const;

const PRESET_CARDS = [
  { id: "faster", icon: ZapIcon },
  { id: "balanced", icon: GaugeIcon },
  { id: "smaller", icon: Minimize2Icon },
] as const;

export function CompressionSettings({
  form,
  showExtensionFilters = true,
}: {
  form: PolicyForm;
  showExtensionFilters?: boolean;
}) {
  const { t } = useAppTranslation("policy.compression");

  const algorithm = useStore(
    form.store,
    (state) => state.values.compression.algorithm,
  );
  const isDisabled = !algorithm || algorithm === "none";
  const hasErrors = useStore(form.store, (state) =>
    Object.entries(state.fieldMeta).some(
      ([name, meta]) =>
        name.startsWith("compression.") && !!meta?.errors.length,
    ),
  );

  return (
    <SettingsCategory
      id="compression"
      title={t("title")}
      description={t("description")}
    >
      <div className="divide-y">
        <form.AppField name="compression.algorithm">
          {() => (
            <PolicyField>
              <AlgorithmSelector />
            </PolicyField>
          )}
        </form.AppField>
        {(!isDisabled || hasErrors) && (
          <>
            <form.AppField name="compression.minFileSize">
              {(field) => (
                <PolicyField>
                  <field.Filesize
                    className="ph-no-capture ph-mask"
                    min={0}
                    step="any"
                    label={{
                      title: t("minFileSize.label"),
                      description: t("minFileSize.description"),
                      innerClassName: "flex-wrap gap-3",
                    }}
                  />
                </PolicyField>
              )}
            </form.AppField>
            <form.AppField name="compression.maxFileSize">
              {(field) => (
                <PolicyField>
                  <field.Filesize
                    className="ph-no-capture ph-mask"
                    min={0}
                    step="any"
                    label={{
                      title: t("maxFileSize.label"),
                      description: t("maxFileSize.description"),
                      innerClassName: "flex-wrap gap-3",
                    }}
                  />
                </PolicyField>
              )}
            </form.AppField>
            {showExtensionFilters ? (
              <>
                <form.AppField name="compression.extensionAllowlist">
                  {() => (
                    <PolicyField>
                      <ExtensionListEditor
                        form={form}
                        fieldName="compression.extensionAllowlist"
                        label={t("extensionAllowlist.label")}
                        description={t("extensionAllowlist.description")}
                        addLabel={t("extensionAllowlist.add")}
                        placeholder={t("extensionAllowlist.placeholder")}
                      />
                    </PolicyField>
                  )}
                </form.AppField>
                <form.AppField name="compression.extensionDenylist">
                  {() => (
                    <PolicyField>
                      <ExtensionListEditor
                        form={form}
                        fieldName="compression.extensionDenylist"
                        label={t("extensionDenylist.label")}
                        description={t("extensionDenylist.description")}
                        addLabel={t("extensionDenylist.add")}
                        placeholder={t("extensionDenylist.placeholder")}
                      />
                    </PolicyField>
                  )}
                </form.AppField>
              </>
            ) : null}
          </>
        )}
      </div>
    </SettingsCategory>
  );
}

type TabId = "off" | "recommended" | "other";

function getTabFromAlgorithm(algorithm: string): TabId {
  if (!algorithm || algorithm === "none") return "off";
  if (algorithm in PRESET_MAP) return "recommended";
  return "other";
}

function AlgorithmSelector() {
  const { t } = useAppTranslation("policy.compression");
  const field = useFieldContext<string>();
  const disabledContext = useContext(FormDisabledContext);
  const value = useStore(field.store, (state) => state.value);

  const activeTab = useMemo(() => getTabFromAlgorithm(value), [value]);

  const activePreset = PRESET_MAP[value as keyof typeof PRESET_MAP] ?? null;

  const algorithms = useMemo(() => {
    return COMPRESSION_ALGORITHMS.map((alg) => ({
      value: alg,
      label: t(`algorithm.items.${alg}`),
    }));
  }, [t]);

  return (
    <DynamicField
      title={t("algorithm.label")}
      description={t("algorithm.description")}
      errors={field.state.meta.errors}
      name={field.name}
    >
      <Tabs
        className="flex flex-col"
        value={activeTab}
        onValueChange={(tab) => {
          const tabId = tab as TabId;

          if (tabId === "off") {
            field.setValue("none");
          } else if (tabId === "recommended") {
            field.setValue(ALGORITHM_MAP.balanced);
          } else if (tabId === "other") {
            field.setValue("pgzip-best-speed");
          }
        }}
      >
        <TabsList className="h-10 w-full" aria-label={t("algorithm.label")}>
          <TabsTrigger value="off" disabled={disabledContext}>
            {t("algorithm.tabs.off")}
          </TabsTrigger>
          <TabsTrigger value="recommended" disabled={disabledContext}>
            {t("algorithm.tabs.recommended")}
          </TabsTrigger>
          <TabsTrigger value="other" disabled={disabledContext}>
            {t("algorithm.tabs.other")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="recommended">
          <div className="grid grid-cols-3 gap-2">
            {PRESET_CARDS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={activePreset === preset.id}
                disabled={disabledContext}
                onClick={() => {
                  field.setValue(ALGORITHM_MAP[preset.id]);
                }}
                className={cn(
                  "focus-visible:ring-ring flex flex-col items-center gap-1 rounded-lg border px-1.5 py-3 text-center transition-colors outline-none focus-visible:ring-2",
                  activePreset === preset.id
                    ? "border-primary/50 bg-accent text-accent-foreground"
                    : "border-border hover:bg-muted",
                  disabledContext && "cursor-not-allowed opacity-50",
                )}
              >
                <preset.icon className="mb-1 size-4" />
                <span className="text-sm font-semibold">
                  {t(`algorithm.presets.${preset.id}`)}
                </span>
                <span className="text-muted-foreground text-xs">
                  {t(`algorithm.items.${ALGORITHM_MAP[preset.id]}`)}
                </span>
              </button>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="other">
          <SelectRoot
            onValueChange={(val) => val && field.setValue(val)}
            value={value}
            disabled={disabledContext}
            items={algorithms}
          >
            <SelectTrigger
              className="ph-no-capture ph-mask"
              aria-label={t("algorithm.label")}
            >
              <SelectValue placeholder={t("algorithm.placeholder")} />
            </SelectTrigger>
            <SelectContent className="ph-no-capture ph-mask max-h-64">
              {algorithms.map((alg) => (
                <SelectItem
                  key={alg.value}
                  value={alg.value}
                  className="ph-no-capture"
                >
                  {alg.label}
                </SelectItem>
              ))}
            </SelectContent>
          </SelectRoot>
        </TabsContent>
      </Tabs>
    </DynamicField>
  );
}

type ExtensionListEditorProps = {
  form: PolicyForm;
  fieldName: "compression.extensionAllowlist" | "compression.extensionDenylist";
  label: string;
  description: string;
  addLabel: string;
  placeholder: string;
};

function ExtensionListEditor({
  form,
  fieldName,
  label,
  description,
  addLabel,
  placeholder,
}: ExtensionListEditorProps) {
  const { t } = useAppTranslation("policy.compression");
  const field = useFieldContext<string[] | undefined>();
  const disabledContext = useContext(FormDisabledContext);
  const value = useStore(field.store, (state) => state.value);

  return (
    <DynamicField
      title={label}
      description={description}
      innerClassName={
        value?.length
          ? undefined
          : "flex-row flex-wrap items-center justify-between gap-2"
      }
    >
      {value && value.length > 0 ? (
        <div className="mb-1 mt-1 flex flex-col gap-2">
          {value.map((_, index) => (
            <form.Field key={index} name={`${fieldName}[${index}]`}>
              {(subField) => (
                <div className="flex w-full items-start justify-between gap-2">
                  <PolicyListInput
                    className="h-10"
                    error={
                      subField.state.meta.errors.length
                        ? t("invalidExtension")
                        : undefined
                    }
                    aria-label={label}
                    value={subField.state.value as string}
                    onChange={(e) => subField.handleChange(e.target.value)}
                    placeholder={placeholder}
                    disabled={disabledContext}
                  />
                  <Button
                    variant="ghost"
                    type="button"
                    size="icon-sm"
                    aria-label={t("removeExtension")}
                    title={t("removeExtension")}
                    className="ph-no-capture text-muted-foreground hover:text-destructive mt-1"
                    disabled={disabledContext}
                    onClick={() => {
                      field.removeValue(index);
                    }}
                  >
                    <TrashIcon />
                  </Button>
                </div>
              )}
            </form.Field>
          ))}
        </div>
      ) : null}
      <Button
        variant="secondary"
        type="button"
        size="sm"
        className="mt-1 w-fit"
        disabled={disabledContext}
        onClick={(event) => {
          field.pushValue("");
          focusNewPolicyItem(event.currentTarget);
        }}
      >
        <PlusIcon />
        {addLabel}
      </Button>
    </DynamicField>
  );
}
