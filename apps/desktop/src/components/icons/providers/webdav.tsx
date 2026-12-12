import { useId } from "react";

export type WebdavIconProps = {
  className?: string;
};

export function WebdavIcon({ className }: WebdavIconProps) {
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
      <title>WebDAV</title>
      <defs>
        <radialGradient id={id} cx=".3" cy=".2" r=".85">
          <stop stopColor="#52e1eb" />
          <stop offset=".6" stopColor="#149dd2" />
          <stop offset="1" stopColor="#375bba" />
        </radialGradient>
      </defs>
      <circle cx="14.5" cy="15" r="13" fill={`url(#${id})`} />
      <g stroke="#d4ffff" strokeWidth="1.25" opacity=".9">
        <ellipse cx="14.5" cy="15" rx="6" ry="12.5" />
        <path d="M4 8q10.5 4 21 0M4 22q10.5-4 21 0M2 15h25" />
      </g>
      <rect
        x="14"
        y="17"
        width="17"
        height="13"
        rx="4"
        fill="#4744ae"
        stroke="#918bfc"
        strokeWidth=".8"
      />
      <path
        d="M18 21.5h9l-2-2m2 6h-9l2 2"
        stroke="white"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
