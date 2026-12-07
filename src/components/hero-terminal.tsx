const COMMANDS = [
  "git checkout -b feature/login",
  "git add .",
  'git commit -m "add login form"',
  "git merge feature/login",
];

/** The hero's one piece of media: a few commands and the graph they make. */
export function HeroTerminal() {
  return (
    <div className="overflow-hidden rounded-xl border border-card-edge-hover bg-neutral-950 text-neutral-200">
      <div className="space-y-1.5 px-5 py-4 font-mono text-xs sm:text-sm">
        {COMMANDS.map((command) => (
          <p key={command}>
            <span className="text-green-400">$ </span>
            {command}
          </p>
        ))}
      </div>
      <div className="border-t border-white/10 px-5 py-4">
        <svg
          aria-hidden="true"
          viewBox="0 0 320 90"
          className="h-auto w-full fill-neutral-950"
          strokeWidth="3"
        >
          <path d="M30 65 H290" className="fill-none stroke-neutral-400" />
          <path
            d="M90 65 C120 65 120 25 150 25 H200 C230 25 230 65 260 65"
            className="fill-none stroke-purple-400"
          />
          {[30, 90, 260].map((x) => (
            <circle
              key={x}
              cx={x}
              cy="65"
              r="9"
              className="stroke-neutral-300"
            />
          ))}
          {[150, 200].map((x) => (
            <circle
              key={x}
              cx={x}
              cy="25"
              r="9"
              className="stroke-purple-400"
            />
          ))}
          <circle cx="260" cy="65" r="4" className="fill-neutral-100" />
        </svg>
      </div>
    </div>
  );
}
