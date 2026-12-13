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

export default function UserComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [clarificationText, setClarificationText] = useState("");
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [reopenReason, setReopenReason] = useState("");

  const load = () =>
    apiFetch(`/complaints/${id}`)
      .then(setData)
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, [id]);

  if (!data) {
    return (
      <AppShell allowedRoles={["USER"]}>
        <p className="text-sm text-muted-foreground">Loading complaint...</p>
      </AppShell>
    );
  }

  const { complaint, clarifications, attachments, workNotes, timeline } = data;

  async function submitClarification(e: React.FormEvent) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("responseText", clarificationText);
      await apiFetch(`/complaints/${id}/clarifications/respond`, {
        method: "POST",
        body: fd,
      });
      toast.success("Clarification submitted");
      setClarificationText("");
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/complaints/${id}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          rating: Number(rating),
          comment: comment || undefined,
        }),
      });
      toast.success("Thank you for your feedback");
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  async function submitReopen(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/complaints/${id}/reopen-requests`, {
        method: "POST",
        body: JSON.stringify({ reason: reopenReason }),
      });
      toast.success("Reopening request submitted for Admin review");
      setReopenReason("");
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  return (
    <AppShell allowedRoles={["USER"]}>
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
            <CardTitle className="text-base">Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{complaint.originalDescription}</p>
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>Category: {complaint.category?.name}</span>
              <span>Location: {complaint.location?.name}</span>
              {complaint.priority && (
                <span>Priority: {complaint.priority.name}</span>
              )}
              {complaint.dueAt && (
                <span>
                  Target: {new Date(complaint.dueAt).toLocaleString()}
                </span>
              )}
            </div>
            {complaint.rejectionReason && (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
                <strong>Rejection reason:</strong> {complaint.rejectionReason}
              </p>
            )}
            {complaint.closureNote && (
              <p className="rounded-md border border-border bg-muted p-3">
                <strong>Closure note:</strong> {complaint.closureNote}
              </p>
            )}
            {attachments.length > 0 && (
              <div className="pt-2 space-y-1">
                <p className="font-medium">Attachments</p>
                <div className="flex flex-wrap gap-2">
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
              </div>
            )}
          </CardContent>
        </Card>

        {complaint.status === "NEEDS_INFORMATION" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Clarification Requested
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">
                {clarifications[clarifications.length - 1]?.requestText}
              </p>
              <form onSubmit={submitClarification} className="space-y-3">
                <Textarea
                  required
                  minLength={5}
                  placeholder="Provide the requested details..."
                  value={clarificationText}
                  onChange={(e) => setClarificationText(e.target.value)}
                />
                <Button type="submit">Submit Clarification</Button>
              </form>
            </CardContent>
          </Card>
        )}

        {complaint.status === "CLOSED" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Rate Resolution (1–5)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitFeedback} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Rating</Label>
                    <Select value={rating} onValueChange={setRating}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["5", "4", "3", "2", "1"].map((r) => (
                          <SelectItem key={r} value={r}>
                            {r} / 5
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Textarea
                    placeholder="Optional comment..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  <Button type="submit">Submit Feedback</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Request Reopening (within 7 days)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitReopen} className="space-y-3">
                  <Textarea
                    required
                    minLength={5}
                    placeholder="Explain why the issue persists..."
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                  />
                  <Button type="submit" variant="outline">
                    Request Reopen
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {workNotes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Maintenance Updates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {workNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="border-b border-border pb-2 last:border-0"
                >
                  <p className="text-xs text-muted-foreground">
                    {n.noteType} · {new Date(n.createdAt).toLocaleString()}
                  </p>
                  <p>{n.noteText}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Timeline</CardTitle>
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
