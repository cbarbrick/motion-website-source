'use client'

import Image from 'next/image'
import { useState } from 'react'
import styles from './MafiaProductGallery.module.css'

const products = [
  { id: 'presentation-box-v2', label: 'The box', alt: 'Black MOTION MAFIA presentation box with updated can designs visible through three flavor windows' },
  { id: 'blue-raspberry-sleeve-v2', label: 'Blue Raspberry', alt: 'Five stacked Blue Raspberry MOTION cans with the updated black lids, white wordmark and cyan bands' },
  { id: 'mint-sleeve-v2', label: 'Mint', alt: 'Five stacked Mint MOTION cans with the updated black lids, white wordmark and mint-green bands' },
  { id: 'mango-sleeve-v2', label: 'Mango', alt: 'Five stacked Mango MOTION cans with the updated black lids, white wordmark and orange bands' },
  { id: 'black-mafia-hat-no-sticker', label: 'Mafia hat', alt: 'Black mesh MOTION MAFIA trucker hat with a white embroidered patch' },
  { id: 'charcoal-mafia-shirt-back', label: 'Mafia shirt', alt: 'Back view of the washed-charcoal MOTION tee with the cream distressed shield, MOTION wordmark and three-slash graphic' },
  { id: 'regular-motion-chain', label: 'MOTION chain', alt: 'Regular silver MOTION chain with outlined MOTION pendant' },
  { id: 'mafia-sticker-pack', label: 'Sticker pack', alt: 'Three MOTION MAFIA stickers: wordmark, bandana skull and ornate spade' },
]

function BoxContents({ thumbnail = false }: { thumbnail?: boolean }) {
  return <div className={styles.collection} aria-hidden="true">
    {products.map(product => <div key={product.id} className={styles[product.id]}>
      <Image src={`/mafia/products/${product.id}.webp`} alt="" fill sizes={thumbnail ? '40px' : '(max-width: 760px) 45vw, 320px'} />
    </div>)}
  </div>
}

export default function MafiaProductGallery() {
  const [selected, setSelected] = useState<string | null>(null)
  const product = products.find(item => item.id === selected)

  return <div className={styles.gallery} id="inside-the-box" aria-label="Box contents gallery">
    <figure className={styles.stage}>
      <div className={styles.visual}>
        {product ? <Image key={product.id} src={`/mafia/products/${product.id}.webp`} alt={product.alt} fill sizes="(max-width: 760px) 90vw, 600px" /> : <>
          <BoxContents />
          <span className={styles.srOnly}>The MOTION MAFIA presentation box, Blue Raspberry, Mint and Mango sleeves, T-shirt and hat options, regular MOTION chain and sticker pack. Each box includes your choice of a T-shirt or hat.</span>
        </>}
      </div>
      <figcaption aria-live="polite">{product?.label ?? 'Box + contents'}</figcaption>
    </figure>
    <div className={styles.thumbnails} aria-label="Choose a product to view">
      <button type="button" aria-label="View box and all contents" aria-pressed={selected === null} onClick={() => setSelected(null)}><span className={styles.thumbnailArt}><BoxContents thumbnail /></span><span>All</span></button>
      {products.map(item => <button key={item.id} type="button" aria-label={`View ${item.label}`} aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}><span className={styles.thumbnailArt}><Image src={`/mafia/products/${item.id}.webp`} alt="" fill sizes="80px" /></span><span>{item.label}</span></button>)}
    </div>
  </div>
}
