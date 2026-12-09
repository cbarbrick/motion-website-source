'use client'

import { useState } from 'react'
import Image from 'next/image'
import { formatViews, type ViralVideo } from '@/lib/creators'
import VideoModal from './VideoModal'

// The creator's most-viral videos as thumbnail cards; tapping one opens it in a full-screen popup
// player (VideoModal — portaled to body so it floats above the page).
export default function CreatorViral({ videos, accent }: { videos: ViralVideo[]; accent: string }) {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <>
      <div className="cr-viral-grid">
        {videos.map((vid, i) => (
          <button key={i} className="cr-viral-card" onClick={() => setOpen(i)} type="button">
            <div className="cr-viral-media">
              <Image src={vid.thumb} alt={vid.label ?? 'Video'} fill sizes="(max-width: 900px) 33vw, 280px" style={{ objectFit: 'cover' }} />
              <span className="cr-viral-play" style={{ background: accent }} aria-hidden>
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              </span>
              <span className="cr-viral-views">{formatViews(vid.plays)} views</span>
            </div>
            {vid.label && <p className="cr-viral-cap">{vid.label}</p>}
          </button>
        ))}
      </div>

      {open !== null && (
        <VideoModal src={videos[open].src} poster={videos[open].thumb} onClose={() => setOpen(null)} />
      )}
    </>
  )
}
