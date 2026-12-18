import { readFileSync } from "node:fs";
import { ZCreateSourceForm } from "@blinkdisk/schemas/source";
import { SourceCard } from "@desktop/components/sources/card";
import { SourceIconPicker } from "@desktop/components/sources/icon-picker";
import type { PropsWithChildren, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type PickerOptions = {
  emojibaseUrl: string;
  locale: string;
  onEmojiSelect: (selection: { emoji: string }) => void;
};

let options: PickerOptions;

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));

// Expose the portal for server rendering while keeping the real Frimousse grid.
vi.mock("@blinkdisk/ui/popover", () => ({
  Popover: ({ children }: PropsWithChildren) => children,
  PopoverTrigger: ({ render }: { render: ReactElement }) => render,
  PopoverContent: ({
    children,
    className,
  }: {
    children: ReactElement<PickerOptions>;
    className: string;
  }) => {
    options = children.props;
    return <section className={className}>{children}</section>;
  },
}));

function renderPicker() {
  const onChange = vi.fn();
  const markup = renderToStaticMarkup(
    <SourceIconPicker emoji="🦦" type="directory" onChange={onChange} />,
  );
  return { markup, onChange };
}

describe("private folder emoji picker", () => {
  it.each([
    ["☺️", 40],
    ["🙂‍↔️", 44],
    ["🩷", 347],
  ] as const)("uses the local Unicode hue for %s", (emoji, hue) => {
    const markup = renderToStaticMarkup(<SourceCard emoji={emoji} size={2} />);
    expect(markup).toContain(`color:hsl(${hue} 62% 55%)`);
    expect(markup).not.toContain("<img");
  });

  it("ignores an open picker's selection if the source is being saved", () => {
    const onChange = vi.fn();
    const markup = renderToStaticMarkup(
      <SourceIconPicker
        emoji="🦦"
        type="directory"
        onChange={onChange}
        disabled
      />,
    );
    options.onEmojiSelect({ emoji: "👩‍💻" });
    expect(onChange).not.toHaveBeenCalled();
    expect(markup).not.toContain('aria-label="clear"');
  });

  it("masks only the chosen emoji and renders native glyphs without image requests", () => {
    const { markup, onChange } = renderPicker();
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>🦦<\/span>/);
    expect(markup).not.toMatch(/ph-no-capture|<(button|section)[^>]*ph-mask/);
    const search = markup.match(/<input[^>]*frimousse-search[^>]*>/)?.[0];
    expect(search).toMatch(/spellcheck="false"/i);
    expect(search).toMatch(/autocomplete="off"/i);
    expect(markup).toMatch(/<button[^>]*frimousse-emoji[^>]*>🙂<\/button>/);
    expect(markup).not.toContain("<img");
    options.onEmojiSelect({ emoji: "👩‍💻" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("👩‍💻");
  });

  it("loads both search files from the app and offers valid folder icons offline", () => {
    renderPicker();
    const localPath = `${options.emojibaseUrl}/${options.locale}`;
    expect(localPath).toBe("./emoji/en");
    function readLocalFile(file: string) {
      return JSON.parse(
        readFileSync(
          new URL(`../../../public/${localPath}/${file}.json`, import.meta.url),
          "utf8",
        ),
      );
    }
    const entries = readLocalFile("data") as {
      emoji: string;
      label: string;
      group: number;
      tags?: string[];
    }[];
    const { groups } = readLocalFile("messages") as {
      groups: { order: number }[];
    };
    const categories = new Set(groups.map((group) => group.order));
    expect(entries.length).toBeGreaterThan(1800);
    expect(new Set(entries.map(({ emoji }) => emoji)).size).toBe(
      entries.length,
    );
    expect(
      entries.filter(
        (entry) =>
          !entry.label ||
          !categories.has(entry.group) ||
          !ZCreateSourceForm.shape.emoji.safeParse(entry.emoji).success,
      ),
    ).toEqual([]);
    expect(entries.find(({ emoji }) => emoji === "📷")?.tags).toContain(
      "photos",
    );
    expect(entries.find(({ emoji }) => emoji === "💾")?.tags).toContain(
      "backup",
    );
  });
});
