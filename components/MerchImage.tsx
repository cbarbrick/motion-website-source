import Image from 'next/image'
import type { ShopifyImage } from '@/lib/types'
import styles from './MerchPreorders.module.css'

export default function MerchImage({ image, alt, sizes, eager = false }: {
  image: ShopifyImage
  alt: string
  sizes: string
  eager?: boolean
}) {
  // Every surface uses the same white canvas and uncropped, centered image.
  // Native dimension limits prevent small sources from being stretched.
  return (
    <span className={styles.imageCanvas}>
      <Image src={image.url} alt={alt} width={image.width || 900} height={image.height || 900}
        sizes={sizes} quality={90} loading={eager ? 'eager' : 'lazy'}
        style={{ objectFit: 'contain', objectPosition: 'center', maxWidth: image.width || 900, maxHeight: image.height || 900 }} />
    </span>
  )
}
