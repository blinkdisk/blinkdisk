import { cn } from "@blinkdisk/utils/class";

export const navLinkColors =
  "text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground";

export const activeLink =
  "bg-foreground/[0.08] text-foreground hover:bg-foreground/[0.08] dark:bg-foreground/10 dark:hover:bg-foreground/10 font-semibold";

export const activeSubLink = cn(
  activeLink,
  "relative before:pointer-events-none before:absolute before:-left-2.5 before:top-1/2 before:h-5 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-foreground",
);
