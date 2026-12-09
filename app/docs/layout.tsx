import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DocNav } from "@/components/docs/doc-nav";

export default function DocsLayout({ children }: LayoutProps<"/docs">) {
  return (
    <>
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-wrap gap-x-12 gap-y-10 px-6 py-14">
        <aside className="w-full shrink-0 lg:sticky lg:top-24 lg:h-fit lg:w-56">
          <DocNav />
        </aside>
        <main className="min-w-0 flex-[999_1_32rem]">{children}</main>
      </div>
      <SiteFooter />
    </>
  );
}
