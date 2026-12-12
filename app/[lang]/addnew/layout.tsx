import { redirect } from "next/navigation";
import { isSignedIn } from "@/lib/requireLogin";

// The page itself is a client component, so the login check lives here
export default async function AddNewLayout({ children }: { children: React.ReactNode }) {
  if (!(await isSignedIn())) redirect("/login");
  return children;
}
