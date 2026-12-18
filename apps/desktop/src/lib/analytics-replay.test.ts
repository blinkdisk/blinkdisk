// @vitest-environment jsdom

import { desktopAnalytics } from "@desktop/lib/analytics";
import { record } from "posthog-js/rrweb";
import sidebar from "../../../../locales/en/sidebar.json";
import vault from "../../../../locales/en/vault.json";

it("keeps app copy and controls readable while masking sensitive text in real PostHog snapshots and mutations", async () => {
  const namespaces: Record<string, object> = { sidebar };
  const config = desktopAnalytics(() => "/", { en: namespaces });
  const frames: unknown[] = [];
  function flush() {
    const clean = config.before_send;
    if (typeof clean !== "function") throw new Error("Missing replay filter");
    const event = clean({
      event: "$snapshot",
      uuid: "fixture",
      properties: { $snapshot_data: frames.splice(0) },
    });
    expect(event).not.toBeNull();
    return JSON.stringify(event?.properties.$snapshot_data);
  }

  document.body.innerHTML = `
    <nav>Home</nav>
    <section class="surface">
      <h2>Your vaults</h2>
      <a href="/private/vault" title="private-path">
        <span class="ph-mask">Settings</span>
        <span>Active</span>
        <span>1,234 files · 34.2 GB</span>
      </a>
      <button>Create vault</button>
    </section>
    <input value="private-password" placeholder="private-email" />
    <div data-slot="input-otp-slot">7</div>
    <div>Unmarked private text</div>
    <div>Please type "123" to confirm deletion.</div>
    <span class="ph-mask">4 MB</span>
  `;
  const options = config.session_recording;
  const stop = record({
    emit: (frame) => frames.push(frame),
    blockClass: options?.blockClass,
    blockSelector: options?.blockSelector ?? undefined,
    maskTextSelector: options?.maskTextSelector ?? undefined,
    maskTextFn: (text, element) =>
      options?.maskTextFn?.(text, element ?? undefined) ?? text,
    maskAllInputs: options?.maskAllInputs,
    maskInputFn: options?.maskInputFn ?? undefined,
  });
  try {
    namespaces.vault = vault;
    const initial = flush();
    for (const label of [
      "Home",
      "Your vaults",
      "Active",
      "Create vault",
      "1,234 files · 34.2 GB",
    ]) {
      expect(initial).toContain(`"textContent":"${label}"`);
    }
    expect(initial).toContain('"textContent":"********"');
    expect(initial).not.toContain('"textContent":"7"');
    expect(initial).not.toMatch(/private|Settings|rr_width|Please type/);
    expect(initial).not.toContain('"textContent":"4 MB"');

    const button = document.querySelector("button")?.firstChild;
    const name = document.querySelector(".ph-mask")?.firstChild;
    const input = document.querySelector("input");
    const link = document.querySelector("a");
    const section = document.querySelector("section");
    if (!button || !name || !input || !link || !section)
      throw new Error("Missing replay fixture");
    button.nodeValue = "Import vault";
    name.nodeValue = "Account";
    input.value = "private-edit";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    link.title = "private-change";
    section.insertAdjacentHTML(
      "beforeend",
      '<div data-slot="dropdown-menu-content"><span>Recent backups</span><span class="ph-mask">Overview</span><span>Last backup 3 minutes ago</span><span>private.pdf</span></div>',
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    const update = flush();
    expect(update).toContain('"value":"Import vault"');
    expect(update).toContain('"value":"*******"');
    expect(update).toContain("Recent backups");
    expect(update).toContain("Last backup 3 minutes ago");
    expect(update).not.toMatch(/private|Account|Overview|rr_width/);
  } finally {
    stop?.();
    document.body.replaceChildren();
  }
});
