import { SignUp } from "@clerk/nextjs";
import { PageShell } from "@/components/page-shell";
import { clerkSignInAppearance } from "@/lib/clerkAppearance";

export function generateStaticParams() {
  return [{ "sign-up": [] }];
}

export default function SignUpPage() {
  return (
    <PageShell back={{ href: "/", label: "Home" }}>
      <div className="card-chai mx-auto w-full max-w-110 px-6 py-8">
        <h1 className="text-center text-2xl font-medium sm:text-3xl">
          Create your account
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          It is free. Save your progress and ask the AI tutor.
        </p>

        <div className="mt-6">
          <SignUp
            appearance={clerkSignInAppearance}
            routing="path"
            path="/sign-up"
            signInUrl="/sign-in"
          />
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Secured by Clerk
        </p>
      </div>
    </PageShell>
  );
}
