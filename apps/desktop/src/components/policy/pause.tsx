import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { SourceType } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import { PolicyContext } from "@desktop/components/policy/context";
import { SourceCard } from "@desktop/components/sources/card";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import {
  isPolicyTargetEqual,
  type PolicyTarget,
  policyTargetToKopiaParams,
} from "@desktop/lib/policy-target";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRightIcon,
  CirclePauseIcon,
  PauseIcon,
  PlayIcon,
} from "lucide-react";
import { useContext, useRef, useState } from "react";
import { toast } from "sonner";

type ActiveTarget = Exclude<PolicyTarget, { kind: "DRAFT_SOURCE" }>;
type PauseProps = { target: ActiveTarget; sourceType?: SourceType };

const scopeArtwork = {
  GLOBAL: "safe",
  HOST: "devices",
  USER: "team",
} as const;

function PauseHeading({ target, sourceType }: PauseProps) {
  const { t } = useAppTranslation("policy.pause");
  const { data: vault } = useVault();
  const { policy } = useContext(PolicyContext);
  const source = policy?.defined;
  const name =
    target.kind === "GLOBAL"
      ? vault?.name
      : target.kind === "HOST"
        ? target.hostName
        : target.kind === "USER"
          ? target.userName
          : source?.name ||
            target.path.split(/[\\/]/).filter(Boolean).at(-1) ||
            target.path;

  return (
    <DialogHeader className="min-w-0 items-center text-center">
      {target.kind === "SOURCE" ? (
        <SourceCard
          className="mb-2"
          size={4}
          emoji={source?.emoji}
          type={sourceType}
        />
      ) : (
        <Artwork
          name={scopeArtwork[target.kind]}
          className="mb-1 size-20 compact:size-16"
        />
      )}
      <DialogTitle className="max-w-full text-balance text-[22px] leading-tight tracking-tight wrap-anywhere">
        {name ? (
          <span className="ph-mask">{t(`scope.${target.kind}`, { name })}</span>
        ) : (
          t("vault")
        )}
      </DialogTitle>
      {target.kind === "SOURCE" && (
        <p className="text-muted-foreground max-w-full text-[13px] leading-5 wrap-anywhere select-text">
          <span className="ph-mask">
            {t("profile", { user: target.userName, device: target.hostName })}
          </span>
          <span className="ph-mask block">{target.path}</span>
        </p>
      )}
      <DialogDescription className="mt-1 text-balance leading-relaxed">
        {target.kind === "USER" ? (
          <span className="ph-mask">
            {t("description.USER", { device: target.hostName })}
          </span>
        ) : (
          t(`description.${target.kind}`)
        )}{" "}
        {t("restores")}
      </DialogDescription>
    </DialogHeader>
  );
}

export function PolicyPauseAction({ target, sourceType }: PauseProps) {
  const { t } = useAppTranslation("policy.pause");
  const { vaultId } = useVaultId();
  const { queryKeys } = useQueryKey();
  const client = useQueryClient();
  const { policy } = useContext(PolicyContext);
  const { localHostName } = useLocalProfile();
  const [confirming, setConfirming] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const inherited =
    policy?.pauseOrigin && !isPolicyTargetEqual(target, policy.pauseOrigin);
  const remote = target.kind === "GLOBAL" || target.hostName !== localHostName;
  const update = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (paused: boolean) => {
      if (!vaultId) throw new Error("Missing vault");
      await vaultApi(vaultId).put(
        "/api/v1/policy/pause",
        { paused },
        {
          params: policyTargetToKopiaParams(target),
        },
      );
    },
    onSettled: async (_, error, paused) => {
      await invalidateVaultSources(client, queryKeys, vaultId, {
        policies: true,
      });
      if (error) {
        if (!paused) toast.error(t("error"));
        return;
      }
      setConfirming(false);
      if (remote) toast.info(t("sync"));
    },
  });

  if (policy?.pausedHere) {
    return (
      <Button
        type="button"
        className="shrink-0"
        variant="secondary"
        size="sm"
        loading={update.isPending}
        onClick={() => update.mutate(false)}
      >
        <PlayIcon />
        {t(inherited ? "remove" : "resume")}
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        className="shrink-0"
        variant="secondary"
        size="sm"
        disabled={update.isPending}
        onClick={() => {
          update.reset();
          setConfirming(true);
        }}
      >
        <PauseIcon />
        {t(inherited ? "pauseHere" : "pause")}
      </Button>
      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!update.isPending) setConfirming(open);
        }}
      >
        <DialogContent
          className="w-116 max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-7 compact:gap-4 compact:p-6"
          initialFocus={cancel}
          showCloseButton={!update.isPending}
        >
          <PauseHeading target={target} sourceType={sourceType} />
          {inherited && (
            <p className="text-muted-foreground text-center text-balance text-[13px] leading-5">
              {t("independent")}
            </p>
          )}
          {remote && (
            <p className="text-muted-foreground text-center text-balance text-[13px] leading-5">
              {t("sync")}
            </p>
          )}
          {update.isError && (
            <p role="alert" className="text-destructive text-sm">
              {t("error")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              ref={cancel}
              variant="secondary"
              className="flex-1"
              disabled={update.isPending}
              onClick={() => setConfirming(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              className="flex-1"
              loading={update.isPending}
              onClick={() => update.mutate(true)}
            >
              <PauseIcon />
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PolicyPauseNotice({
  onSelectTarget,
  dirty,
}: {
  onSelectTarget: (target: PolicyTarget) => void;
  dirty: boolean;
}) {
  const { t } = useAppTranslation("policy.pause");
  const { policy, target } = useContext(PolicyContext);
  const origin = policy?.pauseOrigin;
  if (!origin || !target || target.kind === "DRAFT_SOURCE") return null;
  const inherited = !isPolicyTargetEqual(target, origin);
  return (
    <div
      role="status"
      className="bg-muted/50 flex items-center gap-3 px-5 py-3 compact:px-4 compact:py-2.5"
    >
      <CirclePauseIcon
        aria-hidden="true"
        className="text-muted-foreground size-5 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t("paused")}</p>
        <p className="text-muted-foreground mt-0.5 text-[13px] leading-5 wrap-anywhere">
          {!inherited ? (
            t("restores")
          ) : origin.kind === "HOST" || origin.kind === "USER" ? (
            <span className="ph-mask">
              {origin.kind === "HOST"
                ? t("inherited.HOST", { device: origin.hostName })
                : t("inherited.USER", {
                    user: origin.userName,
                    device: origin.hostName,
                  })}
            </span>
          ) : (
            t("inherited.GLOBAL")
          )}
        </p>
      </div>
      {inherited && !dirty && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={() => onSelectTarget(origin)}
        >
          {t("view")}
          <ChevronRightIcon />
        </Button>
      )}
    </div>
  );
}
