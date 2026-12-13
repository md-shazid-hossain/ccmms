"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

export default function NewComplaintPage() {
  const router = useRouter();
  const [refData, setRefData] = useState<{
    categories: any[];
    locations: any[];
  }>({
    categories: [],
    locations: [],
  });
  // Stable per-form submissionToken prevents duplicate complaints on retries/double-clicks (FR-09)
  const [submissionToken] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ categories: any[]; locations: any[] }>("/settings/public").then(
      setRefData,
    );
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("originalDescription", description);
      fd.append("categoryId", categoryId);
      fd.append("locationId", locationId);
      fd.append("submissionToken", submissionToken);
      if (files) {
        Array.from(files)
          .slice(0, 3)
          .forEach((f) => fd.append("files", f));
      }

      const created = await apiFetch<{ id: string; reference: string }>(
        "/complaints",
        {
          method: "POST",
          body: fd,
        },
      );
      toast.success(`Complaint submitted: ${created.reference}`);
      router.push(`/user/complaints/${created.id}`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell allowedRoles={["USER"]}>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Report a Maintenance Issue</CardTitle>
          <CardDescription>
            Attach up to 3 JPEG, PNG, or PDF files (max 5 MB each). For
            emergencies, call local emergency services immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {refData.categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Select value={locationId} onValueChange={setLocationId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent>
                    {refData.locations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                required
                minLength={5}
                maxLength={120}
                placeholder="e.g., Streetlight not working near Block B entrance"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="desc">Description</Label>
              <Textarea
                id="desc"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="files">
                Evidence Photos / PDF (optional, max 3)
              </Label>
              <Input
                id="files"
                type="file"
                multiple
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => setFiles(e.target.files)}
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || !categoryId || !locationId}
            >
              {submitting ? "Submitting..." : "Submit Complaint"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </AppShell>
  );
}
