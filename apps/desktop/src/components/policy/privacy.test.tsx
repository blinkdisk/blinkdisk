// @vitest-environment jsdom

import { Cron } from "@desktop/components/cron";
import { EditExclusionDialog } from "@desktop/components/dialogs/edit-exclusion";
import { PolicyPauseAction } from "@desktop/components/policy/pause";
import { defaultVaultPolicy, getDefinedFields } from "@desktop/lib/policy";
import { buildPolicyTree } from "@desktop/lib/policy-target";
import { Route } from "@desktop/routes/$accountId/$vaultId/policies";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const source = {
  name: "Private archive",
  emoji: "🦦",
  source: {
    host: "Personal-device",
    userName: "Local-user",
    path: "/Private/archive",
  },
};
const dialog = { initialValue: "", root: source.source.path, canBrowse: true };

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    language: "en",
    t: (key: string, values = {}) =>
      key === "editor.save"
        ? "Save changes"
        : [key, ...Object.values(values)].join(" "),
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useParams: () => ({ accountId: "test", vaultId: "test" }),
    useSearch: () => ({
      kind: "SOURCE",
      hostName: source.source.host,
      userName: source.source.userName,
      policyPath: source.source.path,
    }),
    useNavigate: () => vi.fn(),
  }),
}));
vi.mock("@desktop/hooks/queries/core/use-policy-tree", () => ({
  usePolicyTree: () => ({
    data: buildPolicyTree({ policies: [], sources: [source] }),
  }),
}));
vi.mock("@desktop/hooks/queries/core/use-policy", () => ({
  usePolicy: () => {
    const policy = {
      ...defaultVaultPolicy,
      name: source.name,
      emoji: source.emoji,
      files: {
        exclusions: [
          { rule: "/secret/file.txt" },
          { rule: "*.private" },
          { rule: "Save changes" },
          { rule: "C:\\outside\\file.txt" },
        ],
        exclusionRuleFiles: [{ filename: "private.ignore" }],
      },
      compression: {
        ...defaultVaultPolicy.compression,
        extensionDenylist: [".private"],
      },
    };
    return {
      data: {
        defined: policy,
        effective: policy,
        definedFields: getDefinedFields(policy),
        pauseOrigin: {
          kind: "USER",
          hostName: source.source.host,
          userName: source.source.userName,
        },
      },
    };
  },
}));
vi.mock("@desktop/hooks/queries/core/use-source-list", () => ({
  useSourceList: () => ({ data: [source] }),
}));
vi.mock("@desktop/hooks/use-source", () => ({ useSource: () => ({}) }));
vi.mock("@desktop/hooks/use-account-id", () => ({ useAccountId: () => ({}) }));
vi.mock("@desktop/hooks/use-vault-id", () => ({ useVaultId: () => ({}) }));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({ data: { name: "Vault" } }),
}));
vi.mock("@desktop/hooks/use-local-profile", () => ({
  useLocalProfile: () => ({}),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => ["advanced", vi.fn()],
}));
vi.mock("@desktop/hooks/mutations/core/use-update-policy", () => ({
  useUpdatePolicy: () => ({}),
}));
vi.mock("@desktop/hooks/mutations/core/use-delete-policy", () => ({
  useDeletePolicy: () => ({}),
}));
vi.mock(
  "@desktop/hooks/mutations/core/use-activate-source-draft-policy",
  () => ({
    useActivateSourceDraftPolicy: () => ({}),
  }),
);
vi.mock("@desktop/hooks/state/use-edit-exclusion-dialog", () => ({
  useEditExclusionDialog: () => ({
    isOpen: true,
    options: dialog,
    setIsOpen: vi.fn(),
  }),
}));

// Include portal content in the server-rendered markup.
type ContentProps = PropsWithChildren<{ className?: string }>;
vi.mock("@blinkdisk/ui/dialog", () => {
  const Pass = ({ children }: ContentProps) => children;
  return {
    Dialog: Pass,
    DialogContent: ({ children, className }: ContentProps) => (
      <div data-dialog="" className={className}>
        {children}
      </div>
    ),
    DialogHeader: Pass,
    DialogTitle: Pass,
    DialogDescription: Pass,
    DialogFooter: Pass,
  };
});
vi.mock("@blinkdisk/ui/select", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@blinkdisk/ui/select")>()),
  SelectContent: ({ children, className }: ContentProps) => (
    <div data-popup="" className={className}>
      {children}
    </div>
  ),
  SelectItem: ({ children, className }: ContentProps) => (
    <div data-option="" className={className}>
      {children}
    </div>
  ),
}));

function renderPolicyUI(content: ReactNode) {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(content);
  expect(page.querySelector(".ph-no-capture")).toBeNull();
  const masked = Array.from(page.querySelectorAll(".ph-mask"), (node) => {
    expect(node.childElementCount).toBe(0);
    node.remove();
    return node.textContent;
  });
  return { page, masked };
}

describe("policy privacy", () => {
  it("masks private values while leaving the policy editor, tree and pause dialog readable", () => {
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing policies page");
    const { page, masked } = renderPolicyUI(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>,
    );

    const { host, userName, path } = source.source;
    const privateValues = [
      host,
      userName,
      source.name,
      source.emoji,
      path,
      "secret/file.txt",
      "private",
      "C:\\outside\\file.txt",
    ];
    expect(masked).toEqual(
      expect.arrayContaining([
        ...privateValues,
        `tree.source ${path} ${userName} ${host}`,
        `scope.SOURCE ${source.name}`,
        `profile ${userName} ${host}`,
        `inherited.USER ${userName} ${host}`,
        `exclusions.broken.descriptionOutside ${path}`,
      ]),
    );
    for (const value of privateValues) {
      expect(page.textContent).not.toContain(value);
    }

    // The exclusion pattern and the submit button have identical text.
    expect(masked).toContain("Save changes");
    expect(page.querySelector("#files")?.textContent).not.toContain(
      "Save changes",
    );
    for (const [selector, label] of Object.entries({
      aside: "tree.vault",
      "[data-dialog]": "confirm",
      "#schedule": "paused",
      "#files": "exclusions.add",
      "#compression": "algorithm.label",
      "#retention": "latest.label",
      "#general": "name.label",
      'button[type="submit"]': "Save changes",
    })) {
      expect(page.querySelector(selector)?.textContent).toContain(label);
    }
    for (const value of [source.name, path, "private.ignore", ".private"]) {
      expect(page.querySelector(`input[value="${value}"]`)).not.toBeNull();
    }
  });

  it("masks the device in the profile pause description while leaving restore guidance visible", () => {
    const { host, userName } = source.source;
    const { page, masked } = renderPolicyUI(
      <QueryClientProvider client={new QueryClient()}>
        <PolicyPauseAction
          target={{ kind: "USER", hostName: host, userName }}
        />
      </QueryClientProvider>,
    );
    expect(masked).toContain(`description.USER ${host}`);
    expect(masked).toContain(`scope.USER ${userName}`);
    expect(page.textContent).toContain("restores");
  });

  it.each([
    "/secret/file.txt",
    "secret.txt",
    "*.private",
  ])("keeps the exclusion editor visible and masks the preview for %s", (rule) => {
    dialog.initialValue = rule;
    const { page, masked } = renderPolicyUI(<EditExclusionDialog />);
    expect(page.querySelector("[data-dialog]")?.textContent).toContain("save");
    expect(
      page.querySelector(
        'input[name="path"], input[name="pattern"], input[name="extension"]',
      ),
    ).not.toBeNull();
    expect(page.textContent).not.toContain("secret");
    expect(page.textContent).not.toContain("private");
    if (rule.startsWith("/")) {
      expect(masked).toContain(`path.description ${source.source.path}`);
      expect(masked).toContain("preview secret/file.txt");
    }
  });

  it("leaves cron selectors and their options readable and masks raw imported schedules", () => {
    const render = (value: string) =>
      renderPolicyUI(<Cron value={value} setValue={vi.fn()} />);
    const { page, masked } = render("0 9 * * *");
    expect(masked).toEqual([]);
    expect(page.querySelector('[data-slot="select-trigger"]')).not.toBeNull();
    expect(page.querySelector("[data-popup] [data-option]")).not.toBeNull();

    const rule = "0 9 * * * # /private/archive";
    const raw = render(rule);
    expect(raw.masked).toEqual([rule]);
    expect(raw.page.textContent).toContain("policy:schedule.cron.unsupported");
    expect(raw.page.textContent).not.toContain("/private/archive");
  });
});
