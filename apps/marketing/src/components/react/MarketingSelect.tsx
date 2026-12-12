import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { useEffect, useRef, useState } from "react";

type Props = {
  name: string;
  items: { label: string; value: string }[];
  defaultValue: string;
};

export default function MarketingSelect({ name, items, defaultValue }: Props) {
  const native = useRef<HTMLSelectElement>(null);
  const [value, setValue] = useState<string | null>(null);

  // The native control works before hydration and keeps the Astro form events.
  useEffect(() => {
    const field = native.current;
    if (!field) return;
    const sync = () => setValue(field.value);
    sync();
    field.addEventListener("input", sync);
    return () => field.removeEventListener("input", sync);
  }, []);

  return (
    <>
      <select
        ref={native}
        id={value === null ? name : undefined}
        name={name}
        hidden={value !== null}
        className="h-11 w-full rounded-lg border border-input bg-secondary px-3 text-sm"
        defaultValue={defaultValue}
      >
        {items.map((item) => (
          <option value={item.value} key={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      {value !== null && (
        <Select
          items={items}
          value={value}
          onValueChange={(next) => {
            const field = native.current;
            if (!field || next === null || next === field.value) return;
            field.value = next;
            field.dispatchEvent(new Event("input", { bubbles: true }));
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }}
        >
          <SelectTrigger
            id={name}
            className="cursor-pointer rounded-xl transition-colors hover:border-primary/50"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            alignItemWithTrigger={false}
            className="max-h-[min(18rem,var(--available-height))] rounded-xl p-1 shadow-lg"
          >
            {items.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                className="cursor-pointer rounded-lg"
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  );
}
