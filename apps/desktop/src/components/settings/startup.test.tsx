// @vitest-environment jsdom

import { StartupPreference } from "@desktop/components/settings/startup";
import { mount } from "@desktop/test/mount";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));

it("keeps the saved startup preference when an older read finishes late", async () => {
  const key = ["app", "startAtLogin"];
  const client = new QueryClient();
  onTestFinished(() => client.clear());
  client.setQueryData(key, false);
  let finish!: (value: boolean) => void;
  const stale = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const setStartAtLogin = vi.fn().mockResolvedValue(true);
  vi.stubGlobal("electron", {
    app: { getStartAtLogin: () => stale, setStartAtLogin },
  });
  const { container } = await mount(
    <QueryClientProvider client={client}>
      <StartupPreference />
    </QueryClientProvider>,
  );
  expect(client.isFetching({ queryKey: key })).toBe(1);
  const toggle = container.querySelector<HTMLElement>('[role="switch"]');
  if (!toggle) throw new Error("Missing startup switch");
  await act(async () => toggle.click());
  expect(setStartAtLogin).toHaveBeenCalledExactlyOnceWith(true);
  expect(client.getQueryData(key)).toBe(true);
  await act(async () => finish(false));
  expect(client.getQueryData(key)).toBe(true);
});
