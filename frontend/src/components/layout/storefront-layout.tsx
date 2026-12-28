import type { ReactNode } from "react";

export function StorefrontLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex h-17 max-w-6xl items-center gap-3 px-6 sm:px-10">
          <img alt="" className="size-8" width="32" height="32" src="/favicon.svg" />
          <span className="text-sm font-semibold tracking-tight">Threadline Store</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-6 py-14 sm:px-10 sm:py-24">
        {children}
      </main>
    </>
  );
}
