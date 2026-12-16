"use client";
import { ErrorState } from "@/components/ui/core";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <ErrorState message="Something went wrong on this page. Your data has not been changed." retry={reset} />;
}
