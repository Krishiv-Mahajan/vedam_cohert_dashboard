export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        Vedam Dashboard
      </h1>
      <p className="max-w-md text-muted-foreground">
        The project is set up. Feature modules live in{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">
          src/features
        </code>
        .
      </p>
    </main>
  );
}
