"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { apiFetch, downloadProtectedFile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function TechnicianJobDetailPage() {
  const { id: assignmentId } = useParams<{ id: string }>();
  const complaintId = useSearchParams().get("complaintId");
  const router = useRouter();

  const [detail, setDetail] = useState<any>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [noteText, setNoteText] = useState("");
  const [noteVisibility, setNoteVisibility] = useState("RESIDENT_VISIBLE");
  const [holdReason, setHoldReason] = useState("");
  const [summary, setSummary] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);

  const load = () => {
    if (!complaintId) return;
    apiFetch(`/complaints/${complaintId}`)
      .then(setDetail)
      .catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    load();
  }, [complaintId]);

  if (!detail) {
    return (
      <AppShell allowedRoles={["TECHNICIAN"]}>
        <p className="text-sm text-muted-foreground">Loading job details...</p>
      </AppShell>
    );
  }

  const { complaint, attachments, assignments, workNotes } = detail;
  const currentJob = assignments.find((a: any) => a.id === assignmentId);

  async function accept() {
    try {
      await apiFetch(`/assignments/${assignmentId}/accept`, { method: "POST" });
      toast.success("Job accepted");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function decline(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/assignments/${assignmentId}/decline`, {
        method: "POST",
        body: JSON.stringify({ reason: declineReason }),
      });
      toast.success("Job declined and returned to Admin");
      router.push("/technician");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/assignments/${assignmentId}/notes`, {
        method: "POST",
        body: JSON.stringify({ noteText, visibility: noteVisibility }),
      });
      toast.success("Work note recorded");
      setNoteText("");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function hold(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/assignments/${assignmentId}/hold`, {
        method: "POST",
        body: JSON.stringify({ reason: holdReason }),
      });
      toast.success("Job placed On Hold");
      setHoldReason("");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function resume() {
    try {
      await apiFetch(`/assignments/${assignmentId}/resume`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      toast.success("Job resumed");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function submitCompletion(e: React.FormEvent) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("summary", summary);
      if (files)
        Array.from(files)
          .slice(0, 3)
          .forEach((f) => fd.append("files", f));
      await apiFetch(`/assignments/${assignmentId}/complete`, {
        method: "POST",
        body: fd,
      });
      toast.success("Completion submitted for Admin review");
      router.push("/technician");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <AppShell allowedRoles={["TECHNICIAN"]}>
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
            <CardTitle className="text-base">Job Brief</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <strong>Location:</strong> {complaint.location?.name} ·{" "}
              <strong>Category:</strong> {complaint.category?.name}
            </p>
            <p>
              <strong>Instructions:</strong> {currentJob?.instructions}
            </p>
            <p>
              <strong>Resident description:</strong>{" "}
              {complaint.originalDescription}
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

        {currentJob?.jobState === "PENDING" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Accept Job</CardTitle>
              </CardHeader>
              <CardContent>
                <Button onClick={accept} className="w-full">
                  Accept & Start Work
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Decline Job</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={decline} className="space-y-3">
                  <Textarea
                    required
                    minLength={5}
                    placeholder="Reason for declining..."
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                  />
                  <Button type="submit" variant="destructive">
                    Decline
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {currentJob?.jobState === "ACTIVE" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Work Note</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={addNote} className="space-y-3">
                  <Textarea
                    required
                    minLength={5}
                    placeholder="Progress update..."
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                  />
                  <Select
                    value={noteVisibility}
                    onValueChange={setNoteVisibility}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RESIDENT_VISIBLE">
                        Visible to Resident
                      </SelectItem>
                      <SelectItem value="STAFF_ONLY">Staff Only</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button type="submit">Save Note</Button>
                </form>
              </CardContent>
            </Card>

            {complaint.status === "IN_PROGRESS" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Place On Hold</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={hold} className="space-y-3">
                    <Textarea
                      required
                      minLength={5}
                      placeholder="Reason (e.g., awaiting access or parts)..."
                      value={holdReason}
                      onChange={(e) => setHoldReason(e.target.value)}
                    />
                    <Button type="submit" variant="secondary">
                      Set On Hold
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Resume Work</CardTitle>
                </CardHeader>
                <CardContent>
                  <Button onClick={resume}>Resume Job</Button>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {currentJob?.jobState === "ACTIVE" &&
          complaint.status === "IN_PROGRESS" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Submit Completion</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitCompletion} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Work Summary (required)</Label>
                    <Textarea
                      required
                      minLength={5}
                      placeholder="Describe the repair completed..."
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Completion Evidence (optional, up to 3 files)</Label>
                    <Input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,application/pdf"
                      onChange={(e) => setFiles(e.target.files)}
                    />
                  </div>
                  <Button type="submit">
                    Mark Resolved (Send to Admin Review)
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

        {workNotes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Work Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {workNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="border-b border-border pb-2 last:border-0"
                >
                  <p className="text-xs text-muted-foreground">
                    {n.noteType} · {n.visibility} ·{" "}
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                  <p>{n.noteText}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
