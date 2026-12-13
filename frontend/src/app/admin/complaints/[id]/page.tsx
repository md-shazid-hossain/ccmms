"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { apiFetch, downloadProtectedFile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function AdminComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [priorities, setPriorities] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);

  const [priorityId, setPriorityId] = useState("");
  const [techId, setTechId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [reason, setReason] = useState("");
  const [closureNote, setClosureNote] = useState("");

  const load = () =>
    apiFetch(`/complaints/${id}`)
      .then(setData)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    load();
    apiFetch<{ priorities: any[] }>("/settings/public").then((r) =>
      setPriorities(r.priorities),
    );
    apiFetch<any[]>("/accounts?role=TECHNICIAN").then((list) =>
      setTechnicians(list.filter((t) => t.active)),
    );
  }, [id]);

  if (!data) {
    return (
      <AppShell allowedRoles={["ADMIN"]}>
        <p className="text-sm text-muted-foreground">Loading case...</p>
      </AppShell>
    );
  }

  const { complaint, attachments, workNotes, timeline } = data;

  async function runAction(
    path: string,
    method: string,
    body: Record<string, unknown>,
    okMsg: string,
  ) {
    try {
      await apiFetch(path, { method, body: JSON.stringify(body) });
      toast.success(okMsg);
      setReason("");
      setInstructions("");
      setClosureNote("");
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              {complaint.reference}
            </p>
            <h2 className="text-2xl font-bold">{complaint.title}</h2>
          </div>
          <StatusBadge
            status={complaint.status}
            overdue={complaint.isOverdue}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Complaint Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{complaint.originalDescription}</p>
            <p className="text-xs text-muted-foreground">
              Resident: {complaint.user?.name} · Category:{" "}
              {complaint.category?.name} · Location: {complaint.location?.name}{" "}
              · Target:{" "}
              {complaint.dueAt
                ? new Date(complaint.dueAt).toLocaleString()
                : "Not set"}
            </p>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {attachments.map((att: any) => (
                  <Button
                    key={att.id}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadProtectedFile(
                        `/attachments/${att.id}/download`,
                        att.fileName,
                      )
                    }
                  >
                    {att.fileName}
                  </Button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {["SUBMITTED", "UNDER_REVIEW"].includes(complaint.status) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Review & Set Priority</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label>Priority</Label>
                <Select value={priorityId} onValueChange={setPriorityId}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Select priority" />
                  </SelectTrigger>
                  <SelectContent>
                    {priorities.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.targetHours}h)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={() =>
                  runAction(
                    `/complaints/${id}/review`,
                    "PATCH",
                    {
                      version: complaint.version,
                      priorityId: priorityId || undefined,
                    },
                    "Complaint reviewed",
                  )
                }
              >
                Save Review
              </Button>
            </CardContent>
          </Card>
        )}

        {["UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(
          complaint.status,
        ) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Assign / Reassign Technician
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={techId} onValueChange={setTechId}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Select active technician" />
                </SelectTrigger>
                <SelectContent>
                  {technicians.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                placeholder="Work instructions (min 5 chars)..."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
              {complaint.status !== "UNDER_REVIEW" && (
                <Textarea
                  placeholder="Reassignment / unassignment reason (required)..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={!techId}
                  onClick={() =>
                    runAction(
                      `/complaints/${id}/assign`,
                      "POST",
                      {
                        version: complaint.version,
                        technicianId: techId,
                        instructions,
                        reason: reason || undefined,
                      },
                      "Technician assigned",
                    )
                  }
                >
                  {complaint.status === "UNDER_REVIEW"
                    ? "Assign Job"
                    : "Reassign Job"}
                </Button>
                {complaint.status !== "UNDER_REVIEW" && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      runAction(
                        `/complaints/${id}/unassign`,
                        "POST",
                        { version: complaint.version, reason },
                        "Job unassigned",
                      )
                    }
                  >
                    Unassign
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {complaint.status === "UNDER_REVIEW" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Clarification or Rejection
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                placeholder="Reason or requested details (min 5 chars)..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() =>
                    runAction(
                      `/complaints/${id}/clarifications`,
                      "POST",
                      { version: complaint.version, requestText: reason },
                      "Clarification requested",
                    )
                  }
                >
                  Request Clarification
                </Button>
                <Button
                  variant="destructive"
                  onClick={() =>
                    runAction(
                      `/complaints/${id}/reject`,
                      "POST",
                      { version: complaint.version, reason },
                      "Complaint rejected",
                    )
                  }
                >
                  Reject Complaint
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {complaint.status === "RESOLVED" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Review Completed Work</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                placeholder="Closure note or rework reason (min 5 chars)..."
                value={closureNote}
                onChange={(e) => setClosureNote(e.target.value)}
              />
              <div className="flex gap-2">
                <Button
                  onClick={() =>
                    runAction(
                      `/complaints/${id}/close`,
                      "POST",
                      { version: complaint.version, closureNote },
                      "Complaint closed",
                    )
                  }
                >
                  Approve & Close
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    runAction(
                      `/complaints/${id}/rework`,
                      "POST",
                      { version: complaint.version, reason: closureNote },
                      "Returned for rework",
                    )
                  }
                >
                  Return for Rework
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {workNotes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Work Notes (All)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {workNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="border-b border-border pb-2 last:border-0"
                >
                  <p className="text-xs text-muted-foreground">
                    {n.author?.name} · {n.noteType} · {n.visibility} ·{" "}
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                  <p>{n.noteText}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Audit Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {timeline.map((ev: any) => (
              <div
                key={ev.id}
                className="flex justify-between gap-4 border-b border-border pb-2 last:border-0"
              >
                <span>
                  <strong>{ev.eventType.replace(/_/g, " ")}</strong>
                  {ev.reason ? ` — ${ev.reason}` : ""}
                </span>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {new Date(ev.occurredAt).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
