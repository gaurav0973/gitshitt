"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function PaymentCheckoutButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="w-full">
      <Button
        type="button"
        variant="solid"
        onClick={handleCheckout}
        disabled={loading}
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
