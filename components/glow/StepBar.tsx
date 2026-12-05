const STEPS = ["Skin scan", "Your plan", "Book"];

/** The flow really is a sequence, so it gets a numbered progress bar. */
export default function StepBar({ step }: { step: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "current" : "todo";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined} className="space-y-1.5">
              <div className={`h-1 rounded-full ${state === "todo" ? "bg-line" : "bg-pink"}`} />
              <p className={`text-[12px] font-semibold ${state === "todo" ? "text-gray/70" : "text-dark"}`}>
                {n}. {label}
              </p>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
