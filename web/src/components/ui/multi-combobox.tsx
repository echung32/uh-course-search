"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface MultiComboboxOption {
  value: string;
  label: string;
  keywords?: string;
}

interface MultiComboboxProps {
  options: MultiComboboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export function MultiCombobox({
  options,
  value,
  onChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No match.",
  id,
  disabled,
  className,
}: MultiComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  // The selection snapshot taken when the menu opens. Items selected at open
  // time float to the top, so reopening surfaces your current picks first. It's
  // frozen at open (not live `value`) so toggling while open doesn't make rows
  // jump around under the cursor.
  const [pinned, setPinned] = React.useState<Set<string>>(new Set());
  const selectedSet = new Set(value);
  const listId = React.useId();
  const [activeValue, setActiveValue] = React.useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    // Empty query: float the items selected when the menu opened to the top (so
    // reopening surfaces your current picks first), original order otherwise.
    if (q === "") {
      return [
        ...options.filter((o) => pinned.has(o.value)),
        ...options.filter((o) => !pinned.has(o.value)),
      ];
    }
    // With a query, rank by how directly it matches the option's *code* (value)
    // so typing a short code like "OC" surfaces that code first — not unrelated
    // entries whose description merely contains those letters (e.g. typing "oc"
    // matching "DS — …Social…"). Ties keep the original (alphabetical) order.
    const rank = (o: MultiComboboxOption): number => {
      const v = o.value.toLowerCase();
      const l = o.label.toLowerCase();
      if (v === q) return 0;
      if (v.startsWith(q)) return 1;
      if (l.startsWith(q)) return 2;
      if (v.includes(q)) return 3;
      return 4;
    };
    return options
      .filter((o) =>
        `${o.label} ${o.value} ${o.keywords ?? ""}`.toLowerCase().includes(q)
      )
      .map((o, i) => ({ o, i }))
      .sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i)
      .map(({ o }) => o);
  }, [options, q, pinned]);

  const activeIndex = Math.max(0, filtered.findIndex((option) => option.value === activeValue));
  const active = filtered[activeIndex];
  const optionId = (index: number) => `${listId}-${index}`;

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!active || event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      toggle(active.value);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = Math.max(0, Math.min(filtered.length - 1, activeIndex + step));
      setActiveValue(filtered[next].value);
      document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
    }
  }

  const triggerLabel =
    value.length === 0 ? placeholder : `${value.length} selected`;

  function toggle(v: string) {
    onChange(selectedSet.has(v) ? value.filter((x) => x !== v) : [...value, v]);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    // Snapshot the current selection on open so it sorts to the top; clear the
    // search box on close so it reopens clean.
    if (next) setPinned(new Set(value));
    else {
      setQuery("");
      setActiveValue(null);
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "w-full justify-between font-normal",
            value.length === 0 && "text-muted-foreground",
            className
          )}
        >
          <span className="line-clamp-1 text-left">{triggerLabel}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={searchPlaceholder}
        className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-1rem)] p-0"
        align="start"
      >
        <div className="flex items-center gap-2 border-b px-3">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <input
            type="search"
            role="combobox"
            aria-label={searchPlaceholder}
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={active ? optionId(activeIndex) : undefined}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm"
            placeholder={searchPlaceholder}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveValue(null); }}
            onKeyDown={handleKeyDown}
          />
        </div>
        <div id={listId} role="listbox" aria-label="Attributes" aria-multiselectable="true"
          className="max-h-[min(18rem,50dvh)] overflow-y-auto p-1">
          {filtered.map((option, index) => (
            <div role="option" key={option.value} id={optionId(index)}
              aria-selected={selectedSet.has(option.value)}
              className={cn("flex cursor-pointer items-center rounded-sm px-2 py-1.5 text-sm", index === activeIndex && "bg-accent text-accent-foreground outline-solid outline-2 -outline-offset-2 outline-ring")}
              onPointerMove={() => setActiveValue(option.value)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { setActiveValue(option.value); toggle(option.value); }}
            >
              <Check aria-hidden="true" className={cn("mr-2 size-4 shrink-0", !selectedSet.has(option.value) && "invisible")} />
              {option.label}
            </div>
          ))}
        </div>
        {filtered.length === 0 && <p role="status" className="px-3 py-2 text-sm">{emptyText}</p>}
      </PopoverContent>
    </Popover>
  );
}
