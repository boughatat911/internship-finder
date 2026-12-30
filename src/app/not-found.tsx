import Link from "next/link";
export default function NotFound() { return <div className="grid justify-items-start gap-3"><h1>This page does not exist</h1><p>The company may have been removed, or the address is wrong.</p><Link className="btn" href="/companies">See all companies</Link></div>; }
