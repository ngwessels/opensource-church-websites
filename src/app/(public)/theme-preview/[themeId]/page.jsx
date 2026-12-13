import { notFound } from "next/navigation";

import { PublicSite } from "@/components/site/PublicSite";
import { getThemeById } from "@/lib/design/themes";
import { THEME_CATALOG } from "@/lib/design/themes/catalog";
import { buildThemePreviewFixture } from "@/lib/design/themes/preview-fixture";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Theme preview",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  if (process.env.NODE_ENV === "production") return [];
  return THEME_CATALOG.map((theme) => ({ themeId: theme.id }));
}

export default async function ThemePreviewPage({ params }) {
  if (process.env.NODE_ENV === "production") notFound();

  const { themeId } = await params;
  const theme = getThemeById(themeId);
  if (!theme || theme.id !== themeId) notFound();

  const fixture = buildThemePreviewFixture(themeId);

  return (
    <PublicSite
      siteConfig={fixture.siteConfig}
      navTree={fixture.navTree}
      navNodes={fixture.navNodes}
      quickLinks={fixture.quickLinks}
      page={fixture.page}
      pageId={fixture.page.id}
      designPreview
    />
  );
}
