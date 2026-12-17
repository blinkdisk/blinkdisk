import {
  PROTOCOL_FRONTEND_URL,
  PROTOCOL_VAULT_URL,
} from "@blinkdisk/constants/app";
import { sentryPrivacy } from "@electron/sentry-privacy";
import type { Event } from "@sentry/electron/main";

const privatePath = "/Users/private-user/Private accounts/medical.pdf";
const hash =
  "#/account/vault/private-user@private-device:" +
  encodeURIComponent(privatePath);
const script = `${PROTOCOL_FRONTEND_URL}/assets/app-abc.js`;

describe("desktop Sentry privacy", () => {
  it.each([
    "ui.click",
    "ui.input",
    "console",
    "navigation",
    "sentry.event",
  ])("drops %s details before sharing renderer breadcrumbs over IPC", (category) => {
    expect(
      sentryPrivacy.beforeBreadcrumb({
        category,
        message: privatePath,
        data: { arguments: [privatePath], to: hash },
      }),
    ).toBeNull();
  });

  it("keeps request status, window transitions and process errors without URLs or names", () => {
    const event: Event = {
      breadcrumbs: [
        {
          category: "fetch",
          data: {
            url: `${PROTOCOL_VAULT_URL}/api/v1/snapshots?host=private-device&path=${encodeURIComponent(privatePath)}`,
            method: "GET",
            status_code: 403,
          },
        },
        {
          category: "electron",
          message: "window.focus",
          data: { title: "Private vault", url: hash },
        },
        {
          category: "child-process",
          message: "'renderer' process exited with 'oom'",
          data: { exitCode: 9, name: "private-device" },
        },
        { category: "console", message: privatePath },
      ],
    };
    const output = sentryPrivacy.beforeSend(event);
    expect(output.breadcrumbs).toEqual([
      {
        category: "fetch",
        type: "http",
        data: { method: "GET", status_code: 403 },
      },
      { category: "electron", message: "window.focus" },
      {
        category: "child-process",
        message: "'renderer' process exited with 'oom'",
        data: { exitCode: 9 },
      },
    ]);
  });

  it("removes account and local machine data while preserving code locations across renderer and main", () => {
    const frame = {
      filename: `${script}${hash}`,
      function: "loadHistory",
      lineno: 87,
      colno: 14,
      in_app: true,
      vars: { password: "private-password" },
      abs_path: privatePath,
    };
    const event: Event = {
      release: "desktop@1.2.3",
      level: "error",
      request: {
        url: `${PROTOCOL_FRONTEND_URL}/${hash}`,
        headers: { Referer: hash },
      },
      user: { email: "private-email@example.invalid" },
      extra: { config: { password: "private-password" } },
      server_name: "private-device",
      tags: { "event.process": "renderer", vault: "Private vault" },
      contexts: {
        device: {
          name: "private-device",
          arch: "arm64",
          device_unique_identifier: "private-uuid",
        },
        runtime: { name: "Electron" },
        trace: { trace_id: "trace", span_id: "span", data: { url: hash } },
        react: { componentStack: privatePath },
      },
      debug_meta: {
        images: [
          {
            type: "sourcemap",
            code_file: `${script}${hash}`,
            debug_id: "script-id",
          },
        ],
      },
      exception: {
        values: [
          {
            type: "TypeError",
            value: "Cannot read properties of null (reading 'private-key')",
          },
          {
            type: "Error",
            value: privatePath,
            mechanism: {
              type: "generic",
              handled: false,
              data: { target: privatePath },
            },
            stacktrace: {
              frames: [
                frame,
                { filename: "file:///Users/private-user/app/build/preload.js" },
              ],
            },
          },
        ],
      },
      threads: { values: [{ id: 1, stacktrace: { frames: [frame] } }] },
    };

    const renderer = sentryPrivacy.beforeSend(event, {
      originalException: { code: "EACCES", path: privatePath },
    });
    const main = sentryPrivacy.beforeSend(renderer);
    expect(main).toEqual(renderer);
    expect(JSON.stringify(main)).not.toMatch(/private|medical\.pdf/i);
    expect(main).toMatchObject({
      release: "desktop@1.2.3",
      level: "error",
      tags: { "event.process": "renderer" },
      contexts: {
        device: { arch: "arm64" },
        runtime: { name: "Electron" },
        trace: { trace_id: "trace" },
      },
      debug_meta: { images: [{ code_file: script, debug_id: "script-id" }] },
      exception: {
        values: [
          { type: "TypeError", value: "Cannot read properties of null" },
          {
            type: "Error",
            value: "EACCES",
            mechanism: { type: "generic", handled: false },
            stacktrace: {
              frames: [
                {
                  filename: script,
                  function: "loadHistory",
                  lineno: 87,
                  colno: 14,
                  in_app: true,
                },
                { filename: "preload.js" },
              ],
            },
          },
        ],
      },
    });
    expect(frame.vars.password).toBe("private-password");
  });

  it("keeps known engine and React categories without forwarding unknown messages or query strings", () => {
    const event: Event = {
      message:
        "Minified React error #123; see https://example.invalid/?args[]=private-key",
      exception: {
        values: [
          { value: `cannot access storage path ${privatePath}` },
          { value: "Private vault: private-password" },
        ],
      },
    };
    const output = sentryPrivacy.beforeSend(event, {
      originalException: { code: "private-password" },
    });
    expect(output.message).toBe("Minified React error #123");
    expect(output.exception?.values?.map((error) => error.value)).toEqual([
      "STORAGE_UNREACHABLE",
      "[Filtered]",
    ]);
  });

  it("filters a raw transaction, span and sampling metadata but preserves router templates", () => {
    const event: Event = {
      type: "transaction",
      transaction: hash,
      transaction_info: { source: "url" },
      sdkProcessingMetadata: {
        dynamicSamplingContext: { transaction: hash },
        normalizedRequest: { url: hash },
      },
      spans: [
        {
          span_id: "span",
          trace_id: "trace",
          start_timestamp: 10,
          timestamp: 15,
          op: "http.client",
          description: hash,
          data: { "url.full": hash },
        },
      ],
    };
    const output = sentryPrivacy.beforeSendTransaction(event);
    expect(JSON.stringify(output)).not.toContain("private");
    expect(output.spans?.[0]).toMatchObject({
      op: "http.client",
      timestamp: 15,
    });
    const route = "/$accountId/$vaultId/$sourceId";
    expect(
      sentryPrivacy.beforeSendTransaction({
        ...event,
        transaction: route,
        transaction_info: { source: "route" },
      }).transaction,
    ).toBe(route);
  });
});
