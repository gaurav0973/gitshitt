"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAppUser } from "@/hooks/useAppUser";

export function PaymentCheckoutButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, loading: checkingAccount } = useAppUser();

  const handleCheckout = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
      });
      const data = (await response.json()) as {
        checkoutUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.checkoutUrl) {
        throw new Error(data.error ?? "Could not start checkout");
      }

      window.location.href = data.checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setLoading(false);
    }
  };

  if (user?.isPro) {
    return (
      <div className="mt-8 text-center">
        <p className="mb-3 text-sm font-medium">You already have Pro.</p>
        <Button asChild variant="solid" className="w-full">
          <Link href="/git-visualizer">Open the visualizer</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <Button
        type="button"
        variant="solid"
        onClick={handleCheckout}
        disabled={loading || checkingAccount}
        className="mt-8 w-full"
      >
        {loading ? "Starting checkout…" : "Pay ₹149 securely"}
      </Button>
      {error ? (
        <p
          role="alert"
          className="mt-3 text-center text-xs text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
