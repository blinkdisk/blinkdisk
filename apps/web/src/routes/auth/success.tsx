import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { useClipboard } from "@blinkdisk/hooks/use-clipboard";
import { Button } from "@blinkdisk/ui/button";
import { Input } from "@blinkdisk/ui/input";
import { Trans } from "@blinkdisk/utils/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeading, PageProgress } from "@web/components/page";
import { authClient } from "@web/lib/auth";
import { ArrowRightIcon, CopyIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth/success")({
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();

  const { t } = useAppTranslation("auth.success");
  const { copy } = useClipboard();
  const [code, setLoadedCode] = useState<string | null>();

  useEffect(() => {
    const readCode = () => authClient.electron.getAuthorizationCode();
    const current = readCode();
    if (current) {
      setLoadedCode(current);
      return;
    }

    const interval = setInterval(() => {
      const next = readCode();
      if (!next) return;
      clearInterval(interval);
      clearTimeout(timeout);
      setLoadedCode(next);
    }, 100);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      setLoadedCode(null);
    }, 5000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    // Keep a copy before the redirect consumes the cookie. A development
    // redirect could launch the installed production app instead.
    if (import.meta.env.DEV || !code) return;
    const id = authClient.ensureElectronRedirect();
    return () => clearInterval(id);
  }, [code]);

  const handleCopy = async () => {
    if (!code) return;
    const success = await copy(code);

    if (success)
      toast.success(t("copy.success.title"), {
        description: t("copy.success.description"),
      });
    else
      toast.error(t("copy.error.title"), {
        description: t("copy.error.description"),
      });
  };

  if (code)
    return (
      <>
        <PageHeading illustration="shield" title={t("title")}>
          {t(import.meta.env.DEV ? "manualDescription" : "description")}
        </PageHeading>
        <div className="flex flex-col gap-3">
          <Button onClick={handleCopy}>
            <CopyIcon />
            {t("copy.button")}
          </Button>
          <ManualCode code={code} />
        </div>
      </>
    );

  if (code === undefined)
    return <PageProgress>{t("auth:web.signingIn")}</PageProgress>;

  return (
    <>
      <PageHeading illustration="lantern" title={t("failed.title")}>
        <Trans
          i18nKey="auth:success.failed.description"
          components={[<a key={0} href="mailto:support@blinkdisk.com" />]}
        />
      </PageHeading>
      <Button
        render={<Link to="/auth/login" from="/auth/success" search={search} />}
        nativeButton={false}
      >
        {t("failed.button")}
        <ArrowRightIcon />
      </Button>
    </>
  );
}

function ManualCode({ code }: { code: string }) {
  const { t } = useAppTranslation("auth.web");
  const [visible, setVisible] = useState(false);

  return (
    <div className="ph-no-capture ph-mask flex flex-col items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-foreground"
        aria-expanded={visible}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
        {t(visible ? "hideCode" : "showCode")}
      </Button>
      {visible && (
        <Input
          aria-label={t("code")}
          value={code}
          readOnly
          autoComplete="off"
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
          className="font-mono select-all"
        />
      )}
    </div>
  );
}
