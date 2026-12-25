import { Link } from "one";
import { TopBar } from "@/components/shell/TopBar";
import { Button } from "@/components/ui/button";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { totalTools } from "@/lib/registry";

export function NotFoundScreen() {
  return (
    <>
      <HeadInfo
        title="Page not found"
        description={`The page you requested could not be found. Browse ${totalTools} free tools on Everything Kit.`}
        noindex
      />
      <TopBar crumbs={[{ label: "404" }]} />
      <main className="grid min-h-[calc(100dvh-var(--header-height))] place-items-center px-4">
        <div className="w-full max-w-md text-center">
          <div className="font-mono text-7xl font-bold leading-none tracking-tight text-muted-foreground/50 sm:text-8xl">404</div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">This page doesn't exist.</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">The tool you want probably does.</p>
          <Button render={<Link href="/" />} className="mt-6">
            Back to all tools
          </Button>
        </div>
      </main>
    </>
  );
}
