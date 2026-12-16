import { BriefcaseBusiness, CircleHelp, ClipboardCheck, Hand, Lock, UserRound, type LucideIcon } from "lucide-react";
import { Button, Card } from "@/components/ui/core";
import type { Reason } from "@/lib/ask";

const HELP = "I can only count students: by generation, class, program, province, gender or status.";
/** Says why there is no answer, then what can be asked instead. */
const WHY: Record<Reason, { icon: LucideIcon; title: string; text: string }> = {
  greeting: { icon: Hand, title: "Hello! Ask me about our students", text: `I am a search, not a person, so I cannot chat. ${HELP}` },
  unrelated: { icon: CircleHelp, title: "This question is not about our student numbers", text: HELP },
  personal: { icon: Lock, title: "Personal details are private", text: "Names, phone numbers, addresses and other details of a student are never shown on this page. You can ask how many students there are. School staff can sign in to see student records." },
  results: { icon: ClipboardCheck, title: "Grades and exam results are not public", text: "This page only shows how many students there are, not how well they did. School staff can sign in to see results." },
  jobs: { icon: BriefcaseBusiness, title: "Jobs and internships are not part of this search", text: "This page only shows how many students there are. School staff can sign in to see career information." },
  staff: { icon: UserRound, title: "This search is about students, not staff", text: HELP },
  empty: { icon: CircleHelp, title: "Type a question first", text: HELP },
};

export function NoAnswer({ reason, unknown, examples, onAsk }: { reason: Reason; unknown: string[]; examples: string[]; onAsk: (q: string) => void }) {
  const { icon: Icon, title, text } = WHY[reason];
  return (
    <Card className="rise mx-auto flex max-w-2xl flex-col gap-4 p-5 sm:flex-row md:p-6">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary dark:text-ring"><Icon className="size-6" aria-hidden /></span>
      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-balance">{title}</h2>
        <p className="mt-1 text-base text-muted-foreground">{text}</p>
        {reason === "unrelated" && unknown.length > 0 && <p className="mt-2 text-[13px] text-muted-foreground">Not understood: <strong className="font-medium text-foreground">{unknown.join(", ")}</strong></p>}
        <p className="mt-4 mb-2 font-medium">You could ask</p>
        <ul className="grid justify-items-start gap-2">{examples.slice(0, 3).map((x) => <li key={x}><Button variant="outline" onClick={() => onAsk(x)} className="h-auto min-h-11 py-2 text-left whitespace-normal md:h-auto md:min-h-9">{x}</Button></li>)}</ul>
      </div>
    </Card>
  );
}
