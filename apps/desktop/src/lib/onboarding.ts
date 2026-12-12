import type {
  SuggestedFolder,
  SuggestedFolderKind,
} from "@blinkdisk/electron/fs";
import type { GlobalStorageType } from "@blinkdisk/electron/store";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { getBackupIssue } from "@desktop/lib/backup-issue";

export const ONBOARDING_STEPS = [
  "folders",
  "storage",
  "password",
  "backup",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type OnboardingView =
  | "welcome"
  | "folders"
  | "storage"
  | "provider"
  | "config"
  | "password";

export type OnboardingStorage = "CLOUDBLINK" | "CUSTOM";

export type OnboardingRecord = GlobalStorageType["onboarding"];

export type OnboardingFolder = {
  path: string;
  name: string;
  emoji?: string;
  selected: boolean;
};

const viewSteps: Record<OnboardingView, OnboardingStep | null> = {
  welcome: null,
  folders: "folders",
  storage: "storage",
  provider: "storage",
  config: "storage",
  password: "password",
};

export function getViewStep(view: OnboardingView) {
  return viewSteps[view];
}

export function getPreviousView(
  view: OnboardingView,
  storage: OnboardingStorage,
): OnboardingView | null {
  switch (view) {
    case "welcome":
      return null;
    case "folders":
      return "welcome";
    case "storage":
      return "folders";
    case "provider":
      return "storage";
    case "config":
      return "provider";
    case "password":
      return storage === "CUSTOM" ? "config" : "storage";
  }
}

export function isOnboardingActive(record: OnboardingRecord | undefined) {
  return !!record?.startedAt && !record.completedAt;
}

export function shouldShowOnboarding({
  record,
  hasOnlineAccount,
  hasLocalVaults,
  hasSkippedAuth,
}: {
  record: OnboardingRecord | undefined;
  hasOnlineAccount: boolean;
  hasLocalVaults: boolean;
  hasSkippedAuth: boolean;
}) {
  if (record?.completedAt) return false;
  if (record?.startedAt) return true;

  // Installs that predate onboarding never started it and must not see it.
  return !hasOnlineAccount && !hasLocalVaults && !hasSkippedAuth;
}

const folderPresets: Record<
  SuggestedFolderKind,
  { emoji: string; selected: boolean }
> = {
  documents: { emoji: "📁", selected: true },
  pictures: { emoji: "📸", selected: true },
  desktop: { emoji: "🖥️", selected: true },
  videos: { emoji: "🎬", selected: false },
  music: { emoji: "🎵", selected: false },
  downloads: { emoji: "📥", selected: false },
};

export function getPathName(path: string) {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) || path;
}

export function folderPathKey(path: string) {
  if (/^(?:[a-z]:[\\/]|\\\\)/i.test(path))
    return path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return path.replace(/\/+$/, "") || "/";
}

export function getPendingPaths(
  record: OnboardingRecord | undefined,
  activeVaultId: string | undefined,
  registeredPaths: string[],
) {
  if (
    !activeVaultId ||
    record?.vaultId !== activeVaultId ||
    !isOnboardingActive(record)
  )
    return [];

  const known = new Set(registeredPaths.map(folderPathKey));
  return (record.failedPaths ?? []).filter((path) => {
    const key = folderPathKey(path);
    if (!path || known.has(key)) return false;
    known.add(key);
    return true;
  });
}

export function buildSuggestedFolders(
  suggested: SuggestedFolder[],
): OnboardingFolder[] {
  return suggested.map(({ kind, path }) => ({
    path,
    name: getPathName(path),
    ...folderPresets[kind],
  }));
}

export type FolderSelection = Record<string, boolean | undefined>;

export function resolveFolders(
  suggested: OnboardingFolder[],
  customPaths: string[],
  selection: FolderSelection,
): OnboardingFolder[] {
  const folders = [...suggested];

  for (const path of customPaths) {
    if (folders.some((folder) => folder.path === path)) continue;
    folders.push({ path, name: getPathName(path), selected: true });
  }

  return folders.map((folder) => ({
    ...folder,
    selected: selection[folder.path] ?? folder.selected,
  }));
}

// An unreadable folder (null) is different from a size still loading.
export type FolderSizes = Record<string, number | null | undefined>;

export function summarizeSelection(
  folders: OnboardingFolder[] | null | undefined,
  sizes: FolderSizes,
) {
  const selected = (folders || []).filter((folder) => folder.selected);

  let bytes = 0;
  let isCalculating = false;
  let hasUnavailable = false;

  for (const folder of selected) {
    const size = sizes[folder.path];

    if (size === undefined) isCalculating = true;
    else if (size === null) hasUnavailable = true;
    else bytes += size;
  }

  return { count: selected.length, bytes, isCalculating, hasUnavailable };
}

export type FolderBackupState =
  | "WAITING"
  | "RUNNING"
  | "DONE"
  | "FAILED"
  | "MISSING"
  | "PERMISSION"
  | "PARTIAL"
  | "INTERRUPTED"
  | "SKIPPED";

function getFolderBackupState(source: CoreSourceItem): FolderBackupState {
  if (source.status === "UPLOADING") return "RUNNING";
  if (source.status === "PENDING") return "WAITING";
  if (source.status === "FAILED") return "FAILED";

  const task = source.lastSnapshotTask;
  const snapshot = source.lastSnapshot;
  const issue = getBackupIssue(source);
  if (issue?.reason === "permission") return "PERMISSION";
  if (issue?.reason === "missing") return "MISSING";
  if (issue?.kind === "failed") return "FAILED";
  if (issue?.kind === "partial") return "PARTIAL";

  // Canceled and skipped jobs can leave an older snapshot in place.
  const currentTask =
    task &&
    (!snapshot ||
      !task.endTime ||
      Date.parse(task.endTime) >= Date.parse(snapshot.startTime));
  if (currentTask && task.status === "FAILED") return "FAILED";
  if (currentTask && task.status === "CANCELED") return "INTERRUPTED";
  if (snapshot?.incomplete) return "INTERRUPTED";
  if (
    currentTask &&
    task.status === "SUCCESS" &&
    (!snapshot ||
      (Date.parse(task.startTime) > Date.parse(snapshot.endTime) &&
        task.startTime !== source.lastBackupOutcome?.startTime))
  )
    return "SKIPPED";
  if (!snapshot) return "WAITING";

  if (
    snapshot.stats.ignoredErrorCount ||
    snapshot.rootEntry?.summ?.numIgnoredErrors
  )
    return "SKIPPED";
  return "DONE";
}

function getFolderProgress(source: CoreSourceItem, state: FolderBackupState) {
  if (state === "DONE") return 1;
  if (state !== "RUNNING") return 0;

  // The estimate can be reached while the vault is still being written.
  return Math.max(0, Math.min(0.99, source.upload?.progress || 0));
}

type BackupPhase = "STARTING" | "RUNNING" | "DONE" | "ISSUE";

export function summarizeBackup(
  sources: CoreSourceItem[] | null | undefined,
  sizes: FolderSizes = {},
) {
  const items = (sources || []).map((source) => {
    const state = getFolderBackupState(source);

    const needsAttention =
      state !== "WAITING" && state !== "RUNNING" && state !== "DONE";
    return {
      source,
      state,
      needsAttention,
      progress: getFolderProgress(source, state),
    };
  });

  // Weighting by size keeps a tiny folder from reading as a third of the work.
  const isWeighted =
    items.every(
      ({ source }) => typeof sizes[source.source.path] === "number",
    ) && items.some(({ source }) => sizes[source.source.path]);

  let totalWeight = 0;
  let completedWeight = 0;
  let protectedBytes = 0;
  let protectedFiles = 0;
  let hasExclusions = false;

  for (const { source, state, progress } of items) {
    const weight = isWeighted ? sizes[source.source.path] || 0 : 1;

    totalWeight += weight;
    completedWeight += weight * progress;

    if (state === "RUNNING") {
      protectedBytes +=
        (source.upload?.hashedBytes || 0) + (source.upload?.cachedBytes || 0);
      protectedFiles +=
        (source.upload?.hashedFiles || 0) + (source.upload?.cachedFiles || 0);
    } else if (state === "DONE" && source.lastSnapshot) {
      protectedBytes += source.lastSnapshot.stats.totalSize;
      protectedFiles += source.lastSnapshot.stats.fileCount;
      hasExclusions ||= !!(
        source.lastSnapshot.stats.excludedDirCount ||
        source.lastSnapshot.stats.excludedFileCount
      );
    }
  }

  const hasIssues = items.some(({ needsAttention }) => needsAttention);
  const hasStarted = items.some(({ state }) => state !== "WAITING");
  const isActive = items.some(
    ({ state, source }) => state === "RUNNING" || source.status === "PENDING",
  );
  let phase: BackupPhase = "DONE";
  if (!hasStarted) phase = "STARTING";
  else if (isActive) phase = "RUNNING";
  else if (hasIssues) phase = "ISSUE";
  else if (items.some(({ state }) => state === "WAITING")) phase = "RUNNING";

  return {
    phase,
    items,
    isActive,
    hasExclusions,
    progress:
      phase === "DONE"
        ? 1
        : totalWeight
          ? Math.min(0.99, completedWeight / totalWeight)
          : 0,
    protectedBytes,
    protectedFiles,
  };
}

export type FirstBackupStatus = "IDLE" | "PENDING" | "STARTED" | "ERROR";

export type BackupView = BackupPhase | "PAUSED" | "ERROR";

export function getRetryFolders({
  selected,
  failedPaths,
  items,
  restored,
  startFailed,
}: {
  selected: OnboardingFolder[];
  failedPaths: string[];
  items: ReturnType<typeof summarizeBackup>["items"];
  restored: boolean;
  startFailed: boolean;
}): OnboardingFolder[] {
  if (startFailed && !restored && !failedPaths.length) return selected;

  // After restart the suggested folders are defaults, not the original choice.
  const pending = failedPaths.map(
    (path) =>
      selected.find((folder) => folder.path === path) ?? {
        path,
        name: getPathName(path),
        selected: true,
      },
  );
  for (const { source, state, needsAttention } of items) {
    if (!needsAttention && state !== "WAITING") continue;
    if (source.status === "PENDING") continue;
    pending.push({
      path: source.source.path,
      name: source.name || getPathName(source.source.path),
      emoji: source.emoji,
      selected: true,
    });
  }
  return pending;
}

export function getBackupView({
  vaultStatus,
  firstBackupStatus,
  sources,
  hasFailedFolders = false,
  statusUnavailable = false,
  backup = summarizeBackup(sources),
}: {
  vaultStatus: string | undefined;
  firstBackupStatus: FirstBackupStatus;
  sources: CoreSourceItem[] | null | undefined;
  hasFailedFolders?: boolean;
  statusUnavailable?: boolean;
  backup?: ReturnType<typeof summarizeBackup>;
}): BackupView {
  if (vaultStatus === "FAILED" || firstBackupStatus === "ERROR") return "ERROR";

  // While the first backup is being started, its own vault wait decides.
  if (firstBackupStatus === "PENDING") return "STARTING";
  if (vaultStatus === "SETUP" || statusUnavailable) return "ERROR";
  if (vaultStatus !== "RUNNING" || !sources) return "STARTING";

  const { phase, isActive } = backup;
  if (firstBackupStatus === "IDLE" && hasFailedFolders && !isActive)
    return "ISSUE";
  if (phase === "DONE" && hasFailedFolders) return "ISSUE";
  if (phase === "ISSUE" || phase === "DONE" || isActive) return phase;
  if (firstBackupStatus === "STARTED") return "STARTING";

  // Reopened after the app quit before the backup could get going.
  return sources.length ? "PAUSED" : "ERROR";
}
