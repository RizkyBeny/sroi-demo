"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createFormTemplateAction } from "@/app/actions/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function FormCreateDialog({
  presets,
}: {
  presets: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [targetRole, setTargetRole] = React.useState<"SURVEY" | "MONITORING">(
    "SURVEY"
  );
  const [cloneFromTemplateId, setCloneFromTemplateId] = React.useState("NONE");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createFormTemplateAction({
        name,
        code,
        description,
        targetRole,
        cloneFromTemplateId:
          cloneFromTemplateId === "NONE" ? undefined : cloneFromTemplateId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Template form berhasil dibuat");
      setOpen(false);
      router.push(`/forms/${res.id}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm">
            <Plus className="size-4 mr-1.5" />
            Buat Form Baru
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Buat Template Form Dinamis</DialogTitle>
          <DialogDescription>
            Mulai dari kosong atau salin dari template preset Bibit Kopi.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="frm-name">Nama Form</Label>
            <Input
              id="frm-name"
              required
              placeholder="mis. Survei UMKM Kopi 2026"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="frm-code">Kode Unik</Label>
              <Input
                id="frm-code"
                required
                placeholder="FORM_UMKM_2026"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Jenis Form</Label>
              <Select
                value={targetRole}
                onValueChange={(v) =>
                  setTargetRole(v as "SURVEY" | "MONITORING")
                }
              >
                <SelectTrigger>
                  <SelectValue>
                    {targetRole === "MONITORING"
                      ? "Check-in Monitoring"
                      : "Survei SROI"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SURVEY">Survei SROI</SelectItem>
                  <SelectItem value="MONITORING">Check-in Monitoring</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Salin dari Template (Opsional)</Label>
            <Select
              value={cloneFromTemplateId}
              onValueChange={setCloneFromTemplateId}
            >
              <SelectTrigger>
                <SelectValue>
                  {cloneFromTemplateId === "NONE"
                    ? "Mulai dari Form Kosong"
                    : `Clone: ${
                        presets.find((p) => p.id === cloneFromTemplateId)
                          ?.name ?? ""
                      }`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Mulai dari Form Kosong</SelectItem>
                {presets.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    Clone: {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="frm-desc">Deskripsi</Label>
            <Textarea
              id="frm-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Membuat..." : "Buat Template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
