"use client";

import { useAuth } from "@clerk/nextjs";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Backdrop } from "@/components/backdrop";
import { Brand } from "@/components/brand";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero";
import { HeroTerminal } from "@/components/hero-terminal";
import { Navbar } from "@/components/navbar";
import { SectionHead } from "@/components/section-head";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardText, CardTitle } from "@/components/ui/card";
import { Highlight } from "@/components/ui/highlight";

const FREE_FEATURES = [
  "Unlimited Git commands, no login needed",
  "Live commit graph",
  "All guided demo flows",
  "Merge conflict practice in the terminal",
  "5 AI tutor messages a day with a free account",
];

const PRO_FEATURES = [
  "Everything in Free",
  "Visual merge conflict editor",
  "Save and resume your sessions",
  "100 AI tutor messages a day",
  "Priority feature requests",
];

const FEATURES = [
  {
    title: "Type real commands",
    description:
      "Not a quiz app. A terminal that accepts actual git commands and responds like you would expect.",
  },
  {
    title: "Watch the graph update live",
    description:
      "Every commit, branch and merge shows up instantly on an interactive commit graph.",
  },
  {
    title: "Nothing to lose",
    description:
      "No repos harmed. No credentials needed. Break things on purpose and learn from it.",
  },
];

const PLANS = [
  {
    name: "Free",
    price: "₹0",
    note: "forever",
    features: FREE_FEATURES,
    href: "/git-visualizer",
    action: "Start practicing",
  },
  {
    name: "Pro",
    price: "₹149",
    note: "one-time",
    features: PRO_FEATURES,
    href: "/payment",
    action: "Get Pro",
  },
];

/** The trailer waits for a click when the visitor asks for less motion. */
function stillForReducedMotion(video: HTMLVideoElement | null) {
  if (video && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    video.autoplay = false;
    video.pause();
  }
}

export default function HomePage() {
  const { isSignedIn, isLoaded } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      router.replace("/git-visualizer");
    }
  }, [isLoaded, isSignedIn, router]);

  if (!isLoaded || isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Backdrop />
      <Navbar
        layout="inline"
        logo={<Brand />}
        groups={[
          { label: "Features", href: "#features" },
          { label: "Pricing", href: "#pricing" },
        ]}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/sign-in">Log in</Link>
          </Button>
        }
      />

      <main className="mx-auto w-full max-w-6xl p-6 sm:p-12">
        <Hero
          badge="Practice without fear"
          title="Learn Git without losing your shit"
          primary={{ label: "Start practicing", href: "/git-visualizer" }}
          secondary={{ label: "See how it works", href: "#demo" }}
          media={<HeroTerminal />}
        >
          Type real commands in a terminal and watch the commit graph change.
          Practice branching, merging and rebasing in{" "}
          <Highlight>a sandbox where nothing can break</Highlight>.
        </Hero>

        <section id="demo" className="mt-16 scroll-mt-24 sm:mt-20">
          <SectionHead title="Break it, get it back">
            Turn the sound on and see{" "}
            <Highlight>how lost commits come home</Highlight>.
          </SectionHead>
          <div className="card-chai overflow-hidden">
            <video
              src="/trailer.mp4"
              poster="/trailer-poster.jpg"
              ref={stillForReducedMotion}
              className="block h-auto max-h-[80vh] w-full object-contain"
              autoPlay
              muted
              loop
              playsInline
              controls
              preload="metadata"
              aria-label="Trailer: git reset drops three commits, git reflog finds them and they are brought back"
            />
          </div>
        </section>

        <section id="features" className="mt-16 scroll-mt-24 sm:mt-20">
          <SectionHead title="Why it works">
            Three things that <Highlight>make it click</Highlight>.
          </SectionHead>
          <div className="grid gap-6 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <Card key={feature.title}>
                <CardBody>
                  <CardTitle>{feature.title}</CardTitle>
                  <CardText className="line-clamp-none text-sm">
                    {feature.description}
                  </CardText>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>

        <section id="pricing" className="mt-16 scroll-mt-24 sm:mt-20">
          <SectionHead title="Pricing">
            Practice for free with every command and demo. Pro is{" "}
            <Highlight>one payment of ₹149</Highlight>.
          </SectionHead>
          <div className="grid gap-6 md:grid-cols-2">
            {PLANS.map((plan) => (
              <Card key={plan.name}>
                <CardBody className="gap-4 p-6">
                  <CardTitle>{plan.name}</CardTitle>
                  <p className="font-montserrat text-3xl font-semibold">
                    {plan.price}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      {plan.note}
                    </span>
                  </p>
                  <ul className="mb-2 space-y-2">
                    {plan.features.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm">
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400"
                          aria-hidden="true"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Button asChild className="mt-auto w-full">
                    <Link href={plan.href}>{plan.action}</Link>
                  </Button>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <Footer
        logo={<Brand />}
        tagline="Practice Git safely"
        owner="gitshitt"
        sections={[
          {
            title: "Product",
            links: [
              { label: "Visualizer", href: "/git-visualizer" },
              { label: "Pricing", href: "#pricing" },
              { label: "Log in", href: "/sign-in" },
            ],
          },
          {
            title: "Code",
            links: [
              {
                label: "GitHub",
                href: "https://github.com/gaurav0973/gitshitt",
                external: true,
              },
            ],
          },
        ]}
      />
    </div>
  );
}
