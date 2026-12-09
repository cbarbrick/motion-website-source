import CampaignSite from '@/components/black-friday/CampaignSite';
import { previewProps } from '@/lib/black-friday/black-friday';
import { pageMetadata } from '@/lib/site';
export const dynamic = 'force-dynamic';
export const metadata = pageMetadata('/', { title: 'Christmas Deals | MOTION', description: 'Shop current MOTION Christmas deals on first subscription boxes, one-time pouch boxes and merch. Nicotine-free dietary supplement in a pouch format.' });
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
 return <CampaignSite {...previewProps(await searchParams)} page="home" />;
}
