import { PROTOCOL_FRONTEND_URL } from "@blinkdisk/constants/app";
import {
  extractErrorMessage,
  getErrorCode,
  mapCoreErrorCode,
} from "@blinkdisk/utils/error";
import type {
  Breadcrumb,
  Event,
  EventHint,
  Stacktrace,
} from "@sentry/electron/main";

// Only known codes may leave the device. Provider messages can contain paths,
// remote URLs and credentials, even when the response labels them as a code.
const diagnosticCodes = new Set([
  "INTERNAL",
  "ALREADY_CONNECTED",
  "ALREADY_INITIALIZED",
  "INVALID_PASSWORD",
  "INVALID_TOKEN",
  "MALFORMED_REQUEST",
  "NOT_CONNECTED",
  "NOT_FOUND",
  "NOT_INITIALIZED",
  "PATH_NOT_FOUND",
  "STORAGE_CONNECTION",
  "ACCESS_DENIED",
  "VAULT_SERVER_UNAVAILABLE",
  "VAULT_REQUEST_TIMEOUT",
  "STORAGE_UNREACHABLE",
  "VAULT_NOT_FOUND",
  "ACCOUNT_SYNC_FAILED",
  "NO_STORAGE",
  "SPACE_NOT_FOUND",
  "ENOENT",
  "EACCES",
  "EPERM",
  "ENOSPC",
  "EIO",
  "EBUSY",
  "EEXIST",
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ENOTFOUND",
  "ETIMEDOUT",
]);

export function diagnosticCode(error: unknown) {
  const code = getErrorCode(error);
  if (code && diagnosticCodes.has(code)) return code;
  const prefix = extractErrorMessage(error).split(":", 1)[0];
  if (prefix && diagnosticCodes.has(prefix)) return prefix;
  return mapCoreErrorCode(error);
}

function diagnosticMessage(value: string) {
  const code = diagnosticCode(value);
  if (code) return code;
  const reason = [
    "Cannot read properties of undefined",
    "Cannot read properties of null",
    "Maximum call stack size exceeded",
    "Failed to fetch",
    "Account signed out",
    "No account ID found",
    "Account window unavailable",
  ].find((message) => value.startsWith(message));
  if (reason) return reason;
  const reactError = value.match(/^Minified React error #\d+/);
  if (reactError) return reactError[0];
  if (/^'[a-zA-Z]+' process exited with '[a-z-]+'$/.test(value)) return value;
  return "[Filtered]";
}

function beforeBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  const { category, timestamp, level, data, message } = crumb;
  switch (category) {
    case "http":
    case "electron.net":
    case "fetch":
    case "xhr":
      return {
        category,
        timestamp,
        level,
        type: "http",
        data: {
          method: [
            "GET",
            "POST",
            "PUT",
            "DELETE",
            "PATCH",
            "HEAD",
            "OPTIONS",
          ].includes(data?.method)
            ? data?.method
            : undefined,
          status_code:
            typeof data?.status_code === "number"
              ? data.status_code
              : undefined,
        },
      };
    case "electron":
      // Window events also carry the current renderer URL and title.
      if (
        message &&
        /^(app|window|renderer|screen|powerMonitor|autoUpdater)\.[a-z-]+$/.test(
          message,
        )
      )
        return { category, timestamp, level, message };
      return null;
    case "child-process":
      return {
        category,
        timestamp,
        level,
        message: message && diagnosticMessage(message),
        data: {
          exitCode:
            typeof data?.exitCode === "number" ? data.exitCode : undefined,
        },
      };
    default:
      // DOM selectors, console arguments and hash navigation all include user input.
      return null;
  }
}

function scriptName(source: string) {
  const path = source.replaceAll("\\", "/").split(/[?#]/, 1)[0] ?? "";
  if (path.startsWith("node:")) return path;
  if (!/\.(?:[cm]?[jt]sx?|wasm)$/i.test(path)) return "[unknown script]";
  if (
    path.startsWith(`${PROTOCOL_FRONTEND_URL}/`) ||
    path.startsWith("app:///")
  )
    return path;
  return path.split("/").pop();
}

function filterStack(stack?: Stacktrace) {
  return (
    stack && {
      ...stack,
      frames: stack.frames?.map((frame) => ({
        filename: frame.filename && scriptName(frame.filename),
        function: frame.function,
        lineno: frame.lineno,
        colno: frame.colno,
        in_app: frame.in_app,
        platform: frame.platform,
        debug_id: frame.debug_id,
        instruction_addr: frame.instruction_addr,
        addr_mode: frame.addr_mode,
      })),
    }
  );
}

function beforeSend<T extends Event>(event: T, hint?: EventHint): T {
  const clean = { ...event };
  delete clean.request;
  delete clean.user;
  delete clean.server_name;
  delete clean.extra;
  delete clean.logentry;
  delete clean.fingerprint;
  if (clean.message) clean.message = diagnosticMessage(clean.message);
  if (clean.transaction && clean.transaction_info?.source !== "route")
    clean.transaction = "Desktop";
  if (clean.sdkProcessingMetadata) {
    const metadata = { ...clean.sdkProcessingMetadata };
    delete metadata.normalizedRequest;
    if (metadata.dynamicSamplingContext) {
      metadata.dynamicSamplingContext = {
        ...metadata.dynamicSamplingContext,
        transaction: clean.transaction,
      };
    }
    clean.sdkProcessingMetadata = metadata;
  }
  if (clean.tags) {
    clean.tags = Object.fromEntries(
      Object.entries(clean.tags).filter(([key]) =>
        ["event.process", "event.origin", "event.environment"].includes(key),
      ),
    );
  }

  if (clean.contexts) {
    const { app, device, os, runtime, browser, chrome, node, trace } =
      clean.contexts;
    clean.contexts = {
      app,
      os,
      runtime,
      browser,
      chrome,
      node,
      device: device && {
        arch: device.arch,
        family: device.family,
        memory_size: device.memory_size,
        free_memory: device.free_memory,
        screen_resolution: device.screen_resolution,
      },
      trace: trace && {
        trace_id: trace.trace_id,
        span_id: trace.span_id,
        parent_span_id: trace.parent_span_id,
        op: trace.op,
        status: trace.status,
      },
    };
  }
  if (clean.exception?.values) {
    const code = diagnosticCode(hint?.originalException);
    clean.exception = {
      values: clean.exception.values.map(
        ({ type, value, stacktrace, mechanism, thread_id }, index, all) => ({
          type,
          value:
            index === all.length - 1 && code
              ? code
              : value && diagnosticMessage(value),
          stacktrace: filterStack(stacktrace),
          thread_id,
          mechanism: mechanism && { ...mechanism, data: undefined },
        }),
      ),
    };
  }
  if (clean.threads) {
    clean.threads = {
      values: clean.threads.values.map((thread) => ({
        ...thread,
        stacktrace: filterStack(thread.stacktrace),
      })),
    };
  }
  if (clean.debug_meta?.images) {
    clean.debug_meta = {
      images: clean.debug_meta.images.map((image) =>
        image.type === "sourcemap"
          ? { ...image, code_file: scriptName(image.code_file) || "" }
          : image,
      ),
    };
  }
  if (clean.spans) {
    clean.spans = clean.spans.map((span) => ({
      ...span,
      data: {},
      description: undefined,
      links: undefined,
    }));
  }
  // Renderer breadcrumbs also reach the Electron main scope over a separate IPC channel.
  if (clean.breadcrumbs)
    clean.breadcrumbs = clean.breadcrumbs
      .map(beforeBreadcrumb)
      .filter((crumb) => crumb !== null);
  return clean;
}

export const sentryPrivacy = {
  beforeBreadcrumb,
  beforeSend,
  beforeSendTransaction: beforeSend,
};
