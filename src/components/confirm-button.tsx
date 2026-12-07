"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** A button that asks for a second click before doing something destructive. */
export function ConfirmButton({
  needsConfirm = true,
  confirmLabel,
  onConfirm,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick" | "asChild"> & {
  needsConfirm?: boolean;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timeout = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timeout);
  }, [armed]);

  return (
    <Button
      type="button"
      {...props}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (needsConfirm && !armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}
