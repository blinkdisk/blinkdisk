import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@blinkdisk/ui/combobox";
import { ArrowRightIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";

type Option = { value: string; label: string };
type ChoiceProps = {
  id: string;
  tools: Option[];
  label: string;
  selected?: Option | null;
  onSelect: (option: Option | null) => void;
  placeholder?: string;
};

function Choice({
  id,
  tools,
  label,
  selected,
  onSelect,
  placeholder = "Search by name…",
}: ChoiceProps) {
  return (
    <Combobox<Option> items={tools} value={selected} onValueChange={onSelect}>
      <ComboboxInput
        id={id}
        className="h-12 w-full rounded-xl [&_input]:text-ellipsis"
        aria-label={label}
        placeholder={placeholder}
      />
      <ComboboxContent>
        <ComboboxEmpty>No matches</ComboboxEmpty>
        <ComboboxList>
          {(item) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

type SelectorProps = { tools: Option[]; selectedSlugs: string[] };

export function ToolSelector({
  tools,
  selectedSlugs,
  index,
}: SelectorProps & { index: number }) {
  const remaining = selectedSlugs.filter((_, i) => i !== index);
  const available = tools.filter((tool) => !selectedSlugs.includes(tool.value));
  return (
    <div className="flex items-center justify-end gap-2">
      {available.length > 0 && (
        <Choice
          tools={available}
          id={`replace-tool-${index}`}
          label="Replace tool"
          placeholder="Replace tool…"
          onSelect={(item) => {
            if (!item) return;
            const updated = [...selectedSlugs];
            updated[index] = item.value;
            window.location.href = `/compare/${updated.join("-vs-")}`;
          }}
        />
      )}
      <a
        className="border-input text-muted-foreground hover:bg-accent hover:text-foreground grid size-12 shrink-0 place-items-center rounded-xl border transition-colors"
        href={
          remaining.length ? `/compare/${remaining.join("-vs-")}` : "/compare"
        }
        aria-label="Remove from comparison"
      >
        <XIcon className="size-4" />
      </a>
    </div>
  );
}

export function AddToolButton({ tools, selectedSlugs }: SelectorProps) {
  const available = tools.filter((tool) => !selectedSlugs.includes(tool.value));
  return (
    <div className="border-primary/30 bg-primary/5 flex h-full min-h-64 flex-col items-center justify-center gap-4 rounded-3xl border border-dashed p-6">
      <div className="bg-primary/10 text-primary border-primary/20 flex size-12 items-center justify-center rounded-xl border">
        <PlusIcon className="size-6" />
      </div>
      <h3 className="text-xl font-semibold">Add another tool</h3>
      <Choice
        tools={available}
        id="add-tool"
        label="Add a tool"
        onSelect={(item) => {
          if (item)
            window.location.href = `/compare/${[...selectedSlugs, item.value].join("-vs-")}`;
        }}
      />
    </div>
  );
}

export function ComparisonBuilder({ tools }: { tools: Option[] }) {
  const [first, setFirst] = useState<Option | null>(
    tools.find((tool) => tool.value === "blinkdisk") ?? null,
  );
  const [second, setSecond] = useState<Option | null>(null);
  return (
    <div className="panel grid items-end gap-5 p-5 sm:p-8 lg:grid-cols-[1fr_1fr_auto]">
      <div className="min-w-0">
        <label className="mb-2 block text-sm font-medium" htmlFor="first-tool">
          First tool
        </label>
        <Choice
          id="first-tool"
          tools={tools.filter((tool) => tool !== second)}
          label="First tool"
          selected={first}
          onSelect={setFirst}
        />
      </div>
      <div className="min-w-0">
        <label className="mb-2 block text-sm font-medium" htmlFor="second-tool">
          Second tool
        </label>
        <Choice
          id="second-tool"
          tools={tools.filter((tool) => tool !== first)}
          label="Second tool"
          selected={second}
          onSelect={setSecond}
        />
      </div>
      <a
        className="action primary-action min-h-12! aria-disabled:cursor-default! aria-disabled:opacity-55"
        aria-disabled={!first || !second}
        href={
          first && second
            ? `/compare/${first.value}-vs-${second.value}`
            : undefined
        }
      >
        Compare <ArrowRightIcon size={18} />
      </a>
    </div>
  );
}
