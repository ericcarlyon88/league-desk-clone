import Link from "next/link";
import { league } from "@/config/league";

export default function AdminFrame({ children }: { children: React.ReactNode }) {
  const cfg = league();
  return (
    <div className="admin">
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-hd">
        <div className="wrap">
          <Link className="brand" href="/admin">
            <i aria-hidden />
            <span>
              <b>{cfg.siteName}</b>
              <span>Admin</span>
            </span>
          </Link>
          <Link className="btn sm" href="/" style={{ marginLeft: "auto" }}>View site</Link>
        </div>
      </header>
      {children}
    </div>
  );
}
