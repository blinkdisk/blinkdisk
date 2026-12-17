import { useId } from "react";

export type S3CompatibleIconProps = {
  className?: string;
};

export function S3CompatibleIcon({ className }: S3CompatibleIconProps) {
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
      <title>S3 compatible</title>
      <defs>
        <linearGradient id={`${id}-shell`}>
          <stop stopColor="#c93034" />
          <stop offset=".32" stopColor="#ff7461" />
          <stop offset=".66" stopColor="#ff514c" />
          <stop offset="1" stopColor="#c4203c" />
        </linearGradient>
        <linearGradient id={`${id}-inside`} x2="0" y2="1">
          <stop stopColor="#7b1835" />
          <stop offset="1" stopColor="#dc3941" />
        </linearGradient>
      </defs>
      <path
        d="M4 8h24l-3.5 18c-.8 4.2-16.2 4.2-17 0z"
        fill={`url(#${id}-shell)`}
      />
      <ellipse
        cx="16"
        cy="8"
        rx="12"
        ry="4.3"
        fill={`url(#${id}-inside)`}
        stroke="#ff8571"
        strokeWidth="2"
      />
      <path
        d="M5 14c-6 10 17 20 22 0"
        stroke="#74152d"
        strokeOpacity=".36"
        strokeWidth="2.5"
      />
      <path d="M5 13c-6 10 17 20 22 0" stroke="#b6c1d5" strokeWidth="1.7" />
      <path
        d="M10 24q2.5 1 5 .5"
        stroke="#35415b"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="5" cy="13" r="1.7" fill="#e1e9f4" />
      <circle cx="27" cy="13" r="1.7" fill="#e1e9f4" />
    </svg>
  );
}
