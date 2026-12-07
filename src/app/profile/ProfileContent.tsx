"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { SavedSessions } from "@/components/saved-sessions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useAppUser } from "@/hooks/useAppUser";
import { getCompletedQuestIds, QUESTS } from "@/lib/questSystem";

function initials(name: string | null, email: string): string {
  if (name) {
    return name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

export function ProfileContent() {
  const { user, loading, isSignedIn } = useAppUser();
  const { signOut } = useClerk();
  const router = useRouter();
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  useEffect(() => {
    setCompletedIds(getCompletedQuestIds());
  }, []);

  const earned = QUESTS.filter((quest) => completedIds.includes(quest.id));

  const back = { href: "/git-visualizer", label: "Visualizer" };

  if (loading) {
    return (
      <PageShell back={back}>
        <p className="text-sm text-muted-foreground">Loading profile…</p>
      </PageShell>
    );
  }

  if (isSignedIn && !user) {
    return (
      <PageShell back={back}>
        <p role="alert" className="text-sm text-muted-foreground">
          Could not load your profile. Refresh the page to try again.
        </p>
      </PageShell>
    );
  }

  if (!isSignedIn || !user) {
    return (
      <PageShell back={back}>
        <div className="card-chai p-6 text-center">
          <h1 className="mb-5 text-2xl font-medium">
            Sign in to view your profile
          </h1>
          <Button asChild variant="solid">
            <Link href="/sign-in">Log in</Link>
          </Button>
        </div>
      </PageShell>
    );
  }

  const stats = [
    { title: "Visits", value: String(user.stats.sessionCount) },
    { title: "Commands run", value: String(user.stats.commandCount) },
    { title: "Current streak", value: `${user.stats.streakDays}-day` },
  ];

  return (
    <PageShell back={back} className="grid gap-8 md:grid-cols-[280px_1fr]">
      <div className="card-chai h-fit p-6 text-center">
        <div className="mx-auto flex size-20 items-center justify-center rounded-full border border-card-edge bg-muted font-montserrat text-2xl font-semibold">
          {initials(user.name, user.email)}
        </div>
        <h1 className="mt-4 text-xl font-medium">{user.name ?? "Learner"}</h1>
        <p className="text-sm break-all text-muted-foreground">{user.email}</p>
        <Chip className="mt-3">{user.isPro ? "Pro plan" : "Free plan"}</Chip>
        {!user.isPro ? (
          <Button asChild variant="solid" className="mt-5 w-full">
            <Link href="/payment">Upgrade to Pro, ₹149</Link>
          </Button>
        ) : null}
        {/* A full page load: refreshing this protected page after sign-out
            would send the visitor to sign-in instead of the homepage. */}
        <Button
          variant="outline"
          className="mt-4 w-full"
          onClick={() => void signOut(() => window.location.assign("/"))}
        >
          Sign out
        </Button>
      </div>

      <div className="min-w-0 space-y-8">
        <section>
          <h2 className="mb-4 text-2xl font-medium">Your progress</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {stats.map((stat) => (
              <div key={stat.title} className="card-chai p-4">
                <p className="font-montserrat text-3xl font-semibold">
                  {stat.value}
                </p>
                <p className="text-sm text-muted-foreground">{stat.title}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-medium">Badges earned</h2>
          {earned.length ? (
            <ul className="flex flex-wrap gap-2">
              {earned.map((quest) => (
                <li key={quest.id}>
                  <Chip className="px-3 py-1 text-xs">{quest.title}</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              None yet. Finish a goal in the visualizer to earn one.
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {earned.length} of {QUESTS.length}, counted in this browser.
          </p>
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-medium">Saved sessions</h2>
          <div className="card-chai overflow-hidden">
            {!user.isPro ? (
              <div className="p-6 text-center">
                <p className="mb-4 text-sm text-muted-foreground">
                  Saving and resuming sessions is part of Pro.
                </p>
                <Button asChild size="sm">
                  <Link href="/payment">Get Pro</Link>
                </Button>
              </div>
            ) : (
              <SavedSessions
                onOpen={(id) => router.push(`/git-visualizer?session=${id}`)}
              />
            )}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-2xl font-medium">Daily usage</h2>
          <p className="text-sm text-muted-foreground">
            Chat: {user.limits.chatMessagesToday}/{user.limits.chatDailyLimit}{" "}
            messages today
          </p>
        </section>
      </div>
    </PageShell>
  );
}
