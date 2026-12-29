import { ExternalLink, MapPin } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { mapLinks } from "@/lib/mapLinks";

/**
 * A meeting's room, as a button offering its building in Google or Apple Maps.
 * Plain text when the building has no known position (see mapLinks).
 */
export function LocationLink({
  building,
  room,
  label,
}: {
  building: string | null;
  room: string | null;
  /** The visible text, e.g. `BIL 152`. */
  label: string;
}) {
  const links = mapLinks(building, room);
  if (!links) return <>{label}</>;

  return (
    <Popover>
      {/* Clicks stop here (and in the menu, which React still bubbles through
          this tree) so they don't also toggle the results row underneath. */}
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: open in maps`}
          onClick={(event) => event.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1 rounded text-left underline decoration-dotted underline-offset-2"
        >
          {label}
          <MapPin aria-hidden="true" className="size-3 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={links.name}
        className="w-auto max-w-[calc(100vw-2rem)] p-2 text-sm"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="px-2 py-1 font-medium">{links.name}</p>
        <MapsLink href={links.google}>Open in Google Maps</MapsLink>
        <MapsLink href={links.apple}>Open in Apple Maps</MapsLink>
      </PopoverContent>
    </Popover>
  );
}

function MapsLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-accent hover:text-accent-foreground"
    >
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </a>
  );
}
