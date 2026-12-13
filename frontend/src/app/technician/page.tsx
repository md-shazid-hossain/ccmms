"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function TechnicianJobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<any[]>("/assignments/mine").then(setJobs);
  }, []);

  return (
    <AppShell allowedRoles={["TECHNICIAN"]}>
      <h2 className="text-2xl font-bold tracking-tight mb-6">
        My Assigned Jobs
      </h2>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Active & Pending Jobs</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Job State</TableHead>
                <TableHead>Status</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.map((j) => (
                <TableRow key={j.id}>
                  <TableCell className="font-mono text-xs">
                    {j.complaint?.reference}
                  </TableCell>
                  <TableCell>{j.complaint?.title}</TableCell>
                  <TableCell>{j.complaint?.location?.name}</TableCell>
                  <TableCell>{j.complaint?.priority?.name || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{j.jobState}</Badge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={j.complaint?.status} />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/technician/jobs/${j.id}?complaintId=${j.complaintId}`}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
              {jobs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="text-center text-muted-foreground py-8"
                  >
                    No active jobs assigned.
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
