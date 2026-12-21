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
  maintenanceNotice,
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
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  WandSparklesIcon,
} from "lucide-react";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

function isOldProfile(profile: string) {
  return /^prf_[^@]+@dev_/.test(profile);
}

function computerName(profile: string, previous: string) {
  if (isOldProfile(profile)) return previous;
  const at = profile.lastIndexOf("@");
  if (at < 1 || at === profile.length - 1) return profile;
  return `${profile.slice(at + 1)} (${profile.slice(0, at)})`;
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
  const mutation = useChangeMaintenance((error) =>
    toast.error(t(`issues.${maintenanceErrorKey(error, data?.mode)}`)),
  );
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

  const reason = maintenanceNotice(data);
  const unavailable =
    disabled ||
    mutation.isPending ||
    mutation.checking ||
    mutation.verifying ||
    data.running ||
    (data.busy && !data.recover) ||
    data.issue === "cloudUpdate" ||
    data.issue === "profile";
  const verifyOnly = data.issue === "index" && !data.conflict && !data.recover;
  const blockEdits = unavailable || data.busy || data.conflict || verifyOnly;
  const remote = data.mode !== "external" && !data.thisComputer;
  const runPending = mutation.isPending && mutation.variables === "run";
  const checking = mutation.checking || mutation.verifying;
  const localProfile = data.devices.find(
    (device) => device.id === data.localId,
  )?.profile;
  const change = (input: MaintenanceChange | "run", done?: () => void) => {
    mutation.mutate(
      input === "run" ? input : { revision: data.revision, ...input },
      { onSuccess: done },
    );
  };

  return (
    <>
      <SettingsRow
        className="border-t compact:py-3"
        title={<span className="font-semibold">{t("title")}</span>}
        description={t("description")}
      >
        {checking ? (
          <span
            role="status"
            className="text-muted-foreground flex items-center gap-2 text-[13px]"
          >
            <LoaderCircleIcon className="size-4 animate-spin" />
            {t(mutation.verifying ? "verifying" : "checking")}
          </span>
        ) : verifyOnly ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={unavailable}
            onClick={() =>
              mutation.mutate("verify", {
                onSuccess: () => toast.success(t("verified")),
              })
            }
          >
            <ShieldCheckIcon />
            {t("verify")}
          </Button>
        ) : (
          data.mode !== "external" &&
          !data.conflict &&
          data.issue !== "profile" &&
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
                data.owner !== localProfile &&
                !isOldProfile(data.owner) &&
                t("runOn", {
                  computer: computerName(data.owner, t("previousComputer")),
                })}
            </span>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              aria-label={t("runLabel")}
              title={t("runLabel")}
              disabled={blockEdits}
              onClick={() => change("run")}
            >
              <PlayIcon />
              {t(data.full.enabled ? "run" : "runLabel")}
            </Button>
          ))
        )}
      </SettingsRow>
      {reason && !data.running && !checking && (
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
        localProfile={localProfile}
        busy={unavailable || verifyOnly}
        pending={mutation.isPending}
        onChange={change}
      />
      {data.mode !== "external" &&
        (["quick", "full"] as const).map((kind) => (
          <MaintenanceCycleRow
            key={kind + data.revision}
            kind={kind}
            status={data}
            disabled={!!blockEdits}
            pending={mutation.isPending}
            onSave={(cycle, done) => change({ [kind]: cycle }, done)}
          />
        ))}
    </>
  );
}

type ComputerProps = {
  data: MaintenanceStatus;
  localProfile?: string;
  busy: boolean;
  pending: boolean;
  onChange: (input: MaintenanceChange, done: () => void) => void;
};

function ComputerChoice({
  data,
  localProfile,
  busy,
  pending,
  onChange,
}: ComputerProps) {
  const { t, language } = useAppTranslation("settings.vault.maintenance");
  const [change, setChange] = useState<MaintenanceChange | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const confirmId = useId();
  const external = data.mode === "external";
  const legacyLocal = data.legacy && data.owner === localProfile;
  const previousInstallation =
    !!data.ownerId &&
    data.ownerId !== data.localId &&
    data.owner === localProfile;
  const name = (profile: string) =>
    profile === localProfile && !external && data.localId
      ? t("previousInstallation")
      : computerName(profile, t("previousComputer"));
  const owner = data.thisComputer
    ? t("thisComputer")
    : name(data.owner) || t("unassigned");
  const selected = data.mode === "manual" ? data.ownerId : data.mode;
  const target = data.devices.find((device) => device.id === change?.deviceId);
  const local = target?.id === data.localId;
  const confirmStop =
    !!change &&
    change.mode !== "external" &&
    (external ||
      !!change.recover ||
      !!change.resolve ||
      (!data.thisComputer && !!target && target.id !== data.ownerId));
  const guided =
    data.issue !== "cloudUpdate" &&
    data.issue !== "profile" &&
    (!!data.conflict ||
      !!data.recover ||
      (!data.thisComputer &&
        data.issue !== "index" &&
        (!legacyLocal || !!data.issue) &&
        (data.attention || data.legacy || external)));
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
    if (data.issue === "profile") return t("profileHint");
    if (data.conflict) return t("conflictHint");
    if (external)
      return data.owner
        ? t("externalOwner", { computer: owner })
        : t("externalHint");
    if (previousInstallation)
      return data.mode === "manual"
        ? t("previousFixed")
        : [t("previousOwner"), automaticHint()].join(" ");
    if (data.mode === "manual")
      return data.thisComputer
        ? t("manualHint")
        : t("pinnedHint", { computer: owner });
    if (legacyLocal) return t(data.thisComputer ? "localOwner" : "legacyLocal");
    if (!data.thisComputer && isOldProfile(data.owner)) return t("oldProfile");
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
    if (change?.recover || change?.resolve) {
      return [
        change.recover && t("recoverText"),
        change.resolve && t("resolveText"),
        change.mode === "manual"
          ? t("moveText")
          : t(requiresHelp ? "guidedMove" : "automaticMove"),
      ]
        .filter(Boolean)
        .join(" ");
    }
    if (change?.mode === "external") return t("externalText");
    if (!target) return t(requiresHelp ? "guidedHint" : "switchText");
    if (change?.mode !== "automatic") return t("moveText");
    if (data.legacy) return t("legacyMove");
    return t(requiresHelp ? "guidedMove" : "automaticMove");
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
          disabled={busy || data.busy || data.conflict}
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
              const label = isLocal ? t("thisComputer") : name(device.profile);
              return (
                <SelectItem key={device.id} value={device.id} label={label}>
                  <MonitorIcon className="mt-0.5 shrink-0" />
                  <span className="ph-mask flex max-w-[203px] flex-col">
                    <span className="truncate" title={label}>
                      {label}
                    </span>
                    {(!isLocal || !isOldProfile(device.profile)) && (
                      <span className="text-muted-foreground truncate text-xs">
                        {isLocal
                          ? computerName(device.profile, t("thisComputer"))
                          : t("lastSeen", {
                              time: formatRelativeTime(
                                device.lastSeen,
                                language,
                              ),
                            })}
                      </span>
                    )}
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
                !data.conflict && data.mode === "automatic" && data.eligible
                  ? "automatic"
                  : "manual",
              deviceId: data.localId,
              recover: data.recover,
              ...(data.conflict ? { resolve: true } : {}),
            })
          }
        >
          <MonitorIcon />
          {t(
            data.conflict
              ? "resolveAction"
              : data.recover
                ? "recoverAction"
                : "takeOver",
          )}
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
                  ? t("moveTitle", { computer: name(target.profile) })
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
              {t(
                change?.resolve
                  ? "stopAll"
                  : external
                    ? "stopKopia"
                    : "acknowledge",
              )}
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
                if (!change) return;
                onChange({ ...change, confirm: true }, close);
                if (change.deviceId) close();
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
