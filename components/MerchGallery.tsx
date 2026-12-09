'use client'

import { useId, useState } from 'react'
import type { ShopifyImage } from '@/lib/types'
import MerchImage from './MerchImage'

export default function MerchGallery({ images, title }: { images: ShopifyImage[]; title: string }) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const mainId = useId()
  const selected = images[selectedIndex] ?? images[0]

  if (!selected) return null

  return (
    <div className="merch-gallery" role="group" aria-label={`${title} photos`}>
      <div className="merch-gallery-main" id={mainId}>
        <MerchImage
          key={selectedIndex}
          image={selected}
          alt={`${title}, photo ${selectedIndex + 1}${selected.altText ? `: ${selected.altText}` : ''}`}
          sizes="(max-width: 760px) 100vw, 55vw"
          eager
        />
      </div>
      {images.length > 1 && (
        <>
          <div className="merch-gallery-thumbs" role="group" aria-label="Choose a product photo">
            {images.map((image, index) => (
              <button
                key={`${image.url}-${index}`}
                type="button"
                className="merch-thumb"
                aria-label={`View photo ${index + 1} of ${images.length}`}
                aria-pressed={index === selectedIndex}
                aria-controls={mainId}
                onClick={() => setSelectedIndex(index)}
              >
                <MerchImage image={image} alt="" sizes="(max-width: 760px) 25vw, 14vw" />
              </button>
            ))}
          </div>
          <p className="sr-only" role="status">Showing photo {selectedIndex + 1} of {images.length}</p>
        </>
      )}
    </div>
  )
}
