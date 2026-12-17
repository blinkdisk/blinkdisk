import { Logo } from "@blinkdisk/components/logo";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Artwork } from "@desktop/components/artwork";
import {
  OnboardingSection,
  useStepHeading,
} from "@desktop/components/onboarding/step";
import { CodeXmlIcon, LockIcon } from "lucide-react";
import type { ReactNode } from "react";
import "@desktop/components/onboarding/welcome-scene.css";

type WelcomeSceneProps = {
  title: string;
  description: string;
  children: ReactNode;
  secondaryAction?: ReactNode;
};

export function WelcomeScene({
  title,
  description,
  children,
  secondaryAction,
}: WelcomeSceneProps) {
  const { t } = useAppTranslation("onboarding.welcome.facts");
  const { heading, descriptionId } = useStepHeading();

  return (
    <main className="welcome-scene relative isolate flex min-h-screen w-full flex-col items-center overflow-hidden px-8 text-center">
      <div
        aria-hidden="true"
        className="scene-valley absolute inset-x-0 bottom-0 -z-10"
      />
      <Logo className="absolute left-9 top-7 h-5" />
      <div className="animate-in fade-in zoom-in-75 flex duration-500 motion-reduce:animate-none">
        <Artwork
          name="folder"
          className="size-[clamp(4rem,13vh,8.5rem)] transition-transform duration-300 motion-safe:hover:-rotate-6 motion-safe:hover:scale-105"
        />
      </div>
      <OnboardingSection className="mt-[clamp(0.75rem,2.4vh,2rem)]">
        <h1
          ref={heading}
          aria-describedby={descriptionId}
          tabIndex={-1}
          className="text-balance text-[clamp(2.5rem,7.5vh,4.75rem)] font-semibold leading-[1.07] tracking-[-0.056em] outline-none"
        >
          {title}
        </h1>
        <p
          id={descriptionId}
          className="text-foreground/75 mx-auto mt-[clamp(0.75rem,2vh,1.375rem)] max-w-[27em] text-balance text-[clamp(1rem,2.35vh,1.25rem)] leading-[1.5] tracking-[-0.02em]"
        >
          {description}
        </p>
      </OnboardingSection>
      <OnboardingSection
        order={2}
        className="mt-[clamp(1.25rem,3.8vh,2.5rem)] flex flex-col items-center gap-2"
      >
        <div className="flex items-center justify-center gap-3">{children}</div>
        {secondaryAction}
      </OnboardingSection>
      <OnboardingSection
        order={3}
        className="text-foreground/70 mt-[clamp(1rem,2.75vh,1.75rem)] flex items-center gap-5 text-[0.8125rem] font-medium"
      >
        <span className="flex items-center gap-1.5">
          <LockIcon className="size-3.5" />
          {t("encrypted")}
        </span>
        <span className="flex items-center gap-1.5">
          <CodeXmlIcon className="size-4" />
          {t("openSource")}
        </span>
      </OnboardingSection>
    </main>
  );
}
