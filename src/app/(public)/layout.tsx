import type { ReactNode } from "react";
import { PublicHeader } from "./header";
import { loadPublic } from "./load";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const { info, signedIn } = await loadPublic();
  return <div className="flex h-dvh flex-col"><PublicHeader name={info.name} hasLogo={info.hasLogo} signedIn={signedIn} />{children}</div>;
}
