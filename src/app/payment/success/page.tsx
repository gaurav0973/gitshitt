"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { useAppUser } from "@/hooks/useAppUser";

export default function PaymentSuccessPage() {
  const { user, refresh, loading } = useAppUser();
  const [polling, setPolling] = useState(true);

  useEffect(() => {
    if (user?.isPro) {
      setPolling(false);
      return;
    }

    const interval = setInterval(() => {
      void refresh();
    }, 3000);

    const timeout = setTimeout(() => {
      setPolling(false);
      clearInterval(interval);
    }, 60000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [user?.isPro, refresh]);

  const isPro = user?.isPro ?? false;

  return (
    <PageShell back={{ href: "/git-visualizer", label: "Back" }}>
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-medium sm:text-3xl">
          {isPro ? "You are all set" : "Almost there…"}
        </h1>
        <output className="block text-muted-foreground sm:text-lg">
          {isPro
            ? "Your Pro unlock is active. Save your sessions and ask the AI tutor more."
            : polling
              ? "We are confirming your payment. This usually takes a few seconds."
              : "Payment is still processing. Refresh your profile in a moment."}
        </output>
      </div>

      <div className="card-chai mx-auto mt-8 max-w-md p-6 text-center">
        {loading && !user ? (
          <p className="text-sm text-muted-foreground">Loading account…</p>
        ) : isPro ? (
          <Button asChild variant="solid">
            <Link href="/profile?upgraded=1">Go to profile</Link>
          </Button>
        ) : (
          <Button type="button" onClick={() => void refresh()}>
            Check again
          </Button>
        )}
      </div>
    </PageShell>
  );
}
