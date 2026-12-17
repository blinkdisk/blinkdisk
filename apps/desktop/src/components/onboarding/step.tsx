import { cn } from "@blinkdisk/utils/class";
import { type ReactNode, useEffect, useId, useRef } from "react";

const enter =
  "animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300 ease-out motion-reduce:animate-none";

const delays = ["delay-0", "delay-75", "delay-150", "delay-200"] as const;

export function useStepHeading() {
  const heading = useRef<HTMLHeadingElement>(null);
  const descriptionId = useId();

  useEffect(() => {
    // Let an autofocus field or a dialog keep focus when present.
    if (document.activeElement !== document.body) return;
    heading.current?.closest("main")?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return { heading, descriptionId };
}

type OnboardingHeadingProps = {
  title: string;
  description: string;
};

export function OnboardingHeading({
  title,
  description,
}: OnboardingHeadingProps) {
  const { heading, descriptionId } = useStepHeading();

  return (
    <div className={enter}>
      <h1
        ref={heading}
        aria-describedby={`onboarding-step ${descriptionId}`}
        tabIndex={-1}
        className="compact:text-[1.625rem] text-balance text-[clamp(1.875rem,2.85vw,2.375rem)] font-semibold leading-[1.14] tracking-[-0.047em] outline-none"
      >
        {title}
      </h1>
      <p
        id={descriptionId}
        className="text-muted-foreground compact:mt-1.5 compact:text-sm compact:leading-5 mt-3 text-pretty leading-relaxed"
      >
        {description}
      </p>
    </div>
  );
}

type OnboardingSectionProps = {
  order?: 1 | 2 | 3;
  className?: string;
  children: ReactNode;
};

export function OnboardingSection({
  order = 1,
  className,
  children,
}: OnboardingSectionProps) {
  return <div className={cn(enter, delays[order], className)}>{children}</div>;
}
