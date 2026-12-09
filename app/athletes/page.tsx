import CampaignSite from '@/components/black-friday/CampaignSite';
import AthletesContent from '@/components/black-friday/AthletesContent';
import { previewProps } from '@/lib/black-friday/black-friday';
import { pageMetadata } from '@/lib/site';
export const dynamic = 'force-dynamic';
export const metadata = pageMetadata('/athletes', { title: 'Meet Our Athletes | MOTION', description: 'Meet Team MOTION: Tommy McMillen, Andy Glaze, Christine Ferea, Brendan Allen, Kai Kamaka III and Connor O’Sullivan.' });
export default async function Athletes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
 return <CampaignSite {...previewProps(await searchParams)} page="athletes"><AthletesContent /></CampaignSite>;
}
