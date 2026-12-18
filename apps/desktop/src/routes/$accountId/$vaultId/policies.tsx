import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZPolicyType } from "@blinkdisk/schemas/policy";
import { isFileLikeSource } from "@blinkdisk/schemas/source";
import { Badge } from "@blinkdisk/ui/badge";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@blinkdisk/ui/tabs";
import { cn } from "@blinkdisk/utils/class";
import { ExceedingAlert } from "@desktop/components/dialogs/create-source/exceeding-alert";
import { SettingsCategorySkeleton } from "@desktop/components/policy/category";
import { CompressionSettings } from "@desktop/components/policy/compression";
import { PolicyContextProvider } from "@desktop/components/policy/context";
import { FilesSettings } from "@desktop/components/policy/files";
import { focusFormError } from "@desktop/components/policy/form-focus";
import { RetentionSettings } from "@desktop/components/policy/retention";
import { ScheduleSettings } from "@desktop/components/policy/schedule";
import {
  activeSubLink,
  navLinkColors,
} from "@desktop/components/sidebar/navigation";
import { SourceCard } from "@desktop/components/sources/card";
import { SourceGeneralSettings } from "@desktop/components/sources/general-settings";
import {
  type PolicyForm,
  usePolicyForm,
} from "@desktop/hooks/forms/use-policy-form";
import { useActivateSourceDraftPolicy } from "@desktop/hooks/mutations/core/use-activate-source-draft-policy";
import { useDeletePolicy } from "@desktop/hooks/mutations/core/use-delete-policy";
import { usePolicyTree } from "@desktop/hooks/queries/core/use-policy-tree";
import {
  type CoreSourceItem,
  useSourceList,
} from "@desktop/hooks/queries/core/use-source-list";
import { useCreateSourceDialog } from "@desktop/hooks/state/use-create-source-dialog";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import {
  isPolicyTargetEqual,
  type PolicySearch,
  type PolicyTarget,
  type PolicyTargetKind,
  type PolicyTreeNode,
  policyTargetFromSearch,
  policyTargetId,
  policyTargetParent,
  policyTargetToSearch,
} from "@desktop/lib/policy-target";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  CirclePauseIcon,
  FileIcon,
  FolderIcon,
  ListChecksIcon,
  MonitorIcon,
  PlusIcon,
  SaveIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  Undo2Icon,
  UserIcon,
  VaultIcon,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";

type PolicyEditorMode = "basic" | "advanced";

const ZPolicySearch = z
  .object({
    kind: z
      .enum([
        "GLOBAL",
        "HOST",
        "USER",
        "SOURCE",
        "DRAFT_SOURCE",
        "FOLDER",
        "DRAFT_FOLDER",
      ])
      .optional(),
    hostName: z.string().optional(),
    userName: z.string().optional(),
    policyPath: z.string().optional(),
  })
  .transform(
    (search): PolicySearch => ({
      ...search,
      kind:
        search.kind === "FOLDER"
          ? "SOURCE"
          : search.kind === "DRAFT_FOLDER"
            ? "DRAFT_SOURCE"
            : search.kind,
    }),
  );

export const Route = createFileRoute("/$accountId/$vaultId/policies")({
  validateSearch: ZPolicySearch,
  component: RouteComponent,
});

function RouteComponent() {
  const { accountId, vaultId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const selectedTarget = useMemo(
    () => policyTargetFromSearch(search),
    [search],
  );

  const selectTarget = (target: PolicyTarget, replace = false) =>
    navigate({
      search: policyTargetToSearch(target),
      replace,
    });

  return (
    <div
      key={JSON.stringify([accountId, vaultId])}
      className="app-page grid min-h-0 flex-1 grid-cols-[clamp(11.5rem,20vw,17rem)_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-x-5 pb-0 xl:gap-x-8"
    >
      <PolicyTreePanel
        selectedTarget={selectedTarget}
        onSelectTarget={selectTarget}
      />
      <PolicyEditor
        target={selectedTarget}
        onSelectTarget={(parent) => selectTarget(parent, true)}
      />
    </div>
  );
}

type PolicyTreePanelProps = {
  selectedTarget: PolicyTarget;
  onSelectTarget: (target: PolicyTarget) => void;
};

function PolicyTreePanel({
  selectedTarget,
  onSelectTarget,
}: PolicyTreePanelProps) {
  const { t } = useAppTranslation("policy.page");
  const { data: tree, isPending, refetch } = usePolicyTree();
  const { localHostName, localUserName } = useLocalProfile();
  const [expansion, setExpansion] = useState<{
    targetId: string;
    ids: Set<string>;
  }>();
  const targetId = policyTargetId(selectedTarget);

  const expandedNodeIds = useMemo(() => {
    if (expansion?.targetId === targetId) return expansion.ids;
    if (!tree) return new Set<string>();

    return getInitialExpandedPolicyTreeNodeIds({
      tree,
      selectedTarget,
      hostName: localHostName || undefined,
      userName: localUserName || undefined,
    });
  }, [tree, selectedTarget, localHostName, localUserName, expansion, targetId]);

  const toggleNode = (nodeId: string) => {
    const ids = new Set(expandedNodeIds);
    if (ids.has(nodeId)) ids.delete(nodeId);
    else ids.add(nodeId);
    setExpansion({ targetId, ids });
  };

  return (
    <aside className="col-start-1 row-start-2 -mr-3 -ml-1.5 min-w-0 overflow-y-auto py-6 pr-1 pl-2.5 [scrollbar-gutter:stable] compact:py-4">
      <section className="grid gap-3 compact:gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight compact:text-base">
            {t("tree.title")}
          </h2>
          <p className="text-muted-foreground mt-1 text-[13px] leading-5 compact:text-xs">
            {t("tree.description")}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          {isPending ? (
            <Skeleton count={8} height="2.25rem" />
          ) : !tree ? (
            <PolicyLoadError retry={refetch} />
          ) : (
            <PolicyTreeItem
              node={tree}
              selectedTarget={selectedTarget}
              expandedNodeIds={expandedNodeIds}
              onToggleNode={toggleNode}
              onSelectTarget={onSelectTarget}
            />
          )}
        </div>
      </section>
    </aside>
  );
}

type PolicyTreeItemProps = {
  node: PolicyTreeNode;
  selectedTarget: PolicyTarget;
  expandedNodeIds: Set<string>;
  onToggleNode: (nodeId: string) => void;
  onSelectTarget: (target: PolicyTarget) => void;
};

function PolicyTreeItem({
  node,
  selectedTarget,
  expandedNodeIds,
  onToggleNode,
  onSelectTarget,
}: PolicyTreeItemProps) {
  const { t } = useAppTranslation("policy.page");
  const Icon = getPolicyTreeItemIcon(node);
  const active = isPolicyTargetEqual(node.target, selectedTarget);
  const hasChildren = node.children.length > 0;
  const collapsible = hasChildren && node.target.kind !== "GLOBAL";
  const expanded = expandedNodeIds.has(node.id);
  const label = node.target.kind === "GLOBAL" ? t("tree.vault") : node.label;

  return (
    <div className="flex min-w-0 flex-col gap-1 compact:gap-0.5">
      <div
        className={cn(
          "flex h-9 w-full min-w-0 items-center rounded-[10px] pr-1 text-[13px] font-medium compact:h-8",
          navLinkColors,
          active && activeSubLink,
        )}
      >
        <button
          type="button"
          aria-current={active ? "true" : undefined}
          title={"path" in node.target ? node.target.path : label}
          onClick={() => onSelectTarget(node.target)}
          className="focus-visible:ring-foreground/55 flex h-full min-w-0 flex-1 items-center gap-2 rounded-[inherit] px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          {node.source ? (
            <SourceCard
              type={node.source.type}
              emoji={node.source.emoji}
              size={1.25}
            />
          ) : (
            <Icon className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={cn(
                "min-w-0 truncate",
                node.target.kind !== "GLOBAL" && "ph-mask",
              )}
            >
              {label}
            </span>
            {node.pausedHere && (
              <span
                title={t("tree.paused")}
                className="text-muted-foreground shrink-0"
              >
                <CirclePauseIcon aria-hidden="true" className="size-3.5" />
                <span className="sr-only">{t("tree.paused")}</span>
              </span>
            )}
            {node.target.kind === "DRAFT_SOURCE" ? (
              <Badge
                variant="outline"
                className="border-foreground/10 bg-foreground/5 shrink-0 px-1.5 text-[11px]"
              >
                {t("draft.badge")}
              </Badge>
            ) : null}
          </span>
        </button>
        {collapsible ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={t(expanded ? "tree.collapse" : "tree.expand", {
              name: label,
            })}
            onClick={() => onToggleNode(node.id)}
            className="hover:bg-foreground/5 focus-visible:ring-foreground/55 flex size-7 shrink-0 items-center justify-center rounded-md text-current transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <ChevronRightIcon
              className={cn(
                "size-4 transition-transform",
                expanded && "rotate-90",
              )}
            />
          </button>
        ) : null}
      </div>
      {hasChildren && (expanded || !collapsible) ? (
        <div className="ml-3 flex min-w-32 flex-col gap-1 compact:gap-0.5 lg:ml-4">
          {node.children.map((child) => (
            <PolicyTreeItem
              key={child.id}
              node={child}
              selectedTarget={selectedTarget}
              expandedNodeIds={expandedNodeIds}
              onToggleNode={onToggleNode}
              onSelectTarget={onSelectTarget}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function getInitialExpandedPolicyTreeNodeIds({
  tree,
  selectedTarget,
  hostName,
  userName,
}: {
  tree: PolicyTreeNode;
  selectedTarget: PolicyTarget;
  hostName?: string;
  userName?: string;
}) {
  if (selectedTarget.kind === "GLOBAL") {
    return new Set(
      [
        tree.id,
        hostName
          ? policyTargetId({
              kind: "HOST",
              hostName,
            })
          : undefined,
        hostName && userName
          ? policyTargetId({
              kind: "USER",
              hostName,
              userName,
            })
          : undefined,
      ].filter(
        (id): id is string => !!id && !!findPolicyTreeNodeById(tree, id),
      ),
    );
  }

  const path = findPolicyTreeTargetPath(tree, selectedTarget);
  const expandedPath =
    selectedTarget.kind === "SOURCE" || selectedTarget.kind === "DRAFT_SOURCE"
      ? path.slice(0, -1)
      : path;

  return new Set(expandedPath.map((node) => node.id));
}

function findPolicyTreeTargetPath(
  node: PolicyTreeNode,
  target: PolicyTarget,
): PolicyTreeNode[] {
  if (isPolicyTargetEqual(node.target, target)) {
    return [node];
  }

  for (const child of node.children) {
    const path = findPolicyTreeTargetPath(child, target);
    if (path.length > 0) {
      return [node, ...path];
    }
  }

  return [];
}

function findPolicyTreeNodeById(
  node: PolicyTreeNode,
  nodeId: string,
): PolicyTreeNode | undefined {
  if (node.id === nodeId) return node;

  for (const child of node.children) {
    const match = findPolicyTreeNodeById(child, nodeId);
    if (match) return match;
  }

  return undefined;
}

function PolicyEditor({
  target,
  onSelectTarget,
}: {
  target: PolicyTarget;
  onSelectTarget: (target: PolicyTarget) => void;
}) {
  return (
    <PolicyContextProvider key={policyTargetId(target)} target={target}>
      {({ policy, loading, refetch }) =>
        policy ? (
          <PolicyEditorForm
            target={target}
            policy={policy.defined}
            onSelectTarget={onSelectTarget}
          />
        ) : loading ? (
          <PolicyEditorLoading target={target} />
        ) : (
          <PolicyLoadError retry={refetch} editor />
        )
      }
    </PolicyContextProvider>
  );
}

function PolicyLoadError({
  retry,
  editor,
}: {
  retry: () => void;
  editor?: boolean;
}) {
  const { t } = useAppTranslation("policy.page.editor");
  return (
    <>
      {editor ? (
        <header className={policyEditorHeaderClassName}>
          <h1 className="page-title">{t("title")}</h1>
        </header>
      ) : null}
      <div className={editor ? policyEditorBodyClassName : undefined}>
        <p role="alert" className="text-muted-foreground text-sm">
          {t("loadError")}
        </p>
        <Button
          type="button"
          className="mt-2 w-fit"
          size="sm"
          variant="secondary"
          onClick={() => retry()}
        >
          {t("retry")}
        </Button>
      </div>
    </>
  );
}

function PolicyEditorForm({
  target,
  policy,
  onSelectTarget,
}: {
  target: PolicyTarget;
  policy: ZPolicyType;
  onSelectTarget: (target: PolicyTarget) => void;
}) {
  const { t } = useAppTranslation("policy.page.editor");
  const formElement = useRef<HTMLFormElement>(null);
  const [storedMode, setMode] = useAppStorage("preferences.mode", "basic");
  const form = usePolicyForm((advanced) => {
    if (advanced) setMode("advanced");
    focusFormError(formElement.current);
  });
  const mode = storedMode ?? "basic";
  const showAdvanced = mode === "advanced";
  const { data: sources } = useSourceList({ unfiltered: true });
  const policySourceType =
    getPolicyTargetSource(target, sources)?.type || policy.initialSourceType;
  const isFileLikePolicy = isFileLikeSource(policySourceType);
  const submitting = useStore(form.store, (state) => state.isSubmitting);

  return (
    <form
      ref={formElement}
      onSubmit={(e) => {
        e.preventDefault();
        const { isDirty, isDefaultValue, isSubmitting } = form.state;
        if (isDirty && !isDefaultValue && !isSubmitting) {
          void settleMutation(form.handleSubmit());
        }
      }}
      onKeyDown={(e) => {
        if (
          (e.ctrlKey || e.metaKey) &&
          !e.shiftKey &&
          e.key.toLowerCase() === "s"
        ) {
          e.preventDefault();
          e.currentTarget
            .querySelector<HTMLButtonElement>('button[type="submit"]:enabled')
            ?.click();
        }
      }}
      className="contents"
    >
      <PolicyEditorHeader
        target={target}
        fileLike={isFileLikePolicy}
        form={form}
        mode={mode}
        onModeChange={setMode}
        onSelectTarget={onSelectTarget}
      />
      <div className={policyEditorBodyClassName} inert={submitting}>
        <form.Subscribe
          selector={(state) => state.submissionAttempts > 0 && !state.isValid}
        >
          {(invalid) =>
            invalid ? (
              <p
                role="alert"
                tabIndex={-1}
                data-form-error
                className="text-destructive text-sm"
              >
                {t("invalid")}
              </p>
            ) : null
          }
        </form.Subscribe>
        {target.kind === "SOURCE" || target.kind === "DRAFT_SOURCE" ? (
          <SourceGeneralSettings
            form={form}
            path={target.path}
            type={policySourceType}
          />
        ) : null}
        <ScheduleSettings
          form={form}
          sourceType={policySourceType}
          showAdvanced={showAdvanced}
          onShowAdvanced={() => setMode("advanced")}
          onSelectTarget={onSelectTarget}
        />
        {isFileLikePolicy ? null : (
          <FilesSettings form={form} showAdvanced={showAdvanced} />
        )}
        {showAdvanced ? (
          <>
            <CompressionSettings
              form={form}
              showExtensionFilters={!isFileLikePolicy}
            />
            <RetentionSettings form={form} />
          </>
        ) : (
          <PolicyAdvancedModeBanner
            onSwitchToAdvanced={() => setMode("advanced")}
          />
        )}
      </div>
    </form>
  );
}

function getPolicyTargetSource(
  target: PolicyTarget,
  sources: CoreSourceItem[] | null | undefined,
) {
  if (target.kind !== "SOURCE") return undefined;

  return sources?.find(
    (source) =>
      source.source.host === target.hostName &&
      source.source.userName === target.userName &&
      source.source.path === target.path,
  );
}

function PolicyAdvancedModeBanner({
  onSwitchToAdvanced,
}: {
  onSwitchToAdvanced: () => void;
}) {
  const { t } = useAppTranslation("policy.page");

  return (
    <button
      type="button"
      className="group text-muted-foreground hover:bg-muted focus-visible:ring-ring -mt-2 flex w-full items-center gap-3 rounded-xl p-3 text-left text-[13px] transition-colors outline-none focus-visible:ring-2 compact:py-2"
      onClick={onSwitchToAdvanced}
    >
      <SlidersHorizontalIcon className="size-4 shrink-0" />
      <span className="flex-1">
        <span className="text-foreground block font-medium">
          {t("editor.advancedBanner.button")}
        </span>
        <span className="compact:sr-only">
          {t("editor.advancedBanner.description")}
        </span>
      </span>
      <ChevronRightIcon className="group-hover:text-accent-foreground size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5" />
    </button>
  );
}

function PolicyEditorHeader({
  target,
  fileLike,
  form,
  mode,
  onModeChange,
  onSelectTarget,
}: {
  target: PolicyTarget;
  fileLike: boolean;
  form: PolicyForm;
  mode: PolicyEditorMode;
  onModeChange: (mode: PolicyEditorMode) => void;
  onSelectTarget: (target: PolicyTarget) => void;
}) {
  const { t } = useAppTranslation("policy.page");
  const draftTarget = target.kind === "DRAFT_SOURCE" ? target : undefined;
  const { resumeDraft } = useCreateSourceDialog();
  const scope =
    target.kind === "GLOBAL"
      ? t("tree.vault")
      : target.kind === "HOST"
        ? target.hostName
        : target.kind === "USER"
          ? t("tree.user", { user: target.userName, device: target.hostName })
          : t("tree.source", {
              path: target.path,
              user: target.userName,
              device: target.hostName,
            });
  const [alertShown, setAlertShown] = useState(false);
  const isDirty = useStore(
    form.store,
    (state) => state.isDirty && !state.isDefaultValue,
  );
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const activate = useActivateSourceDraftPolicy({
    target: draftTarget,
    onSuccess: () => {
      if (draftTarget) resumeDraft(draftTarget);
    },
    onError: (error) => {
      if (
        error &&
        typeof error === "object" &&
        "message" in error &&
        error.message === "SOURCE_TOO_LARGE"
      )
        setAlertShown(true);
    },
  });
  const discard = useDeletePolicy({ target: draftTarget });
  const busy = isSubmitting || activate.isPending || discard.isPending;
  const remoteHint =
    draftTarget && !activate.canActivate
      ? t("draft.activate.remote", {
          user: draftTarget.userName,
          device: draftTarget.hostName,
        })
      : undefined;
  const submitDraft = (force = false) => {
    if (!activate.canActivate || busy) return;
    void settleMutation(
      form.handleSubmit({
        activate: (policy) => activate.mutateAsync({ policy, force }),
      }),
    );
  };

  return (
    <>
      <header className={policyEditorHeaderClassName}>
        <div className="min-w-0 flex-1">
          <h1 className="page-title compact:text-2xl">{t("editor.title")}</h1>
          <p className={cn("sr-only", target.kind !== "GLOBAL" && "ph-mask")}>
            {scope}
          </p>
        </div>
        <Tabs
          value={mode}
          onValueChange={(value) => onModeChange(value as PolicyEditorMode)}
          className="shrink-0"
        >
          <TabsList className="h-9" aria-label={t("editor.mode.label")}>
            <TabsTrigger value="basic" className="px-2.5 text-[13px]">
              <ListChecksIcon className="size-4" />
              {t("editor.mode.basic")}
            </TabsTrigger>
            <TabsTrigger value="advanced" className="px-2.5 text-[13px]">
              <SlidersHorizontalIcon className="size-3.5" />
              {t("editor.mode.advanced")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {isDirty ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("editor.revert")}
            title={t("editor.revert")}
            disabled={busy}
            onClick={() => form.reset()}
          >
            <Undo2Icon />
          </Button>
        ) : null}
        {draftTarget ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              size="icon-sm"
              variant="destructive-secondary"
              aria-label={t("draft.discard.button")}
              title={t("draft.discard.button")}
              onClick={() =>
                discard.mutate(undefined, {
                  onSuccess: () => {
                    const parent = policyTargetParent(draftTarget);
                    if (parent) onSelectTarget(parent);
                    resumeDraft(draftTarget);
                  },
                })
              }
              disabled={busy}
              loading={discard.isPending}
            >
              <TrashIcon />
            </Button>
            <Button
              type="submit"
              size="icon-sm"
              variant="secondary"
              aria-label={t("editor.save")}
              title={t("editor.save")}
              disabled={!isDirty || busy}
              loading={isSubmitting && !activate.isPending}
            >
              <SaveIcon />
            </Button>
            <span className="inline-flex" title={remoteHint}>
              <Button
                type="button"
                size="sm"
                onClick={() => submitDraft()}
                disabled={busy || !activate.canActivate}
                aria-description={remoteHint}
                loading={activate.isPending}
              >
                <PlusIcon />
                {t(fileLike ? "draft.activate.file" : "draft.activate.folder")}
              </Button>
            </span>
          </div>
        ) : (
          <Button
            type="submit"
            size="sm"
            disabled={!isDirty || busy}
            loading={isSubmitting}
          >
            <SaveIcon />
            {t("editor.save")}
          </Button>
        )}
      </header>
      {draftTarget ? (
        <ExceedingAlert
          open={alertShown}
          setOpen={setAlertShown}
          loading={activate.isPending}
          submit={() => submitDraft(true)}
        />
      ) : null}
    </>
  );
}

function PolicyEditorLoading({ target }: { target: PolicyTarget }) {
  return (
    <>
      <div className={policyEditorHeaderClassName}>
        <div className="flex-1">
          <Skeleton width={180} height="1.75rem" />
        </div>
        <Skeleton width={202} height="2.25rem" />
        <Skeleton width={90} height="2.25rem" />
      </div>
      <div className={policyEditorBodyClassName}>
        {target.kind === "SOURCE" || target.kind === "DRAFT_SOURCE" ? (
          <SettingsCategorySkeleton id="general" />
        ) : null}
        <SettingsCategorySkeleton id="schedule" />
        <SettingsCategorySkeleton id="files" />
        <SettingsCategorySkeleton id="compression" />
        <SettingsCategorySkeleton id="retention" />
      </div>
    </>
  );
}

const policyEditorHeaderClassName =
  "col-span-2 row-start-1 flex min-w-0 items-center gap-3 border-b pb-5 compact:pb-3";

const policyEditorBodyClassName =
  "relative col-start-2 row-start-2 -mr-3 grid min-w-0 content-start gap-7 overflow-y-auto py-6 pr-3 pl-1 compact:gap-4 compact:py-4";

function getPolicyTreeItemIcon(node: PolicyTreeNode) {
  if (node.target.kind === "SOURCE" || node.target.kind === "DRAFT_SOURCE") {
    return isFileLikeSource(node.source?.type) ? FileIcon : FolderIcon;
  }

  return getPolicyTargetIcon(node.target.kind);
}

function getPolicyTargetIcon(kind: PolicyTargetKind) {
  switch (kind) {
    case "GLOBAL":
      return VaultIcon;
    case "HOST":
      return MonitorIcon;
    case "USER":
      return UserIcon;
    case "SOURCE":
    case "DRAFT_SOURCE":
      return FolderIcon;
  }
}
