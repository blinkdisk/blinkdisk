import { desktopAnalytics } from "@desktop/lib/analytics";
import type { CaptureResult } from "posthog-js";

const path = "/Users/Alex/🔑 Private accounting/invoice.pdf";
const route = "/$accountId/$vaultId/$sourceId";
const config = desktopAnalytics(() => route, {});
function send(event: string, properties: CaptureResult["properties"]) {
  const clean = config.before_send;
  if (typeof clean !== "function") throw new Error("Missing PostHog filter");
  return clean({
    event,
    uuid: "fixture",
    properties,
    $set: { url: path },
    $set_once: { first: path },
  });
}
function replay(...frames: unknown[]) {
  const result = send("$snapshot", {
    $session_id: "session",
    $window_id: "window",
    distinct_id: "anonymous",
    $snapshot_data: frames,
    $snapshot_bytes: 512,
  });
  const payload = JSON.stringify(result);
  for (const fragment of [
    "Private",
    "Alex",
    "🔑",
    "invoice.pdf",
    "Users",
    "request-secret",
  ])
    expect(payload).not.toContain(fragment);
  return result;
}

describe("desktop analytics privacy", () => {
  it("allows masked replays while disabling separate DOM, exception and logging channels", () => {
    expect(config.disable_session_recording).not.toBe(true);
    expect(config).toMatchObject({
      autocapture: false,
      capture_exceptions: false,
      capture_performance: false,
      capture_heatmaps: false,
      mask_all_element_attributes: true,
      mask_all_text: true,
      disable_capture_url_hashes: true,
      save_campaign_params: false,
      save_referrer: false,
      enable_recording_console_log: false,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: expect.stringContaining(".ph-mask"),
        blockClass: "ph-no-capture",
        compress_events: false,
        recordBody: false,
        recordHeaders: false,
        captureCanvas: { recordCanvas: false },
      },
    });
    const recorder = config.session_recording;
    expect(recorder?.maskInputFn?.(path)).not.toContain("Private");
    expect(recorder?.maskTextFn?.(path)).not.toContain("🔑");
    expect(recorder?.blockSelector).not.toContain("ph-mask");
    expect(recorder?.blockSelector).not.toContain("input");
    const maskRequest = recorder?.maskCapturedNetworkRequestFn;
    if (!maskRequest) throw new Error("Missing replay URL filter");
    type Request = Parameters<typeof maskRequest>[0];
    expect(maskRequest({ name: path } as Request)?.name).toBe(
      "https://desktop.blinkdisk.com/",
    );
    expect(maskRequest({ name: path, duration: 1 } as Request)).toBeNull();
    for (const event of [
      "$exception",
      "$autocapture",
      "$rageclick",
      "$heatmap",
    ]) {
      expect(send(event, { message: path })).toBeNull();
    }
  });

  it("keeps the explicit funnel and templates page URLs, without storing initial URLs or element chains", () => {
    const result = send("onboarding_backup_start", {
      folders: 3,
      failed: 0,
      vaultId: "v1",
      $current_url: path,
      $pathname: path,
      $referrer: path,
      $initial_referring_domain: path,
      $elements: [{ title: path }],
      name: path,
      sourceId: path,
      $set_once: { url: path },
    });
    expect(result?.properties).toEqual({
      folders: 3,
      failed: 0,
      vaultId: "v1",
      $pathname: route,
      $current_url: `https://desktop.blinkdisk.com${route}`,
    });
    expect(JSON.stringify(result)).not.toContain("invoice");
    for (const event of ["vault_create", "vault_delete"]) {
      const result = send(event, { provider: "INTERNAL_DRIVE", name: path });
      expect(result?.properties.provider).toBe("INTERNAL_DRIVE");
      expect(result?.properties.name).toBeUndefined();
    }
  });

  it("drops unapproved event text, keys and exception strings", () => {
    expect(send(path, { message: path })).toBeNull();
    const result = send("account_sync_failed", {
      source: path,
      reason: path,
      method: path,
      provider: path,
      vaultId: path,
      step: path,
      folders: path,
      backup: path,
    });
    expect(result?.properties.reason).toBe("UNKNOWN");
    expect(JSON.stringify(result)).not.toContain("Private");
    expect(
      send("account_sync_failed", {
        source: "manual",
        reason: "ACCOUNT_SYNC_FAILED",
      })?.properties,
    ).toMatchObject({ source: "manual", reason: "ACCOUNT_SYNC_FAILED" });
  });

  it("keeps known system codes but never sends messages or paths with them", () => {
    for (const reason of ["EACCES", "ENOENT", "ENOSPC", "ECONNRESET"]) {
      expect(send("account_sync_failed", { reason })?.properties.reason).toBe(
        reason,
      );
      expect(
        send("account_sync_failed", { reason: `${reason}: ${path}` })
          ?.properties.reason,
      ).toBe("UNKNOWN");
    }
  });

  it("keeps geometry, timing and app layout but scrubs the full tree and attributes", () => {
    const result = replay(
      {
        type: 4,
        timestamp: 100,
        data: { href: `file://${path}`, width: 950, height: 500 },
      },
      {
        type: 2,
        timestamp: 101,
        data: {
          initialOffset: { left: 0, top: 0 },
          node: {
            type: 0,
            childNodes: [
              {
                type: 2,
                tagName: "a",
                id: 9,
                attributes: {
                  href: encodeURIComponent(path),
                  title: path,
                  "aria-label": path,
                  alt: path,
                  placeholder: path,
                  id: path,
                  "data-value": path,
                  src: path,
                  value: path,
                  class: "surface",
                  rr_width: "230px",
                  style:
                    'background:url("file:///data/(a)/' +
                    path +
                    '");width:40px',
                  _cssText: `.a{color: red;content:"${path}"}`,
                },
                childNodes: [{ type: 3, id: 10, textContent: path }],
              },
            ],
          },
        },
      },
    );
    expect(result?.properties).toMatchObject({
      $session_id: "session",
      $window_id: "window",
      $snapshot_bytes: 512,
    });
    expect(result?.properties.$snapshot_data[0].data).toEqual({
      href: "https://desktop.blinkdisk.com/",
      width: 950,
      height: 500,
    });
    expect(
      result?.properties.$snapshot_data[1].data.node.childNodes[0].attributes,
    ).toMatchObject({
      class: "surface",
      rr_width: "230px",
      style: "background:none;width:40px",
    });
  });

  it("scrubs inserted nodes, attribute changes and edits while retaining pointer motion", () => {
    const result = replay(
      {
        type: 3,
        timestamp: 1,
        data: {
          source: 0,
          removes: [],
          adds: [
            {
              parentId: 1,
              node: {
                type: 2,
                attributes: { title: path },
                childNodes: [{ textContent: path }],
              },
            },
          ],
          texts: [{ id: 2, value: path }],
          attributes: [
            {
              id: 5,
              attributes: {
                value: path,
                style: { background: path },
                href: path,
              },
            },
          ],
        },
      },
      {
        type: 3,
        timestamp: 2,
        data: {
          source: 1,
          positions: [{ x: 10, y: 15, id: 5, timeOffset: 0 }],
        },
      },
      { type: 3, timestamp: 3, data: { source: 5, text: path } },
      { type: 5, data: { tag: "$url_changed", payload: { href: path } } },
      { type: 6, data: { plugin: "console", payload: path } },
    );
    expect(result?.properties.$snapshot_data).toHaveLength(2);
    expect(result?.properties.$snapshot_data[1].data.positions[0].x).toBe(10);
  });

  it("drops malformed, compressed and unknown records", () => {
    expect(
      replay(
        { type: 2, data: path },
        { type: 3, data: { source: 0, adds: path } },
        null,
        { type: 3, data: { source: 1 }, cv: "2024-10" },
        { type: 77, data: { text: path } },
      ),
    ).toBeNull();
  });
});
