import { useId } from "react";

export type ExternalDriveIconProps = {
  className?: string;
};

export function ExternalDriveIcon({ className }: ExternalDriveIconProps) {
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
      <title>External drive</title>
      <defs>
        <linearGradient id={`${id}-case`} x2="0.35" y2="1">
          <stop stopColor="#f4f8ff" />
          <stop offset=".65" stopColor="#bcc7d6" />
          <stop offset="1" stopColor="#e9f1fb" />
        </linearGradient>
        <linearGradient id={`${id}-panel`} x2="0" y2="1">
          <stop stopColor="#606c80" />
          <stop offset="1" stopColor="#242e42" />
        </linearGradient>
      </defs>
      <path
        d="M2 19 5.5 7.5C6 6 7 5 9 5h14c2 0 3 1 3.5 2.5L30 19v4a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z"
        fill={`url(#${id}-case)`}
        stroke="#94a2b8"
      />
      <path d="M8 6.5h16" stroke="white" strokeLinecap="round" />
      <rect
        x="2"
        y="17"
        width="28"
        height="10"
        rx="3.5"
        fill={`url(#${id}-panel)`}
      />
      <rect
        x="5.5"
        y="20.5"
        width="10"
        height="3.5"
        rx="1.75"
        fill="#121a28"
        stroke="#738095"
        strokeWidth=".8"
      />
      <circle cx="25" cy="22" r="2.7" fill="#24eda4" opacity=".18" />
      <circle cx="25" cy="22" r="1.55" fill="#63ffb4" />
    </svg>
  );
}
