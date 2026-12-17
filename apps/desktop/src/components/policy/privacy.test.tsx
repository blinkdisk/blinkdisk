import { Cron } from "@desktop/components/cron";
import { EditExclusionDialog } from "@desktop/components/dialogs/edit-exclusion";
import { defaultVaultPolicy, getDefinedFields } from "@desktop/lib/policy";
import { buildPolicyTree } from "@desktop/lib/policy-target";
import { Route } from "@desktop/routes/$accountId/$vaultId/policies";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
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
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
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
        exclusions: [{ rule: "/secret/file.txt" }],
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

// Expose the contents of portals in server-rendered markup so their own
// capture boundaries are tested independently of the page's ancestor.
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

function expectPrivate(markup: string, pattern: RegExp, count?: number) {
  const tags = markup.match(pattern) ?? [];
  if (count === undefined) expect(tags.length).toBeGreaterThan(0);
  else expect(tags).toHaveLength(count);
  for (const tag of tags) {
    expect(tag).toContain("ph-no-capture");
    expect(tag).toContain("ph-mask");
  }
}

describe("policy privacy", () => {
  it("protects the tree, scope, source name, emoji trigger, paths and advanced rules", () => {
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing policies page");
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>,
    );
    expect(markup).toContain(source.emoji);
    expect(markup).toContain("scope.SOURCE");
    expectPrivate(markup, /<div data-dialog=""[^>]*>/g);
    expectPrivate(markup, /<div[^>]*app-page[^>]*>/g);
    expectPrivate(
      markup,
      /<section[^>]*id="(?:general|files|schedule|compression|retention)"[^>]*>/g,
      5,
    );
    expectPrivate(
      markup,
      /<button[^>]*(?:Personal-device|Local-user|\/Private\/archive)[^>]*>/g,
      5,
    );
    expectPrivate(markup, /<button[^>]*title="change"[^>]*>/g);
    expectPrivate(markup, /<p[^>]*sr-only[^>]*>tree.source /g);
    expect(markup).not.toContain('title="tree.source ');
    expectPrivate(markup, /<div[^>]*title="\/secret\/file.txt"[^>]*>/g);
    expectPrivate(
      markup,
      /<input\b[^>]*value="(?:Private archive|\/Private\/archive|private\.ignore|\.private)"[^>]*>/g,
      4,
    );
  });

  it.each([
    "/secret/file.txt",
    "secret.txt",
    "*.private",
  ])("protects separately mounted exclusion dialogs and the input for %s", (rule) => {
    dialog.initialValue = rule;
    const markup = renderToStaticMarkup(<EditExclusionDialog />);
    expectPrivate(markup, /<div data-dialog=""[^>]*>/g);
    expectPrivate(
      markup,
      /<input[^>]*name="(?:path|pattern|extension)"[^>]*>/g,
    );
    if (rule.startsWith("/")) {
      expectPrivate(markup, /<p[^>]*>preview secret\/file.txt/g);
    }
  });

  it("protects cron selectors, portaled options and comments in imported schedules", () => {
    const render = (value: string) =>
      renderToStaticMarkup(<Cron value={value} setValue={vi.fn()} />);
    const markup = render("0 9 * * *");
    expectPrivate(markup, /<button[^>]*data-slot="select-trigger"[^>]*>/g);
    expectPrivate(markup, /<div data-popup=""[^>]*>/g);
    const options = markup.match(/<div data-option=""[^>]*>/g);
    expect(options?.length).toBeGreaterThan(0);
    for (const option of options ?? [])
      expect(option).toContain("ph-no-capture");
    const raw = render("0 9 * * * # /private/archive");
    expect(raw).toContain("/private/archive");
    expectPrivate(raw, /^<div[^>]*>/g);
  });
});
