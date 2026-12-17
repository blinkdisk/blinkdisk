import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Loader } from "@blinkdisk/ui/loader";
import { Artwork } from "@desktop/components/artwork";
import { pasteAuthorizationCode } from "@desktop/components/dialogs/auth/code";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  ClipboardPasteIcon,
} from "lucide-react";
import { usePostHog } from "posthog-js/react";
import { useEffect, useRef, useState } from "react";

type AuthError =
  | "clipboardEmpty"
  | "invalidClipboard"
  | "invalidCode"
  | "networkError"
  | "unexpectedError";

export function AuthDialog() {
  const { t } = useAppTranslation("auth.dialog");
  const { isOpen, browserFailed, page, intent, setIsOpen, openAuthDialog } =
    useAuthDialog();
  const posthog = usePostHog();

  const titleRef = useRef<HTMLHeadingElement>(null);
  const attempt = useRef(0);
  const [pending, setPending] = useState<"browser" | "paste" | null>(null);
  const [codeError, setCodeError] = useState<AuthError | null>(null);
  const error = codeError ?? (browserFailed ? "browserFailed" : null);

  useEffect(() => {
    if (!isOpen) {
      attempt.current++;
      setPending(null);
    }
  }, [isOpen]);

  async function reopen() {
    const request = ++attempt.current;
    setCodeError(null);
    setPending("browser");
    try {
      await openAuthDialog(page);
    } finally {
      if (request === attempt.current) setPending(null);
    }
  }

  async function handlePasteCode() {
    const request = ++attempt.current;
    const isCurrent = () => request === attempt.current;
    setCodeError(null);
    setPending("paste");

    const result = await pasteAuthorizationCode(isCurrent);
    if (!isCurrent()) return;
    setPending(null);
    // AuthListener closes a successful attempt when Electron announces the account.
    if (!result || result.ok) return;

    const { reason } = result;
    setCodeError(reason);
    posthog.capture("desktop_login_failed", { reason, method: "paste" });
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) attempt.current++;
        setIsOpen(open);
      }}
      onClosed={() => setCodeError(null)}
    >
      <DialogContent
        initialFocus={titleRef}
        className="ph-no-capture ph-mask w-116 gap-5 p-7 compact:gap-4 compact:py-5"
      >
        <DialogHeader className="items-center text-center">
          <Artwork
            name="send"
            className="mb-1 size-20 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-75 duration-300 compact:size-16"
          />
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-[22px] outline-none"
          >
            {t(`${page}.title`)}
          </DialogTitle>
          <DialogDescription className="max-w-86 text-balance leading-5">
            {intent === "cloudblink-import"
              ? t("login.cloudBlinkImport")
              : t(`${page}.description`)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          {error ? (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle className="line-clamp-none">
                {t(`error.${error}.title`)}
              </AlertTitle>
              <AlertDescription className="text-[13px] leading-5">
                {t(`error.${error}.description`)}
              </AlertDescription>
            </Alert>
          ) : (
            <p
              role="status"
              className="text-accent-foreground flex items-center justify-center gap-2 text-[13px] font-medium"
            >
              <Loader small />
              {t(pending === "paste" ? "waiting.checking" : "waiting.title")}
            </p>
          )}
          <Button
            onClick={reopen}
            disabled={!!pending}
            loading={pending === "browser"}
            variant={
              browserFailed || codeError === "invalidCode"
                ? "default"
                : "secondary"
            }
          >
            {t("reopen")}
            <ArrowUpRightIcon />
          </Button>
        </div>
        <div className="flex items-center gap-4 border-t pt-5 compact:pt-4">
          <p className="text-muted-foreground flex-1 text-[13px] leading-5 text-pretty">
            {t("waiting.description")}
          </p>
          <Button
            className="ph-no-capture ph-mask"
            onClick={handlePasteCode}
            disabled={!!pending}
            loading={pending === "paste"}
            variant={
              codeError && codeError !== "invalidCode" && !browserFailed
                ? "default"
                : "secondary"
            }
            size="sm"
          >
            <ClipboardPasteIcon />
            {t("paste")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
