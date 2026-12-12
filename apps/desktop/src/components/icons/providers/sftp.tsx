import { useId } from "react";

export type SftpIconProps = {
  className?: string;
};

export function SftpIcon({ className }: SftpIconProps) {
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
      <title>SFTP</title>
      <defs>
        <linearGradient id={`${id}-folder`} x2=".15" y2="1">
          <stop stopColor="#ffe387" />
          <stop offset="1" stopColor="#f4a226" />
        </linearGradient>
        <linearGradient id={`${id}-lock`} x2=".3" y2="1">
          <stop stopColor="#39dba1" />
          <stop offset="1" stopColor="#03956e" />
        </linearGradient>
      </defs>
      <path
        d="M2 8a3 3 0 0 1 3-3h6c2 0 3 3 5 3h9a3 3 0 0 1 3 3v12H2z"
        fill="#e79422"
      />
      <rect x="4" y="10" width="22" height="9" rx="1" fill="#fff5da" />
      <rect
        x="1.5"
        y="12"
        width="27"
        height="14.5"
        rx="2.5"
        fill={`url(#${id}-folder)`}
        stroke="#ef9b27"
        strokeWidth=".7"
      />
      <path d="M4 13h21" stroke="#ffedb9" strokeLinecap="round" />
      <path d="M20 21v-3a4 4 0 0 1 8 0v3" stroke="#475365" strokeWidth="3" />
      <rect
        x="17"
        y="19"
        width="14"
        height="11"
        rx="2.8"
        fill={`url(#${id}-lock)`}
        stroke="#148967"
        strokeWidth=".75"
      />
      <circle cx="24" cy="23.5" r="1.6" fill="white" />
      <path
        d="M24 24v2.5"
        stroke="white"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
