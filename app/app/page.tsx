import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import SignOutButton from "./sign-out-button";

export default async function AppPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-12 text-zinc-900">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Retention Tutor</h1>
            <p className="text-sm text-zinc-600">Signed in as {user.email}</p>
          </div>
          <SignOutButton />
        </header>
        <section className="rounded-xl border border-dashed border-zinc-200 px-4 py-6 text-sm text-zinc-600">
          Milestone 1 complete. Session creation and chat UI will be added in the
          next milestones.
        </section>
      </main>
    </div>
  );
}
