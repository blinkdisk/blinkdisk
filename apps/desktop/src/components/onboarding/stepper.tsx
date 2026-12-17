import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import { ONBOARDING_STEPS, type OnboardingStep } from "@desktop/lib/onboarding";

type OnboardingStepperProps = {
  step: OnboardingStep;
  complete?: boolean;
};

export function OnboardingStepper({ step, complete }: OnboardingStepperProps) {
  const { t } = useAppTranslation("onboarding.shell");
  const current = ONBOARDING_STEPS.indexOf(step);

  return (
    <div className="flex flex-1 items-center justify-between gap-3">
      <p
        id="onboarding-step"
        className="text-muted-foreground text-[0.8125rem] font-medium tabular-nums"
      >
        {t("step", { current: current + 1, total: ONBOARDING_STEPS.length })}
      </p>
      <ol className="flex items-center gap-1.5">
        {ONBOARDING_STEPS.map((id, index) => (
          <li
            key={id}
            title={t(`steps.${id}`)}
            aria-current={index === current ? "step" : undefined}
            className="bg-foreground/10 h-1.5 w-8 overflow-hidden rounded-full"
          >
            <span className="sr-only">{t(`steps.${id}`)}</span>
            <span
              className={cn(
                "block h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none",
                complete ? "bg-emerald-500" : "bg-primary",
                index < current || complete
                  ? "w-full"
                  : index === current
                    ? "w-1/2"
                    : "w-0",
              )}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
