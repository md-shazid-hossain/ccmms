"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminQueuePage() {
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [overdueOnly, setOverdueOnly] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status !== "ALL") params.set("status", status);
    if (overdueOnly) params.set("overdue", "true");
    apiFetch<{ items: any[] }>(`/complaints?${params.toString()}`).then((r) =>
      setItems(r.items),
    );
  }, [q, status, overdueOnly]);

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <h2 className="text-2xl font-bold tracking-tight mb-6">
        Complaint Queue
      </h2>
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center gap-3">
          <CardTitle className="text-base mr-auto">All Complaints</CardTitle>
          <Input
            className="w-60"
            placeholder="Search reference, title, location..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {[
                "SUBMITTED",
                "UNDER_REVIEW",
                "NEEDS_INFORMATION",
                "ASSIGNED",
                "IN_PROGRESS",
                "ON_HOLD",
                "RESOLVED",
                "CLOSED",
                "REJECTED",
              ].map((s) => (
                <SelectItem key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant={overdueOnly ? "destructive" : "outline"}
            size="sm"
            onClick={() => setOverdueOnly((v) => !v)}
          >
            Overdue Only
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-xs">
                    <Link
                      href={`/admin/complaints/${c.id}`}
                      className="text-primary underline"
                    >
                      {c.reference}
                    </Link>
                  </TableCell>
                  <TableCell>{c.title}</TableCell>
                  <TableCell>{c.location?.name}</TableCell>
                  <TableCell>{c.priority?.name || "Awaiting triage"}</TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
