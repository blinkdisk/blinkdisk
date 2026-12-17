import { Logo } from "@blinkdisk/components/logo";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { OnboardingPlan } from "@desktop/components/onboarding/plan";
import { OnboardingStepper } from "@desktop/components/onboarding/stepper";
import { getViewStep, type OnboardingView } from "@desktop/lib/onboarding";
import { ArrowLeftIcon, ChevronsRightIcon } from "lucide-react";
import type { ReactNode } from "react";

type OnboardingShellProps = {
  view: OnboardingView | "backup";
  complete?: boolean;
  navigationDisabled?: boolean;
  onBack?: () => void;
  onSkip?: () => void;
  children: ReactNode;
};

export function OnboardingShell({
  view,
  complete,
  navigationDisabled,
  onBack,
  onSkip,
  children,
}: OnboardingShellProps) {
  const { t } = useAppTranslation("onboarding.shell");
  const step = view === "backup" ? "backup" : getViewStep(view);

  const skip = onSkip ? (
    <Button
      variant="ghost"
      size="sm"
      className="text-muted-foreground hover:text-foreground px-3"
      innerClassName="gap-1"
      onClick={onSkip}
      disabled={navigationDisabled}
    >
      {t("skip")}
      <ChevronsRightIcon aria-hidden="true" className="size-4" />
    </Button>
  ) : null;

  if (!step)
    return (
      <div className="relative w-full">
        {children}
        <div className="absolute right-6 top-5">{skip}</div>
      </div>
    );

  return (
    <div className="bg-background text-foreground flex h-screen w-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="compact:hidden flex h-[clamp(3.75rem,9.5vh,5rem)] shrink-0 items-center justify-between pl-9 pr-6">
          <Logo className="h-5" />
          {skip}
        </header>
        <main
          key={view}
          className="compact:pb-3 flex-1 overflow-y-auto px-9 pb-8"
        >
          <div className="mx-auto flex min-h-full w-full max-w-[30rem] flex-col justify-center">
            <div className="compact:min-h-0 compact:pt-3 flex min-h-[min(calc(100vh-7rem),39rem)] flex-col pt-2">
              <div className="compact:mb-3.5 mb-[clamp(1rem,3vh,1.875rem)] flex h-9 shrink-0 items-center gap-3">
                {onBack ? (
                  <Button
                    variant="secondary"
                    size="icon-sm"
                    aria-label={t("back")}
                    onClick={onBack}
                    disabled={navigationDisabled}
                  >
                    <ArrowLeftIcon />
                  </Button>
                ) : null}
                <OnboardingStepper step={step} complete={complete} />
                {skip && (
                  <div className="compact:block -mr-3 hidden">{skip}</div>
                )}
              </div>
              {children}
            </div>
          </div>
        </main>
      </div>
      <aside className="w-[44%] max-w-[42rem] shrink-0 py-4 pr-4">
        <OnboardingPlan step={step} />
      </aside>
    </div>
  );
}
