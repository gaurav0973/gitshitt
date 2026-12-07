"use client";

import { useUser } from "@clerk/nextjs";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

interface VisualizerHeaderProps {
  isPro?: boolean;
  isSignedIn?: boolean;
  branchName?: string;
  statusMessage?: string | null;
  children?: React.ReactNode;
}

export function VisualizerHeader({
  isPro = false,
  isSignedIn = false,
  branchName,
  statusMessage,
  children,
}: VisualizerHeaderProps) {
  const plan = isPro
    ? "Pro plan"
    : isSignedIn
      ? "Free plan"
      : "Guest, no login needed";

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-card-edge px-3 py-2 md:px-5">
      <Brand href={isSignedIn ? "/git-visualizer" : "/"} />

      {/* On small screens the toolbar takes its own row */}
      <div className="order-last flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:order-none lg:ml-3 lg:w-auto lg:flex-1">
        {children}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {statusMessage ? (
          <output className="hidden max-w-40 truncate text-xs text-muted-foreground sm:inline">
            {statusMessage}
          </output>
        ) : null}
        {branchName ? (
          <span className="hidden font-mono text-xs whitespace-nowrap text-muted-foreground xl:inline">
            {branchName}
          </span>
        ) : null}
        <Chip className="hidden xl:inline-flex">{plan}</Chip>
        <ThemeSwitcher />
        {isSignedIn ? (
          <>
            {!isPro ? (
              <Button asChild size="sm">
                <Link href="/payment">Upgrade, ₹149</Link>
              </Button>
            ) : null}
            <ProfileAvatarLink />
          </>
        ) : (
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href="/sign-in">Log in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/sign-up">Sign up free</Link>
            </Button>
          </>
        )}
      </div>
    </header>
  );
}

function ProfileAvatarLink() {
  const { user } = useUser();
  const name = user?.fullName ?? user?.username ?? "Profile";

  return (
    <Link
      href="/profile"
      aria-label="Open your profile"
      title={name}
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-card-edge bg-muted text-sm font-semibold"
    >
      {user?.imageUrl ? (
        // biome-ignore lint/performance/noImgElement: Clerk avatar is a remote URL; plain img avoids next/image remote config
        <img
          src={user.imageUrl}
          alt={name}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </Link>
  );
}
