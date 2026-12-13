"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers/auth-provider";
import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);

  const load = () =>
    apiFetch<any[]>("/notifications")
      .then(setItems)
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function markRead(id: string) {
    await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
    load();
  }

  async function markAll() {
    await apiFetch("/notifications/read-all", { method: "PATCH" });
    toast.success("All notifications marked read");
    load();
  }

  function complaintLink(complaintId?: string | null) {
    if (!complaintId || !user) return null;
    if (user.role === "ADMIN") return `/admin/complaints/${complaintId}`;
    if (user.role === "USER") return `/user/complaints/${complaintId}`;
    return "/technician";
  }

  return (
    <AppShell allowedRoles={["USER", "ADMIN", "TECHNICIAN"]}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold tracking-tight">Notifications</h2>
        <Button variant="outline" size="sm" onClick={markAll}>
          Mark all read
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Inbox</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.map((n) => {
            const href = complaintLink(n.complaintId);
            return (
              <div
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.readAt && <Badge variant="destructive">Unread</Badge>}
                    <p className="text-sm font-medium">{n.message}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {href && (
                    <Link
                      href={href}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      View
                    </Link>
                  )}
                  {!n.readAt && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No notifications yet.
            </p>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
