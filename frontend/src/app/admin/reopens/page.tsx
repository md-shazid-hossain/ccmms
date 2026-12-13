"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

export default function AdminReopensPage() {
  const [items, setItems] = useState<any[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = () =>
    apiFetch<any[]>("/reopen-requests/pending")
      .then(setItems)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    load();
  }, []);

  async function decide(id: string, decision: "APPROVED" | "DENIED") {
    const decisionReason = (reasons[id] || "").trim();
    if (decisionReason.length < 5) {
      toast.error("Please enter a decision reason (at least 5 characters)");
      return;
    }
    try {
      await apiFetch(`/reopen-requests/${id}/decide`, {
        method: "POST",
        body: JSON.stringify({ decision, decisionReason }),
      });
      toast.success(`Reopen request ${decision.toLowerCase()}`);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <h2 className="text-2xl font-bold tracking-tight mb-6">
        Pending Reopen Requests
      </h2>
      <div className="space-y-4">
        {items.map((req) => (
          <Card key={req.id}>
            <CardHeader>
              <CardTitle className="text-base flex flex-wrap items-center justify-between gap-2">
                <span>
                  <Link
                    href={`/admin/complaints/${req.complaintId}`}
                    className="font-mono text-primary underline mr-2"
                  >
                    {req.complaint?.reference}
                  </Link>
                  {req.complaint?.title}
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  Requested {new Date(req.requestedAt).toLocaleString()}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                <strong>Resident ({req.user?.name}):</strong> {req.reason}
              </p>
              <Textarea
                placeholder="Decision reason (required, min 5 chars)..."
                value={reasons[req.id] || ""}
                onChange={(e) =>
                  setReasons({ ...reasons, [req.id]: e.target.value })
                }
              />
              <div className="flex gap-2">
                <Button onClick={() => decide(req.id, "APPROVED")}>
                  Approve & Reopen
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => decide(req.id, "DENIED")}
                >
                  Deny
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {items.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No pending reopen requests.
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
