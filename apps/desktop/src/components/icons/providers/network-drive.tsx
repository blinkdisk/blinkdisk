import { useId } from "react";

export type NetworkDriveIconProps = {
  className?: string;
};

export function NetworkDriveIcon({ className }: NetworkDriveIconProps) {
  const id = useId();

  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <title>Network drive</title>
      <defs>
        <linearGradient id={`${id}-enclosure`} x1="0" x2=".8" y2="1">
          <stop stopColor="#92d9e3" />
          <stop offset="1" stopColor="#3595ae" />
        </linearGradient>
        <linearGradient id={`${id}-bay`} x2="0" y2="1">
          <stop stopColor="#48596d" />
          <stop offset="1" stopColor="#172638" />
        </linearGradient>
      </defs>
      <path
        d="M6 27v2h4v-2m12 0v2h4v-2"
        stroke="#5b6b7b"
        strokeLinejoin="round"
      />
      <rect
        x="2.5"
        y="3"
        width="27"
        height="25"
        rx="3.5"
        fill={`url(#${id}-enclosure)`}
        stroke="#448d9f"
        strokeWidth=".75"
      />
      <path d="M5.5 4h21" stroke="#c7fcff" strokeLinecap="round" />
      {[5, 14].map((x) => (
        <g key={x} transform={`translate(${x} 6)`}>
          <rect width="7.5" height="19" rx="1.5" fill={`url(#${id}-bay)`} />
          <rect
            x="2"
            y="2.5"
            width="3.5"
            height="1.5"
            rx=".75"
            fill="#58f5cb"
          />
          <path d="M2 14h3.5M2 16h3.5" stroke="#718496" strokeLinecap="round" />
        </g>
      ))}
      <circle cx="25.5" cy="9" r="1.7" fill="#26465e" />
      <circle cx="25.5" cy="9" r=".9" fill="#cdfcff" />
      <path
        d="M25.5 20v4"
        stroke="#234557"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
