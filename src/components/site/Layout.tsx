import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { ThemeToggle } from "./ThemeToggle";


function NavLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="text-sm text-muted-foreground transition-colors hover:text-primary"
      activeProps={{ className: "text-primary" }}
      activeOptions={{ exact: to === "/" }}
    >
      {children}
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border/60 sticky top-0 z-20 backdrop-blur-md bg-background/80">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-2 group">
            <span className="text-primary font-bold tracking-tight">
              <span className="opacity-60">$</span> omni
            </span>
            <span className="text-muted-foreground text-xs hidden sm:inline">
              · texitcoin token explorer
            </span>
          </Link>
          <nav className="flex items-center gap-5">
            <NavLink to="/">Tokens</NavLink>
            <NavLink to="/create">Create</NavLink>
            <NavLink to="/send">Send</NavLink>
            <NavLink to="/mint">Mint</NavLink>
            <NavLink to="/burn">Burn</NavLink>
            <ThemeToggle />
          </nav>
        </div>
      </header>


      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8">{children}</main>

      <footer className="border-t border-border/60 mt-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 flex flex-col gap-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <span className="text-primary">omni</span> · class-c on texitcoin · keys stay in
              your browser
            </span>
            <span className="font-mono">
              <a
                href="https://mempool.texitcoin.org"
                target="_blank"
                rel="noreferrer"
                className="hover:text-primary"
              >
                mempool ↗
              </a>
              <span className="mx-2 opacity-40">|</span>
              <a
                href="https://explorer.texitcoin.org"
                target="_blank"
                rel="noreferrer"
                className="hover:text-primary"
              >
                explorer ↗
              </a>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/40">
            <span>
              part of the{" "}
              <a
                href="https://honest.money"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                honest.money
              </a>{" "}
              ecosystem
            </span>
            <span className="flex items-center gap-3">
              <Link to="/terms" className="hover:text-primary">
                terms
              </Link>
              <span className="opacity-40">|</span>
              <Link to="/privacy" className="hover:text-primary">
                privacy
              </Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
