"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminAuditPage() {
  const [items, setItems] = useState<any[]>([]);
  const [eventType, setEventType] = useState("");

  useEffect(() => {
    const qs = eventType.trim()
      ? `?eventType=${encodeURIComponent(eventType.trim())}`
      : "";
    apiFetch<{ items: any[] }>(`/reports/audit${qs}`).then((r) =>
      setItems(r.items),
    );
  }, [eventType]);

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <h2 className="text-2xl font-bold tracking-tight mb-6">Audit History</h2>
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center gap-3">
          <CardTitle className="text-base mr-auto">
            System & Workflow Events (Append-Only)
          </CardTitle>
          <Input
            className="w-64"
            placeholder="Filter event type (e.g. JOB_ASSIGNED)"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Details / Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((ev) => (
                <TableRow key={ev.id}>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(ev.occurredAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{ev.eventType}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {ev.actor?.name || "System"}
                  </TableCell>
                  <TableCell className="text-xs">{ev.entityType}</TableCell>
                  <TableCell className="text-xs">{ev.reason || "—"}</TableCell>
                </TableRow>
              ))}
              {items.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-muted-foreground py-8"
                  >
                    No audit records found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
