import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Loader } from "@blinkdisk/ui/loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { cn } from "@blinkdisk/utils/class";
import { SettingsPanel, SettingsRow } from "@desktop/components/settings";
import { MaintenanceCycleRow } from "@desktop/components/vaults/settings/maintenance-cycle";
import {
  useChangeMaintenance,
  useVaultMaintenance,
} from "@desktop/hooks/queries/core/use-vault-maintenance";
import { formatRelativeTime } from "@desktop/hooks/use-relative-time";
import {
  type MaintenanceChange,
  type MaintenanceStatus,
  maintenanceErrorKey,
} from "@desktop/lib/maintenance";
import { useSearch } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  CircleAlertIcon,
  LoaderCircleIcon,
  MonitorIcon,
  PlayIcon,
  RefreshCwIcon,
  ServerIcon,
  SlidersHorizontalIcon,
  WandSparklesIcon,
} from "lucide-react";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

function computerName(profile: string) {
  const at = profile.lastIndexOf("@");
  if (at < 1 || at === profile.length - 1) return profile;
  return `${profile.slice(at + 1)} (${profile.slice(0, at)})`;
}

function isOldProfile(data: MaintenanceStatus) {
  return data.legacy && /^prf_[^@]+@dev_/.test(data.owner);
}

export function VaultMaintenanceSettings() {
  const { t } = useAppTranslation("settings.vault.maintenance");
  const { maintenance } = useSearch({ from: "/$accountId/$vaultId/settings" });
  const [open, setOpen] = useState(!!maintenance);
  const panel = useRef<HTMLElement>(null);
  const id = useId();

  useEffect(() => {
    if (maintenance) {
      setOpen(true);
    }
  }, [maintenance]);

  return (
    <section ref={panel} className="scroll-mt-6">
      <SettingsPanel>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="hover:bg-foreground/3 focus-visible:ring-ring flex w-full items-center gap-3 px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset compact:py-3"
        >
          <SlidersHorizontalIcon className="text-muted-foreground size-4" />
          <span className="text-sm font-medium">{t("advanced")}</span>
          <ChevronDownIcon
            className={cn(
              "text-muted-foreground ml-auto size-4 transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
        <div id={id} hidden={!open}>
          {open && <MaintenancePanel panel={panel} />}
        </div>
      </SettingsPanel>
    </section>
  );
}

function MaintenancePanel({
  panel,
}: {
  panel: React.RefObject<HTMLElement | null>;
}) {
  const { t } = useAppTranslation("settings.vault.maintenance");
  const { data, isError, isFetching, refetch } = useVaultMaintenance(true);
  const mutation = useChangeMaintenance();
  const disabled = useContext(FormDisabledContext);
  const ready = !!data || isError;
  useEffect(() => {
    if (ready) panel.current?.scrollIntoView?.({ block: "nearest" });
  }, [ready, panel]);

  if (!data || isError)
    return (
      <SettingsRow fullWidth className="border-t">
        {isError ? (
          <div className="flex items-center justify-between gap-4 text-sm">
            {t("unavailable")}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => refetch()}
              loading={isFetching}
            >
              <RefreshCwIcon />
              {t("retry")}
            </Button>
          </div>
        ) : (
          <Loader small className="my-3" />
        )}
      </SettingsRow>
    );

  const reason =
    data.issue ??
    (data.recover
      ? "interrupted"
      : data.busy
        ? "busy"
        : data.failed
          ? "failed"
          : data.attention
            ? "overdue"
            : null);
  const unavailable =
    disabled ||
    mutation.isPending ||
    data.running ||
    (data.busy && !data.recover) ||
    data.issue === "cloudUpdate";
  const remote = data.mode !== "external" && !data.thisComputer;
  const runPending = mutation.isPending && mutation.variables === "run";
  const change = (input: MaintenanceChange | "run", done?: () => void) => {
    mutation.mutate(
      input === "run" ? input : { revision: data.revision, ...input },
      {
        onSuccess: done,
        onError: (error) =>
          toast.error(t(`issues.${maintenanceErrorKey(error)}`)),
      },
    );
  };

  return (
    <>
      <SettingsRow
        className="border-t compact:py-3"
        title={<span className="font-semibold">{t("title")}</span>}
        description={t("description")}
      >
        {data.mode !== "external" &&
          data.issue !== "cloudUpdate" &&
          (data.running || runPending ? (
            <span
              role="status"
              className="text-muted-foreground flex items-center gap-2 text-[13px]"
            >
              <LoaderCircleIcon className="size-4 animate-spin" />
              {t("running")}
            </span>
          ) : remote ? (
            <span className="text-muted-foreground ph-mask max-w-56 text-[13px] break-words md:text-right">
              {data.owner &&
                !isOldProfile(data) &&
                t("runOn", { computer: computerName(data.owner) })}
            </span>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              aria-label={t("runLabel")}
              title={t("runLabel")}
              disabled={unavailable || data.busy}
              onClick={() => change("run")}
            >
              <PlayIcon />
              {t(data.full.enabled ? "run" : "runLabel")}
            </Button>
          ))}
      </SettingsRow>
      {reason && !data.running && (
        <div
          className="flex items-start gap-2.5 border-b bg-amber-500/5 px-5 py-3 text-[13px] leading-5 text-amber-700 dark:text-amber-400"
          role="status"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
          {t(`issues.${reason}`)}
        </div>
      )}
      <ComputerChoice
        key={data.revision}
        data={data}
        busy={unavailable}
        pending={mutation.isPending}
        onChange={change}
      />
      {data.mode !== "external" &&
        (["quick", "full"] as const).map((kind) => (
          <MaintenanceCycleRow
            key={kind + data.revision}
            kind={kind}
            status={data}
            disabled={unavailable || data.busy}
            pending={mutation.isPending}
            onSave={(cycle, done) => change({ [kind]: cycle }, done)}
          />
        ))}
    </>
  );
}

type ComputerProps = {
  data: MaintenanceStatus;
  busy: boolean;
  pending: boolean;
  onChange: (input: MaintenanceChange, done: () => void) => void;
};

function ComputerChoice({ data, busy, pending, onChange }: ComputerProps) {
  const { t, language } = useAppTranslation("settings.vault.maintenance");
  const [change, setChange] = useState<MaintenanceChange | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const confirmId = useId();
  const external = data.mode === "external";
  const owner = data.thisComputer
    ? t("thisComputer")
    : computerName(data.owner) || t("unassigned");
  const selected = data.mode === "manual" ? data.ownerId : data.mode;
  const target = data.devices.find((device) => device.id === change?.deviceId);
  const local = target?.id === data.localId;
  const confirmStop =
    !!change &&
    change.mode !== "external" &&
    (external ||
      !!change.recover ||
      (!data.thisComputer && !!target && target.id !== data.ownerId));
  const guided =
    data.issue !== "cloudUpdate" &&
    (!!data.recover ||
      (!data.thisComputer && (data.attention || data.legacy || external)));
  const close = () => {
    setChange(null);
    setConfirmed(false);
  };
  const choose = (value: string | null) => {
    if (!value || selected === value) return;
    if (value === "automatic" || value === "external")
      setChange({ mode: value });
    else setChange({ mode: "manual", deviceId: value });
  };
  const requiresHelp = !data.coordinated;
  function automaticHint() {
    if (!data.full.enabled && !data.quick.enabled) return t("schedulesOff");
    if (data.legacy) return t("legacyHint");
    if (requiresHelp) return t("guidedHint");
    if (
      data.overdue &&
      !data.eligible &&
      !data.thisComputer &&
      !data.issue &&
      !data.failed
    )
      return t("firstBackup");
    return t(data.full.enabled ? "automaticHint" : "quickOnlyHint");
  }

  function computerDescription() {
    if (external)
      return data.owner
        ? t("externalOwner", { computer: computerName(data.owner) })
        : t("externalHint");
    if (data.mode === "manual")
      return data.thisComputer
        ? t("manualHint")
        : t("pinnedHint", { computer: owner });
    if (isOldProfile(data)) return t("oldProfile");
    const assignment = data.thisComputer
      ? t("localOwner")
      : data.owner
        ? t("autoComputer", { computer: owner })
        : t("unassigned");
    return data.issue === "cloudUpdate"
      ? assignment
      : [assignment, automaticHint()].join(" ");
  }

  function confirmationText() {
    if (change?.recover) return t("recoverText");
    if (change?.mode === "external") return t("externalText");
    if (!target) return t(requiresHelp ? "guidedHint" : "switchText");
    if (change?.mode !== "automatic") return t("moveText");
    return t(requiresHelp && !data.legacy ? "guidedMove" : "automaticMove");
  }

  return (
    <SettingsRow fullWidth className="compact:py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-52 flex-1">
          <p className="text-sm font-medium">{t("computer")}</p>
          <p className="text-muted-foreground ph-mask mt-1 max-w-md text-[13px] leading-5 break-words">
            {computerDescription()}
          </p>
        </div>
        <Select
          value={selected}
          disabled={busy || data.busy}
          onValueChange={choose}
        >
          <SelectTrigger aria-label={t("computer")} className="h-9 w-[232px]">
            {external ? (
              <ServerIcon />
            ) : data.mode === "automatic" ? (
              <WandSparklesIcon />
            ) : (
              <MonitorIcon />
            )}
            <SelectValue className="ph-mask min-w-0">
              <span className="truncate">
                {data.mode === "manual" ? owner : t(data.mode)}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="end"
            alignItemWithTrigger={false}
            className="w-72 max-w-[85vw]"
          >
            <SelectItem value="automatic" label={t("automatic")}>
              <WandSparklesIcon className="mt-0.5 shrink-0" />
              <span className="flex flex-col">
                <span>{t("automatic")}</span>
                <span className="text-muted-foreground text-xs">
                  {t(requiresHelp ? "guidedOption" : "autoOption")}
                </span>
              </span>
            </SelectItem>
            <div className="text-muted-foreground mt-1 border-t px-2 pt-2 pb-1 text-xs font-medium">
              {t("fixed")}
            </div>
            {data.devices.map((device) => {
              const isLocal = device.id === data.localId;
              return (
                <SelectItem
                  key={device.id}
                  value={device.id}
                  label={
                    isLocal ? t("thisComputer") : computerName(device.profile)
                  }
                >
                  <MonitorIcon className="mt-0.5 shrink-0" />
                  <span className="ph-mask flex max-w-[203px] flex-col">
                    <span className="truncate" title={device.profile}>
                      {isLocal
                        ? t("thisComputer")
                        : computerName(device.profile)}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      {isLocal
                        ? device.profile
                        : t("lastSeen", {
                            time: formatRelativeTime(device.lastSeen, language),
                          })}
                    </span>
                  </span>
                </SelectItem>
              );
            })}
            {(data.imported || external) && (
              <SelectItem
                value="external"
                className="mt-1 border-t"
                label={t("external")}
              >
                <ServerIcon className="mt-0.5" />
                <span className="flex flex-col">
                  <span>{t("external")}</span>
                  <span className="text-muted-foreground text-xs">
                    {t("keepKopia")}
                  </span>
                </span>
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      {guided && (
        <Button
          className="mt-3"
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() =>
            setChange({
              mode:
                data.mode === "automatic" && data.eligible
                  ? "automatic"
                  : "manual",
              deviceId: data.localId,
              recover: data.recover,
            })
          }
        >
          <MonitorIcon />
          {t(data.recover ? "recoverAction" : "takeOver")}
        </Button>
      )}
      <Dialog
        open={change !== null}
        onOpenChange={(open) => {
          if (!open && !pending) close();
        }}
      >
        <DialogContent className="w-[460px] gap-5" showCloseButton={!pending}>
          <DialogHeader className="pr-5">
            <DialogTitle className="ph-mask leading-6 break-words">
              {local
                ? t("localTitle")
                : target
                  ? t("moveTitle", { computer: computerName(target.profile) })
                  : t(
                      change?.mode === "external"
                        ? "externalTitle"
                        : "switchTitle",
                    )}
            </DialogTitle>
            <DialogDescription className="leading-5">
              {confirmationText()}
            </DialogDescription>
          </DialogHeader>
          {confirmStop && (
            <label
              htmlFor={confirmId}
              className="flex items-start gap-3 text-sm leading-5"
            >
              <Checkbox
                id={confirmId}
                checked={confirmed}
                onCheckedChange={setConfirmed}
                disabled={pending}
                className="mt-0.5"
              />
              {t(external ? "stopKopia" : "acknowledge")}
            </label>
          )}
          <DialogFooter>
            <Button variant="secondary" disabled={pending} onClick={close}>
              {t("cancel")}
            </Button>
            <Button
              disabled={busy || !change || (confirmStop && !confirmed)}
              loading={pending}
              onClick={() => {
                if (change) onChange({ ...change, confirm: true }, close);
              }}
            >
              {t(local ? "change" : "confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsRow>
  );
}
