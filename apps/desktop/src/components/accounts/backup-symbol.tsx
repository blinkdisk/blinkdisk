import type { summarizeBackupHealth } from "@desktop/lib/backup-health";
import { CheckIcon, Clock3Icon, UnplugIcon } from "lucide-react";
import { useId } from "react";
import "./backup-symbol.css";

type Status = ReturnType<typeof summarizeBackupHealth>["state"] | "paused";

function StatusGlyph({ state }: { state: Status }) {
  switch (state) {
    case "excellent":
      return <CheckIcon x={-10} y={-9.5} size={20} strokeWidth={3.5} />;
    case "running":
      return (
        <g className="backup-transfer" fill="currentColor">
          <circle cx="-6" r="1.85" />
          <circle r="1.85" />
          <circle cx="6" r="1.85" />
        </g>
      );
    case "paused":
    case "policyPaused":
      return (
        <path
          d="M-3.75 -5v10M3.75 -5v10"
          stroke="currentColor"
          strokeWidth="3.5"
        />
      );
    case "pending":
      return <Clock3Icon x={-9} y={-9} size={18} strokeWidth={2.6} />;
    case "unavailable":
      return <UnplugIcon x={-9} y={-9} size={18} strokeWidth={2.4} />;
    case "empty":
      return (
        <path d="M-6 0H6M0 -6V6" stroke="currentColor" strokeWidth="2.6" />
      );
    case "backupErrors":
    case "incomplete":
      return <path d="M0 -6V1M0 6v.05" stroke="currentColor" strokeWidth="3" />;
  }
}

export function BackupLogo({ state }: { state: Status }) {
  const gradient = useId();

  return (
    <svg
      aria-hidden="true"
      className="backup-symbol"
      data-status={state}
      viewBox="0 0 58 58"
      fill="none"
    >
      <defs>
        <linearGradient id={gradient} x1="25%" x2="95%" y2="95%">
          <stop stopColor="var(--symbol-light)" />
          <stop offset=".45" stopColor="var(--symbol-base)" />
          <stop offset="1" stopColor="var(--symbol-dark)" />
        </linearGradient>
      </defs>
      <rect
        x="5"
        y="15"
        width="28"
        height="28"
        rx="5.25"
        transform="rotate(45 19 29)"
        stroke="currentColor"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeDasharray="3.8 7.65"
        opacity={state === "excellent" ? 1 : 0.72}
      />
      <rect
        x="20.25"
        y="13.75"
        width="30.5"
        height="30.5"
        rx="6.5"
        transform="rotate(45 35.5 29)"
        fill={`url(#${gradient})`}
        stroke="var(--symbol-light)"
        strokeWidth=".6"
      />
      <g
        transform="translate(35.5 29)"
        color="var(--symbol-ink)"
        strokeLinecap="round"
      >
        <StatusGlyph state={state} />
      </g>
    </svg>
  );
}
