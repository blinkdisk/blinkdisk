export type UsbIconProps = {
  className?: string;
};

export function UsbIcon({ className }: UsbIconProps) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <title>USB stick</title>
      <defs>
        <linearGradient id="usb-metal">
          <stop stopColor="#9ca9bf" />
          <stop offset=".52" stopColor="#e3ebf5" />
          <stop offset="1" stopColor="#adb9cd" />
        </linearGradient>
        <linearGradient id="usb-casing">
          <stop stopColor="#e97a21" />
          <stop offset=".22" stopColor="#ffba54" />
          <stop offset=".75" stopColor="#ff973b" />
          <stop offset="1" stopColor="#e85514" />
        </linearGradient>
      </defs>
      <g transform="rotate(42 16 16)">
        <rect
          x="10.5"
          y="1"
          width="11"
          height="11"
          rx="1"
          fill="url(#usb-metal)"
          stroke="#8591a5"
          strokeWidth=".8"
        />
        <path d="M12.5 4H15v3h-2.5zm4.5 0h2.5v3H17z" fill="#42516a" />
        <rect
          x="8"
          y="10"
          width="16"
          height="21"
          rx="4"
          fill="url(#usb-casing)"
        />
        <path d="M11 11h10" stroke="#ffe0a6" strokeLinecap="round" />
        <rect
          x="12"
          y="25"
          width="8"
          height="3"
          rx="1.5"
          fill="#663921"
          stroke="#ffce8f"
          strokeWidth=".8"
        />
        <path
          d="M16 14v4"
          stroke="#fff0b8"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
