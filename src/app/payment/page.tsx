import { Check } from "lucide-react";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { PaymentCheckoutButton } from "@/components/PaymentCheckoutButton";
import { Highlight } from "@/components/ui/highlight";

const PRO_FEATURES = [
  "Everything in Free",
  "Visual merge conflict editor",
  "Save and resume your sessions",
  "100 AI tutor messages a day",
  "Priority feature requests",
];

export default function PaymentPage() {
  return (
    <PageShell back={{ href: "/git-visualizer", label: "Back" }}>
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-medium sm:text-3xl">Get gitshitt Pro</h1>
        <p className="text-base text-muted-foreground sm:text-lg">
          No subscription. <Highlight>Pay once</Highlight> and keep Pro for
          good.
        </p>
      </div>

      <div className="card-chai mx-auto mt-8 max-w-md p-6">
        <p className="font-montserrat text-3xl font-semibold">
          ₹149{" "}
          <span className="text-sm font-normal text-muted-foreground">
            one-time
          </span>
        </p>

        <ul className="mt-6 space-y-2">
          {PRO_FEATURES.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm">
              <Check
                className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400"
                aria-hidden="true"
              />
              {item}
            </li>
          ))}
        </ul>

        <PaymentCheckoutButton />

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Secure checkout by Dodo Payments. Pro unlocks right after payment.
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Outside India, checkout may show your local currency plus a conversion
          fee.
        </p>
      </div>

      <p className="mt-8 text-center">
        <Link
          href="/git-visualizer"
          className="text-sm text-muted-foreground hover:text-brand"
        >
          Maybe later
        </Link>
      </p>
    </PageShell>
  );
}
