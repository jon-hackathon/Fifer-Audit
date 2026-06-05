// src/app/admin/users/page.tsx
// User management — ADMIN only

import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { Sidebar } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/layout/UserMenu";
import { AdminUsersClient } from "./AdminUsersClient";

export const metadata = { title: "Users — Fifer Audit" };

export default async function AdminUsersPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/dashboard");

  const users = await db.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-base font-semibold">User Management</h1>
            <p className="text-xs text-muted-foreground">
              Manage accounts and roles
            </p>
          </div>
          <UserMenu />
        </header>
        <main className="flex-1 p-6 overflow-auto">
          <AdminUsersClient initialUsers={users} currentUserId={session.user.id} />
        </main>
      </div>
    </div>
  );
}
