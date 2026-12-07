import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { clerkSignInAppearance } from "@/lib/clerkAppearance";

export function generateStaticParams() {
  return [{ "sign-in": [] }];
}

export default function SignInPage() {
  return (
    <PageShell back={{ href: "/", label: "Home" }}>
      <div className="card-chai mx-auto w-full max-w-110 px-6 py-8">
        <h1 className="text-center text-2xl font-medium sm:text-3xl">
          Welcome back
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Log in to save your progress and unlock the full playground.
        </p>

        <div className="mt-6">
          <SignIn
            appearance={clerkSignInAppearance}
            routing="path"
            path="/sign-in"
            signUpUrl="/sign-up"
          />
        </div>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link
            href="/"
            className="font-medium text-foreground hover:text-brand"
          >
            See what gitshitt can do
          </Link>
        </p>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Secured by Clerk
        </p>
      </div>
    </PageShell>
  );
}
