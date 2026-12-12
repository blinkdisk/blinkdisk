import { useId } from "react";

export type InternalDriveIconProps = {
  className?: string;
};

export function InternalDriveIcon({ className }: InternalDriveIconProps) {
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
      <title>This computer</title>
      <defs>
        <linearGradient id={`${id}-sky`} x1=".7" x2=".35" y2="1">
          <stop stopColor="#695df4" />
          <stop offset=".47" stopColor="#c292fd" />
          <stop offset="1" stopColor="#ffc28a" />
        </linearGradient>
        <linearGradient id={`${id}-base`} x2="0" y2="1">
          <stop stopColor="#e2e8f4" />
          <stop offset="1" stopColor="#97a4b8" />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="5"
        width="26"
        height="19"
        rx="2.5"
        fill="#24273c"
        stroke="#93a0b6"
      />
      <rect
        x="5"
        y="7"
        width="22"
        height="15"
        rx="1"
        fill={`url(#${id}-sky)`}
      />
      <circle cx="20.5" cy="13" r="2.6" fill="#fff1d2" />
      <path d="M5 18q3-1.6 6-5 5.5 5 16 6v3H5z" fill="#9651c6" />
      <path d="M5 20c8 0 14-1 22-6v8H5z" fill="#5c3ed3" />
      <path
        d="M1 23h30v1a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3z"
        fill={`url(#${id}-base)`}
        stroke="#909eb2"
        strokeWidth=".75"
      />
      <path
        d="M12 23h8c0 1.2-.8 1.7-2 1.7h-4c-1.2 0-2-.5-2-1.7"
        fill="#77849c"
      />
    </svg>
  );
}
