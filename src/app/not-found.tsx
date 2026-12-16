import Link from "next/link";
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">The link may be old, or the record may have been removed.</p>
      <Link href="/dashboard" className="font-medium text-primary underline-offset-4 hover:underline dark:text-ring">Go to the dashboard</Link>
    </main>
  );
}
