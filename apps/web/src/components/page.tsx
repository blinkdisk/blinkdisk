import { Logo } from "@blinkdisk/components/logo";
import { Loader } from "@blinkdisk/ui/loader";
import { cn } from "@blinkdisk/utils/class";
import account from "@web/assets/account.webp";
import journey from "@web/assets/journey.webp";
import type { ReactNode } from "react";

const illustrations = {
  chalet: [account, "left"],
  devices: [account, "center"],
  mailbox: [account, "right"],
  balloon: [journey, "left"],
  shield: [journey, "center"],
  lantern: [journey, "right"],
} as const;

type PageProps = {
  children: ReactNode;
  dark: boolean;
};

export function Page({ children, dark }: PageProps) {
  return (
    <div
      className={cn("web-page bg-background text-foreground", dark && "dark")}
    >
      <Logo className="h-5 self-center sm:self-start" />
      <main className="web-panel">{children}</main>
    </div>
  );
}

type PageHeadingProps = {
  illustration: keyof typeof illustrations;
  title: string;
  children?: ReactNode;
};

export function PageHeading({
  illustration,
  title,
  children,
}: PageHeadingProps) {
  const [image, position] = illustrations[illustration];

  return (
    <header className="flex flex-col items-center text-center">
      <span
        aria-hidden="true"
        className="mb-4 size-[clamp(4rem,9svh,5rem)] bg-no-repeat"
        style={{
          backgroundImage: `url(${image})`,
          backgroundSize: "auto 100%",
          backgroundPosition: position,
        }}
      />
      <h1 className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.045em] sm:text-[2rem]">
        {title}
      </h1>
      {children && (
        <p className="text-muted-foreground mt-2 max-w-sm text-pretty text-[0.9375rem] leading-relaxed">
          {children}
        </p>
      )}
    </header>
  );
}

export function PageProgress({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-4">
      <Loader size={1.75} className="text-accent-foreground" />
      <h1 className="text-center text-xl font-semibold tracking-tight">
        {children}
      </h1>
    </div>
  );
}

export function PageFooter({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground border-t pt-5 text-center text-sm">
      {children}
    </p>
  );
}
