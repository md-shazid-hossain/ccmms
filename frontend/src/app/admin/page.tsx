"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch, downloadProtectedFile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminDashboardPage() {
  const [data, setData] = useState<any>(null);

  const load = () =>
    apiFetch("/reports/dashboard")
      .then(setData)
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function runOverdueScan() {
    const res = await apiFetch<{ scanned: number; newBreaches: number }>(
      "/notifications/scan-overdue",
      {
        method: "POST",
      },
    );
    toast.success(
      `Scanned ${res.scanned} overdue cases (${res.newBreaches} new alerts)`,
    );
    load();
  }

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h2 className="text-2xl font-bold tracking-tight">Admin Dashboard</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={runOverdueScan}>
            Run Overdue Check
          </Button>
          <Button
            onClick={() =>
              downloadProtectedFile("/reports/export.csv", "ccmms-report.csv")
            }
          >
            Export CSV
          </Button>
        </div>
      </div>

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Open
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {data.totals.openCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Overdue
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-destructive">
                {data.totals.overdueCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Closed
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {data.totals.completedCount}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Avg Closure (hrs)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {data.averageClosureHours ?? "—"}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Avg Rating
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">
                {data.feedback.averageRating ?? "—"}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Technician Workload</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Technician</TableHead>
                    <TableHead>Pending Jobs</TableHead>
                    <TableHead>Active Jobs</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.technicianWorkload.map((t: any) => (
                    <TableRow key={t.technicianId}>
                      <TableCell>{t.name}</TableCell>
                      <TableCell>{t.pendingJobs}</TableCell>
                      <TableCell>{t.activeJobs}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
