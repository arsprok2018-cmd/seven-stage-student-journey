import { STATUS_LABELS, type Status } from "@/lib/tracker/tasks";
import { cn } from "@/lib/utils";

const STYLES: Record<Status, string> = {
  not_started: "border-border bg-muted text-muted-foreground",
  in_progress: "border-info/30 bg-info/10 text-info",
  waiting: "border-warning/60 bg-warning/20 text-warning-foreground",
  done: "border-success/30 bg-success/10 text-success",
  not_required: "border-dashed border-border bg-transparent text-muted-foreground",
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STYLES[status],
        className,
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
