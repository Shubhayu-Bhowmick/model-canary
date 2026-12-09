import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Canvas, CornerAction } from "@/components/canvas";
import { DocNav } from "@/components/docs/doc-nav";

export default function DocsLayout({ children }: LayoutProps<"/docs">) {
  return (
    <Canvas>
      <CornerAction href="https://github.com/Shubhayu-Bhowmick/model-canary">
        Star on GitHub
      </CornerAction>
      <SiteHeader />
      <div className="relative z-10 flex w-full flex-wrap gap-x-14 gap-y-10 px-6 py-14 sm:px-10">
        <aside className="w-full shrink-0 lg:sticky lg:top-10 lg:h-fit lg:w-56">
          <DocNav />
        </aside>
        <main className="min-w-0 flex-[999_1_32rem] pb-4">{children}</main>
      </div>
      <SiteFooter />
    </Canvas>
  );
}
