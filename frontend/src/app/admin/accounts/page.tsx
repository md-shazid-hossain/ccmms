"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [form, setForm] = useState({
    role: "TECHNICIAN",
    name: "",
    email: "",
    password: "",
    phone: "",
  });
  const [resetResult, setResetResult] = useState<{
    email: string;
    temporaryCredential: string;
  } | null>(null);

  const load = () =>
    apiFetch<any[]>("/accounts")
      .then(setAccounts)
      .catch((e) => toast.error(e.message));

  useEffect(() => {
    load();
  }, []);

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/accounts", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.success(`${form.role} account created`);
      setForm({
        role: "TECHNICIAN",
        name: "",
        email: "",
        password: "",
        phone: "",
      });
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function toggleActive(acc: any) {
    try {
      await apiFetch(`/accounts/${acc.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !acc.active }),
      });
      toast.success(acc.active ? "Account disabled" : "Account enabled");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function issueReset(acc: any) {
    try {
      const res = await apiFetch<{
        email: string;
        temporaryCredential: string;
      }>(`/accounts/${acc.id}/reset-credential`, { method: "POST" });
      setResetResult(res);
      toast.success("Single-use reset credential generated");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <AppShell allowedRoles={["ADMIN"]}>
      <h2 className="text-2xl font-bold tracking-tight mb-6">
        Account Administration
      </h2>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Create Technician or Admin Account
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={createStaff}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <div className="space-y-1">
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(v) => setForm({ ...form, role: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TECHNICIAN">Technician</SelectItem>
                    <SelectItem value="ADMIN">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Full Name</Label>
                <Input
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Initial Password (min 12 chars)</Label>
                <Input
                  type="password"
                  required
                  minLength={12}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Phone (optional)</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full">
                  Create Account
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {resetResult && (
          <Card className="border-primary">
            <CardHeader>
              <CardTitle className="text-base">
                One-Time Reset Credential
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-1">
              <p>
                <strong>Account:</strong> {resetResult.email}
              </p>
              <p>
                <strong>Temporary Credential:</strong>{" "}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">
                  {resetResult.temporaryCredential}
                </code>
              </p>
              <p className="text-xs text-muted-foreground">
                Share securely; valid for 1 hour and single use.
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">All Accounts</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell>{acc.name}</TableCell>
                    <TableCell className="text-xs">{acc.email}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{acc.role}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={acc.active ? "default" : "secondary"}>
                        {acc.active ? "Active" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleActive(acc)}
                      >
                        {acc.active ? "Disable" : "Enable"}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => issueReset(acc)}
                      >
                        Reset Password
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
