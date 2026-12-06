import { ApiError } from "@/lib/api-client";

export function formatError(err: unknown): string {
  if (err instanceof ApiError) {
    return err.details.join(" • ");
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Something went wrong.";
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortId(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}
