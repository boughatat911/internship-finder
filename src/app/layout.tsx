import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { profileProblem } from "@/lib/profile";

export const metadata: Metadata = { title: { default: "Internship finder", template: "%s · Internship finder" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const theme = `try{var t=localStorage.getItem("theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  const problem = profileProblem();
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>
        {problem ? null : <Nav />}
        <main className="mx-auto max-w-[1240px] px-4 pb-20 pt-6 sm:px-6">{problem ? <Setup problem={problem} /> : children}</main>
      </body>
    </html>
  );
}

function Setup({ problem }: { problem: string }) {
  const missing = problem.startsWith("No profile yet");
  return (
    <section className="grid max-w-[68ch] gap-3">
      <h1>{missing ? "Set up your profile" : "Your profile needs a correction"}</h1>
      {missing ? <><p>This app ranks companies and writes messages from your own CV and GitHub, so it needs a profile first.</p><ol className="list-decimal pl-6"><li>Open this folder in Claude Code.</li><li>Type <code>/setup</code>.</li><li>Give your CV file and your GitHub username.</li></ol><p className="text-mute">Reload this page when the setup is finished.</p></> : <pre className="panel overflow-x-auto whitespace-pre-wrap p-4">{problem}</pre>}
    </section>
  );
}
