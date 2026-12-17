import type { useBackupProgress } from "@desktop/hooks/use-backup-progress";
import { createContext, useContext } from "react";

// Keep the plan, stepper, and current view on the same poll of the vault.
export const OnboardingProgress = createContext<ReturnType<
  typeof useBackupProgress
> | null>(null);

export function useOnboardingProgress() {
  const progress = useContext(OnboardingProgress);
  if (!progress) throw new Error("Onboarding progress is unavailable");
  return progress;
}
