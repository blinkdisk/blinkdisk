import { CreateVaultDialog } from "@desktop/components/dialogs/create-vault/index";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({
  creating: false,
  preselected: false,
  onOpenChange: (_open: boolean) => {},
  setIsOpen: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/dialog", () => ({
  Dialog: ({
    children,
    onOpenChange,
  }: {
    children: ReactNode;
    onOpenChange: typeof state.onOpenChange;
  }) => {
    state.onOpenChange = onOpenChange;
    return children;
  },
  DialogContent: ({
    children,
    showCloseButton,
  }: {
    children: ReactNode;
    showCloseButton: boolean;
  }) => <div data-close={showCloseButton}>{children}</div>,
  DialogHeader: "header",
  DialogTitle: "h2",
  DialogDescription: "p",
}));
vi.mock("@desktop/hooks/state/use-create-vault-dialog", () => ({
  useCreateVaultDialog: () => ({
    isOpen: true,
    setIsOpen: state.setIsOpen,
    options: {
      step: "DETAILS",
      provider: "CLOUDBLINK",
      autoSelectedProvider: state.preselected,
    },
  }),
}));
vi.mock("@desktop/hooks/mutations/use-create-vault", () => ({
  useCreatingVault: () => state.creating,
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({}),
}));
vi.mock("@desktop/components/dialogs/create-vault/variant", () => ({
  CreateVaultVariant: () => null,
}));
vi.mock("@desktop/components/dialogs/create-vault/config", () => ({
  CreateVaultConfig: () => null,
}));
vi.mock("@desktop/components/dialogs/create-vault/providers", () => ({
  CreateVaultProviders: () => null,
}));
vi.mock("@desktop/components/dialogs/create-vault/cloudblink-import", () => ({
  ImportVaultProviders: () => null,
}));
vi.mock("@desktop/components/dialogs/create-vault/storage-note", () => ({
  CloudBlinkSetup: ({ children }: { children: () => ReactNode }) => children(),
  CloudBlinkStorageNote: () => null,
}));
vi.mock("@desktop/components/icons/providers", () => ({ providerIcons: {} }));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("@desktop/hooks/use-theme", () => ({
  useTheme: () => ({ dark: false }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@blinkdisk/forms/use-app-form", () => ({ useStore: () => "" }));
vi.mock("@desktop/hooks/forms/use-create-vault-form", () => ({
  useCreateVaultForm: () => ({ AppField: () => null, AppForm: () => null }),
}));

it.each([
  true,
  false,
])("blocks dismiss and storage changes during creation with preselection %s", (preselected) => {
  state.setIsOpen.mockClear();
  state.preselected = preselected;
  const control = (markup: string) =>
    markup
      .match(/<button[^>]*>[\s\S]*?<\/button>/g)
      ?.find((tag) =>
        tag.includes(preselected ? "storage.change" : 'aria-label="back"'),
      );

  state.creating = true;
  const pending = renderToStaticMarkup(<CreateVaultDialog />);
  state.onOpenChange(false);
  expect(state.setIsOpen).not.toHaveBeenCalled();
  expect(pending).toContain('data-close="false"');
  expect(control(pending)).toContain('disabled=""');

  state.creating = false;
  const idle = renderToStaticMarkup(<CreateVaultDialog />);
  state.onOpenChange(false);
  expect(state.setIsOpen).toHaveBeenCalledExactlyOnceWith(false);
  expect(idle).toContain('data-close="true"');
  expect(control(idle)).toBeDefined();
  expect(control(idle)).not.toContain('disabled=""');
});
