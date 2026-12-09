import ProductProof, { NextBatchBar } from '@/components/ad-team/ProductProof';
import CampaignSite from '@/components/black-friday/CampaignSite';
import { previewProps } from '@/lib/black-friday/black-friday';
import { getProduct } from '@/lib/shopify';
import { pageMetadata } from '@/lib/site';
export const dynamic = 'force-dynamic';
export const metadata = pageMetadata('/shop', { title: 'Build your MOTION box | MOTION', description: 'Nicotine-free dietary supplement in a pouch format. Choose Mint, Mango or Blue Raspberry. See first-box and monthly renewal prices before checkout.' });
export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
 const params = await searchParams;
 const campaign = previewProps(params);
 const product = await getProduct(process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-limitless-pouches');
 return <>
 <NextBatchBar now={campaign.initialNow} /><CampaignSite shopProof={<ProductProof />} {...campaign} page="shop" variants={product?.variants.nodes} /></>;
}
