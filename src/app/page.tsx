import { homeContent } from "@/content/pl/home";

function ThemeSample({ label, testId, dark }: { label: string; testId: string; dark?: boolean }) {
  return (
    <section
      data-testid={testId}
      className={`${dark ? "dark " : ""}rounded-card border border-border-strong bg-surface p-6 text-text`}
    >
      <h2 className="font-display text-2xl uppercase">{label}</h2>
      <p className="text-muted">{homeContent.description}</p>
      <span className="mt-4 inline-flex min-h-tap items-center rounded-full bg-accent px-6 font-bold text-on-accent">
        {homeContent.sampleButton}
      </span>
    </section>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto max-w-shop px-4 py-12 md:px-8">
      <h1 className="mb-8 font-display text-5xl uppercase">{homeContent.heading}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <ThemeSample label={homeContent.lightThemeLabel} testId="theme-light" />
        <ThemeSample label={homeContent.darkThemeLabel} testId="theme-dark" dark />
      </div>
    </main>
  );
}
