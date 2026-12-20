import { EMOJI_TO_HUE } from "@blinkdisk/constants/emoji";
import type { SourceType } from "@blinkdisk/schemas/source";
import { cn } from "@blinkdisk/utils/class";
import sina from "@desktop/assets/sina.webp";
import { ArrowDownIcon, MonitorIcon, Music2Icon, PlayIcon } from "lucide-react";
import { useId } from "react";

type SourceCardProps = {
  className?: string;
  type?: SourceType;
  emoji?: string;
  size: number;
};

const presets = {
  "📁": { color: "#7263ed", symbol: "document" },
  "📄": { color: "#6289f3", symbol: "document" },
  "📸": { color: "#1ca67c", symbol: "photo" },
  "📷": { color: "#1ca67c", symbol: "photo" },
  "🖼": { color: "#1ca67c", symbol: "photo" },
  "🖥": { color: "#4592e5", symbol: MonitorIcon },
  "🎬": { color: "#e69735", symbol: PlayIcon },
  "🎥": { color: "#e69735", symbol: PlayIcon },
  "🎵": { color: "#e26090", symbol: Music2Icon },
  "📥": { color: "#4b8cdf", symbol: ArrowDownIcon },
} as const;

function getFolderArt(emoji?: string) {
  if (!emoji) return { color: "#6097ef", symbol: null };
  const key = emoji.replaceAll("\uFE0F", "");
  if (Object.hasOwn(presets, key)) return presets[key as keyof typeof presets];

  // The hue table keeps variation selectors only in joined emoji sequences.
  const id = Array.from(emoji.includes("\u200D") ? emoji : key, (char) =>
    char.codePointAt(0)?.toString(16),
  ).join("-");
  const hue = EMOJI_TO_HUE[id as keyof typeof EMOJI_TO_HUE];
  return { color: `hsl(${hue ?? 240} 62% 55%)`, symbol: null };
}

export function SourceCard({
  className,
  type = "directory",
  emoji,
  size,
}: SourceCardProps) {
  const gradient = useId();
  const isFile = type !== "directory";
  const { color, symbol: FolderIcon } = getFolderArt(emoji);
  const marker = (
    <span
      className={cn(
        "absolute inset-x-0 flex h-[36%] items-center justify-center leading-none",
        isFile ? "top-[62.5%] -translate-y-1/2" : "bottom-[13%]",
      )}
      style={{ fontSize: `${size * 0.32}rem` }}
    >
      {FolderIcon && typeof FolderIcon !== "string" ? (
        <FolderIcon
          className="size-[80%]! text-white/95"
          strokeWidth={2.5}
          fill={FolderIcon === PlayIcon ? "currentColor" : "none"}
        />
      ) : emoji && (isFile || !FolderIcon) ? (
        <span className="ph-mask">{emoji}</span>
      ) : null}
    </span>
  );

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-block aspect-square shrink-0 drop-shadow-[0_1px_1px_#15122f24]",
        className,
      )}
      style={{ width: `${size}rem`, color }}
    >
      {isFile ? (
        <svg aria-hidden="true" viewBox="0 0 64 64" fill="currentColor">
          <path d="M17 3h20l17 17v33a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7Z" />
          <path d="M37 3v11a6 6 0 0 0 6 6h11Z" fill="white" opacity=".58" />
          {!emoji && (
            <path
              d="M21 32h22M21 39h22M21 46h13"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
        </svg>
      ) : (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            fill="currentColor"
            className="brightness-83"
          >
            <path d="M3 19a6 6 0 0 1 6-6h13c4 0 5 5 9 5h24a6 6 0 0 1 6 6v27a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z" />
          </svg>
          <span
            className={cn(
              "source-paper absolute left-[20%] top-[15%] h-[54%] w-[60%] overflow-hidden rounded-[10%] bg-white shadow-sm transition-transform duration-300",
              FolderIcon === "photo"
                ? "rotate-[8deg] p-[3%]"
                : "-rotate-[7deg]",
            )}
          >
            {FolderIcon === "photo" ? (
              <img
                src={sina}
                alt=""
                draggable={false}
                className="size-full object-cover"
              />
            ) : (
              <>
                <span className="absolute left-[13%] top-[16%] h-[8%] w-[43%] rounded-full bg-current opacity-65" />
                <span className="absolute left-[13%] top-[34%] h-[7%] w-[74%] rounded-full bg-[#d6daeb]" />
              </>
            )}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="absolute inset-0"
          >
            <defs>
              <linearGradient id={gradient} x2="0" y2="1">
                <stop stopColor="color-mix(in srgb, currentColor 65%, white)" />
                <stop offset="1" stopColor="currentColor" />
              </linearGradient>
            </defs>
            <path
              d="M2 32a5 5 0 0 1 5-5h50a5 5 0 0 1 5 5l-1.6 20a6 6 0 0 1-6 5.5H9.6a6 6 0 0 1-6-5.5Z"
              fill={`url(#${gradient})`}
              stroke="black"
              strokeOpacity=".07"
            />
            <path
              d="M3 31q.5-3 4-3h50q3.5 0 4 3"
              fill="none"
              stroke="white"
              strokeOpacity=".45"
              strokeWidth="1.5"
            />
          </svg>
        </>
      )}
      {marker}
    </span>
  );
}
