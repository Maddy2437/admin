import { Connection } from "@/components/Connection";
import { PanelsTopLeft } from "lucide-react";
export default function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-between p-6 sm:p-14">
      <header className="flex items-center gap-3 text-sm">
        <PanelsTopLeft aria-hidden /> Administration · Development
      </header>
      <div className="py-16">
        <h1 className="font-semibold text-5xl tracking-tight sm:text-7xl">
          Store operations
        </h1>
        <p className="mt-5 max-w-md">
          Dashboard access is disabled during development.
        </p>
      </div>
      <Connection />
    </main>
  );
}
