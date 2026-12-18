import { getStorageProvider } from "@blinkdisk/constants/providers";
import { createReplayTextFilter, mask } from "@desktop/lib/replay-text";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import type { CaptureResult, PostHogConfig } from "posthog-js";

const replayOrigin = "https://desktop.blinkdisk.com";
type FilterText = (value: string) => string;

type Data = Record<string, unknown>;
function isObject(input: unknown): input is Data {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

// rrweb masks text separately from attributes. Keep only the presentation
// attributes used by desktop, including the dimensions of blocked elements.
const layoutAttributes = new Set([
  "class",
  "style",
  "_cssText",
  "type",
  "role",
  "disabled",
  "hidden",
  "data-slot",
  "data-state",
  "data-active",
  "data-disabled",
  "data-side",
  "width",
  "height",
  "viewBox",
  "fill",
  "stroke",
  "stroke-width",
  "d",
  "x",
  "y",
  "cx",
  "cy",
  "r",
  "x1",
  "x2",
  "y1",
  "y2",
  "transform",
  "rr_width",
  "rr_height",
  "rr_scrollLeft",
  "rr_scrollTop",
  "rr_left",
  "rr_top",
  "rr_position",
  "rr_transform",
  "rr_display",
]);

// Only app-owned styles are inlined. Remove generated text and resource
// locations, including quoted paths containing parentheses.
function cleanCSS(css: string) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""')
    .replace(/@import\s[^;]+;/gi, "")
    .replace(
      /url\(\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^)]*)\s*\)/gi,
      "none",
    )
    .replace(/(^|[;{])\s*content\s*:[^;}]+/gi, "$1content:none");
}

function cleanAttributes(attributes: Data) {
  for (const key of Object.keys(attributes)) {
    if (!layoutAttributes.has(key)) {
      delete attributes[key];
      continue;
    }
    const value = attributes[key];
    if (typeof value === "string" && (key === "_cssText" || key === "style")) {
      attributes[key] = cleanCSS(value);
    } else if (
      typeof value === "object" ||
      (typeof value === "string" && /url\(/i.test(value))
    ) {
      // Incremental style maps can also contain image URLs.
      delete attributes[key];
    }
  }
}

function cleanNode(node: unknown, filterText: FilterText) {
  if (!isObject(node)) return;
  if (isObject(node.attributes)) cleanAttributes(node.attributes);
  if (typeof node.textContent === "string") {
    node.textContent =
      node.isStyle === true
        ? cleanCSS(node.textContent)
        : filterText(node.textContent);
  }
  if (Array.isArray(node.childNodes))
    for (const child of node.childNodes) cleanNode(child, filterText);
}

// PostHog 1.395 sends batches of rrweb frames. Reject opaque/unknown
// payloads, plugin events (console and network) and custom event data.
function keepReplayFrame(frame: unknown, filterText: FilterText): boolean {
  if (!isObject(frame) || !isObject(frame.data) || "cv" in frame) return false;
  const { data } = frame;
  switch (frame.type) {
    case 0: // DOMContentLoaded
    case 1: // Load
      frame.data = {};
      return true;
    case 4: // Meta
      frame.data = {
        href: `${replayOrigin}/`,
        width: data.width,
        height: data.height,
      };
      return true;
    case 2: // Full snapshot
      if (!isObject(data.node)) return false;
      cleanNode(data.node, filterText);
      return true;
    case 3: // Incremental snapshot
      if (data.source === 0) {
        if (
          ![data.adds, data.attributes, data.texts, data.removes].every(
            Array.isArray,
          )
        )
          return false;
        if (Array.isArray(data.adds))
          for (const added of data.adds) cleanNode(added.node, filterText);
        if (Array.isArray(data.attributes))
          for (const item of data.attributes) {
            if (isObject(item.attributes)) cleanAttributes(item.attributes);
          }
        if (Array.isArray(data.texts))
          for (const item of data.texts)
            item.value = filterText(String(item.value));
        return true;
      }
      // Only pointer, scroll, viewport, touch and drag activity. Input,
      // clipboard, canvas, style, font and log records are not needed.
      return (
        typeof data.source === "number" &&
        [1, 2, 3, 4, 6, 12].includes(data.source)
      );
    default:
      return false;
  }
}

const eventFields = new Set([
  "token",
  "distinct_id",
  "$device_id",
  "$user_id",
  "$anon_distinct_id",
  "$session_id",
  "$window_id",
  "$lib",
  "$lib_version",
  "$is_identified",
  "$process_person_profile",
  "$os",
  "$os_version",
  "$browser",
  "$browser_version",
  "$screen_width",
  "$screen_height",
  "$viewport_width",
  "$viewport_height",
  "$timezone",
  "$timezone_offset",
  "$insert_id",
  "$time",
  "$config_defaults",
]);

const productEvents = new Set([
  "$identify",
  "$pageview",
  "$pageleave",
  "account_sync_failed",
  "auth_open_failed",
  "desktop_login_failed",
  "startup_lookup_failed",
  "backup_start",
  "source_add",
  "cloudblink_page_show",
  "upgrade_show",
  "onboarding_backup_failed",
  "onboarding_backup_start",
  "onboarding_completed",
  "onboarding_skipped",
  "onboarding_started",
  "onboarding_step_viewed",
  "vault_config_validation_failed",
  "vault_create",
  "vault_create_failed",
  "vault_delete",
]);

const categories: Record<string, readonly string[]> = {
  source: ["manual", "background"],
  scope: ["source", "all"],
  method: ["paste"],
  step: [
    "welcome",
    "folders",
    "storage",
    "provider",
    "config",
    "password",
    "backup",
  ],
  backup: ["STARTING", "RUNNING", "DONE", "ISSUE", "PAUSED", "ERROR"],
  reason: [
    "existing_account",
    "import",
    "RCLONE_REMOTE_NOT_CONFIGURED",
    "clipboardEmpty",
    "invalidClipboard",
    "unexpectedError",
    "invalidCode",
    "networkError",
    "VAULT",
    "FOLDERS",
    "UPLOAD",
  ],
};

function addProductProperties(event: CaptureResult, target: Data) {
  const values = event.properties;
  for (const [key, allowed] of Object.entries(categories)) {
    if (allowed.includes(values[key])) target[key] = values[key];
  }
  if (values.reason !== undefined && !target.reason)
    target.reason = telemetryErrorCode(values.reason);
  if (
    typeof values.provider === "string" &&
    getStorageProvider(values.provider)
  )
    target.provider = values.provider;
  if (
    typeof values.vaultId === "string" &&
    /^[a-z0-9_-]+$/i.test(values.vaultId)
  )
    target.vaultId = values.vaultId;
  if (event.event === "onboarding_backup_start") {
    for (const key of ["folders", "failed"])
      if (Number.isSafeInteger(values[key])) target[key] = values[key];
  }
}

export function desktopAnalytics(
  screen: () => string,
  resources: Record<string, object>,
): Partial<PostHogConfig> {
  const { refresh, filterText } = createReplayTextFilter(resources);
  const cleanEvent = (event: CaptureResult | null): CaptureResult | null => {
    if (!event?.properties) return null;
    const source = event.properties;
    const properties: Data = {};
    for (const [key, value] of Object.entries(source)) {
      if (
        eventFields.has(key) &&
        ["string", "boolean", "number"].includes(typeof value)
      )
        properties[key] = value;
    }
    if (event.event === "$snapshot") {
      try {
        if (!Array.isArray(source.$snapshot_data)) return null;
        refresh();
        const frames = source.$snapshot_data.filter((frame: unknown) =>
          keepReplayFrame(frame, filterText),
        );
        if (!frames.length) return null;
        properties.$snapshot_data = frames;
        properties.$snapshot_bytes = source.$snapshot_bytes;
      } catch {
        return null;
      }
    } else {
      if (!productEvents.has(event.event)) return null;
      addProductProperties(event, properties);
      properties.$pathname = screen();
      properties.$current_url = replayOrigin + properties.$pathname;
    }
    // Person properties can include unfiltered initial and referring URLs.
    return {
      uuid: event.uuid,
      timestamp: event.timestamp,
      event: event.event,
      properties,
    };
  };

  return {
    api_host: "https://eu.i.posthog.com",
    defaults: "2025-05-24",
    autocapture: false,
    save_referrer: false,
    save_campaign_params: false,
    logs: { captureConsoleLogs: false, beforeSend: () => null },
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_performance: false,
    rageclick: false,
    enable_recording_console_log: false,
    disable_capture_url_hashes: true,
    mask_all_element_attributes: true,
    mask_all_text: true,
    session_recording: {
      blockClass: "ph-no-capture",
      blockSelector: "canvas,iframe,video",
      maskAllInputs: true,
      maskTextSelector:
        '.ph-mask,textarea,select,option,datalist,[contenteditable],[data-slot="input-otp-slot"]',
      maskTextFn: mask,
      maskInputFn: mask,
      recordHeaders: false,
      recordBody: false,
      recordCrossOriginIframes: false,
      captureCanvas: { recordCanvas: false },
      compress_events: false,
      maskCapturedNetworkRequestFn: (request) =>
        Object.keys(request).length === 1 && "name" in request
          ? { ...request, name: `${replayOrigin}/` }
          : null,
    },
    before_send: cleanEvent,
  };
}
