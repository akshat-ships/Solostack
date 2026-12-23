/** Each setup page brings its own frame, so Ivo can sit beside the question. */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-surface="workspace" className="min-h-dvh bg-card text-foreground">
      {children}
    </div>
  );
}
