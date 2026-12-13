import { Badge } from "@/components/ui/badge";

const LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  NEEDS_INFORMATION: "Needs Info",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  ON_HOLD: "On Hold",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REJECTED: "Rejected",
};

export function StatusBadge({
  status,
  overdue,
}: {
  status: string;
  overdue?: boolean;
}) {
  const variant =
    status === "REJECTED" || overdue
      ? "destructive"
      : status === "CLOSED" || status === "RESOLVED"
        ? "default"
        : status === "NEEDS_INFORMATION" || status === "ON_HOLD"
          ? "secondary"
          : "outline";

  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge variant={variant}>{LABELS[status] || status}</Badge>
      {overdue && <Badge variant="destructive">Overdue</Badge>}
    </span>
  );
}
