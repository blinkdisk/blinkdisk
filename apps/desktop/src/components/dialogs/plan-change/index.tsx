import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import {
  formatPlanSize,
  formatPrice,
  type getPlanChangeAction,
  getPlanPrice,
} from "@desktop/components/subscriptions/price";
import { useChangePlanForm } from "@desktop/hooks/forms/use-change-plan-form";

export type PlanChange = {
  action: ReturnType<typeof getPlanChangeAction>;
  priceId: string;
  currentPriceId: string;
};

type PlanChangeDialogProps = {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  change?: PlanChange;
};

export function PlanChangeDialog({
  isOpen,
  setIsOpen,
  change,
}: PlanChangeDialogProps) {
  const { t } = useAppTranslation("subscription.subscriptionChangeDialog");
  const form = useChangePlanForm({ priceId: change?.priceId });
  const current = getPlanPrice(change?.currentPriceId);
  const next = getPlanPrice(change?.priceId);
  if (!current || !next || !change || current.price.id === next.price.id)
    return null;
  const { action } = change;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onClosed={() => form.reset()}
    >
      <DialogContent className="max-w-[29rem] gap-5">
        <DialogHeader className="pr-7">
          <DialogTitle>{t(`${action}.title`)}</DialogTitle>
          <DialogDescription>{t(`${action}.description`)}</DialogDescription>
        </DialogHeader>
        <div className="bg-muted flex items-center gap-3 rounded-xl p-4">
          <Artwork name="cloud" className="size-12" />
          <dl className="grid flex-1 gap-2 text-[13px]">
            {[current, next].map((item, index) => (
              <div
                key={item.price.id}
                className="flex flex-wrap items-baseline justify-between gap-x-3"
              >
                <dt className="text-muted-foreground">
                  {t(index === 0 ? "current" : "next")}
                </dt>
                <dd
                  className={
                    index === 0 ? "text-muted-foreground" : "font-semibold"
                  }
                >
                  {formatPlanSize(item.plan)} ·{" "}
                  {t(`rate.${item.price.period.toLowerCase()}`, {
                    amount: formatPrice(item.price.amount, item.price.currency),
                  })}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-muted-foreground text-sm">{t("info")}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit(e);
          }}
          className="flex flex-col gap-5"
        >
          <form.AppField name="confirmed">
            {(field) => (
              <field.Checkbox
                label={{
                  title: t("confirmation"),
                  labelClassName: "text-sm font-normal",
                }}
              />
            )}
          </form.AppField>
          <form.AppForm>
            <form.Submit>{t(`${action}.submit`)}</form.Submit>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}
