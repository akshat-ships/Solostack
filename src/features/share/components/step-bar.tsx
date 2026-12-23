/** "3 of 8" with a bar, for forms that ask one thing at a time. */
export function StepBar({ step, of }: { step: number; of: number }) {
  return (
    <div className="flex items-center gap-4">
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={of}
        aria-valuenow={step}
        className="h-2.5 flex-1 overflow-hidden rounded-full bg-primary/15"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${of > 0 ? (step / of) * 100 : 0}%` }}
        />
      </div>
      <span className="text-sm tabular-nums text-muted-foreground">
        {step} of {of}
      </span>
    </div>
  );
}
