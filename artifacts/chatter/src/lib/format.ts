import { format, isToday, isYesterday, differenceInCalendarDays } from "date-fns";

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return format(d, "HH:mm");
}

export function formatRelative(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Yesterday";
  const diff = differenceInCalendarDays(new Date(), d);
  if (diff < 7) return format(d, "EEE");
  return format(d, "dd/MM/yy");
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
}
