import { notFound } from 'next/navigation';
import { SCREENS, screenBySlug } from '@/lib/routes';
import { Screen } from '@/components/shell/AppShell';

export const dynamicParams = false; // unknown URLs → 404
export function generateStaticParams() { return SCREENS.map((s) => ({ screen: s.slug })); }
export async function generateMetadata({ params }) { const { screen } = await params; return { title: screenBySlug(screen)?.title }; }

export default async function ScreenPage({ params }) {
  const { screen } = await params;
  if (!screenBySlug(screen)) notFound();
  return <Screen slug={screen} />;
}
