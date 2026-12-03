"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sprout, Lock, Mail, ArrowRight, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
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

const DEMO_ACCOUNTS = [
  { role: "Admin Platform", email: "admin@sroi.id" },
  { role: "CSR Manager", email: "manager@sroi.id" },
  { role: "Enumerator Lapangan", email: "enumerator@sroi.id" },
  { role: "Reviewer / Verifikator", email: "reviewer@sroi.id" },
  { role: "Viewer", email: "viewer@sroi.id" },
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("from") || "/dashboard";

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal masuk");
        return;
      }
      toast.success(`Selamat datang, ${data.user.name}`);
      router.push(redirectTo);
      router.refresh();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="size-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
            <Sprout className="size-5" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            Platform Analisis SROI &amp; CSR
          </h1>
          <p className="text-sm text-muted-foreground max-w-xs">
            Masuk untuk mengelola program, survei dampak, valuasi SROI, dan
            monitoring penerima manfaat.
          </p>
        </div>

        <Card className="surface-card rounded-2xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Masuk ke Akun</CardTitle>
            <CardDescription>
              Gunakan email dan kata sandi organisasi Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {errorMsg}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nama@organisasi.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9 h-10 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <div className="relative">
                  <Lock className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9 pr-9 h-10 text-base sm:text-sm"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword
                        ? "Sembunyikan kata sandi"
                        : "Tampilkan kata sandi"
                    }
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 rounded-md"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loading}
                className="w-full h-10"
              >
                {loading ? "Memverifikasi..." : "Masuk"}
                {!loading && <ArrowRight className="size-4 ml-1" />}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border/80 bg-muted/40 shadow-none">
          <CardHeader className="py-3 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Kredensial Uji Lokal (Password: password123)
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0">
            <div className="grid gap-1.5 text-xs">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("password123");
                  }}
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-background border border-transparent hover:border-border transition-[background-color,border-color] duration-150"
                >
                  <span className="font-medium text-foreground">
                    {acc.role}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {acc.email}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginForm />
    </React.Suspense>
  );
}
