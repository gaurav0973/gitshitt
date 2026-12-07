import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Backdrop } from "@/components/backdrop";
import { Brand } from "@/components/brand";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { cn } from "@/lib/utils";

/** Background, header with a way back, and one page column. */
export function PageShell({
  back,
  children,
  className,
}: {
  back: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-screen">
      <Backdrop />
      <header className="flex items-center justify-between gap-4 px-6 py-5 sm:px-12">
        <Brand />
        <div className="flex items-center gap-3">
          <Link
            href={back.href}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-brand"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
          <ThemeSwitcher />
        </div>
      </header>
      <main className={cn("mx-auto w-full max-w-6xl p-6 sm:p-12", className)}>
        {children}
      </main>
    </div>
  );
}
