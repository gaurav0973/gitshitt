import { GitBranch } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** The wordmark. Orange is allowed in the logo, so it lives only here. */
export function Brand({
  href = "/",
  className,
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md font-onest text-xl font-medium tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <GitBranch className="size-5 text-brand" aria-hidden="true" />
      gitshitt
    </Link>
  );
}
