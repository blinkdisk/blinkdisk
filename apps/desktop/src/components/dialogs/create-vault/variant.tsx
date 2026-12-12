import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@blinkdisk/ui/card";
import { Artwork } from "@desktop/components/artwork";
import { CloudBlinkStorageNote } from "@desktop/components/dialogs/create-vault/storage-note";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useStartCloudBlink } from "@desktop/hooks/use-start-cloudblink";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";

export type CreateVaultVariantProps = {
  selectCloud: () => void;
  selectCustom: () => void;
};

export function CreateVaultVariant({
  selectCloud,
  selectCustom,
}: CreateVaultVariantProps) {
  const { t } = useAppTranslation("vault.createDialog.variant");
  const { isOnlineAccount } = useAccountId();
  const { startCloudBlink, hasAccounts } = useStartCloudBlink();

  return (
    <div className="grid grid-cols-2 gap-4">
      <Card className="group border-primary/20 from-accent/75 to-card bg-linear-to-br min-w-0 rounded-2xl border py-5 ring-0">
        <CardHeader className="px-5">
          <div className="flex w-full items-start justify-between">
            <Artwork
              name="cloud"
              className="size-21 -ml-1 transition-transform duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-3"
            />
            <a
              className="text-muted-foreground hover:text-foreground flex items-center gap-1 rounded-md py-1 text-xs font-medium"
              href={`${process.env.MARKETING_URL}/cloudblink?ref=desktop`}
              target="_blank"
              rel="noreferrer"
            >
              {t("cloudblink.readMore")}
              <ArrowUpRightIcon className="size-3.5" />
            </a>
          </div>
          <CardTitle className="mt-3 text-lg font-semibold tracking-tight">
            <h3>{t("vault:providers.CLOUDBLINK.name")}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground mt-1 flex-1 px-5 pb-0 leading-5">
          <p>{t("cloudblink.description")}</p>
        </CardContent>
        <CardFooter className="flex-col items-start px-5 pb-5">
          <p className="text-accent-foreground my-4 text-[13px] font-medium">
            <CloudBlinkStorageNote />
          </p>
          <Button
            className="w-full"
            onClick={isOnlineAccount ? selectCloud : startCloudBlink}
          >
            {isOnlineAccount
              ? t("cloudblink.continue")
              : hasAccounts
                ? t("cloudblink.selectAccount")
                : t("cloudblink.signIn")}
            <ArrowRightIcon />
          </Button>
        </CardFooter>
      </Card>
      <Card className="group bg-muted min-w-0 rounded-2xl border py-5 ring-0">
        <CardHeader className="px-5">
          <Artwork
            name="drive"
            className="size-21 -ml-1 transition-transform duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:-rotate-3"
          />
          <CardTitle className="mt-3 text-lg font-semibold tracking-tight">
            <h3>{t("custom.title")}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground mt-1 flex-1 px-5 pb-0 leading-5">
          <p>{t("custom.description")}</p>
        </CardContent>
        <CardFooter className="flex-col items-start px-5 pb-5">
          <p className="my-4 text-[13px] font-medium">{t("custom.free")}</p>
          <Button className="w-full" variant="secondary" onClick={selectCustom}>
            {t("custom.button")}
            <ArrowRightIcon />
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
