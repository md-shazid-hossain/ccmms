"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { roleHomePath, useAuth } from "@/components/providers/auth-provider";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? roleHomePath(user.role) : "/login");
  }, [user, loading, router]);

  return null;
}
