'use client'

import { useEffect, useRef } from 'react'
import styles from '@/app/motion-mafia/page.module.css'

export default function MafiaDropVideo() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const inView = useRef(false)
  const manuallyPaused = useRef(false)
  const automaticPause = useRef(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let active = true
    let pending = false

    const canPlay = () => active && inView.current && !document.hidden && !manuallyPaused.current && !video.ended
    const pause = () => {
      if (!video.paused) {
        automaticPause.current = true
        video.pause()
      }
    }
    const sync = () => {
      if (!canPlay()) { pause(); return }
      if (pending || !video.paused) return
      pending = true
      // Leave sound enabled; native video controls handle any required gesture.
      video.play().then(() => {
        if (!canPlay()) pause()
      }).catch(() => {
        // A browser can require the viewer to use the native play control.
      }).finally(() => { pending = false })
    }
    const onPause = () => {
      if (automaticPause.current) automaticPause.current = false
      else if (inView.current && !document.hidden && !video.ended) manuallyPaused.current = true
    }
    const onPlay = () => {
      manuallyPaused.current = false
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView.current = entry.isIntersecting && entry.intersectionRatio >= 0.5
      sync()
    }, { threshold: [0, 0.5] })

    observer.observe(video)
    video.addEventListener('pause', onPause)
    video.addEventListener('play', onPlay)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      inView.current = false
      observer.disconnect()
      video.removeEventListener('pause', onPause)
      video.removeEventListener('play', onPlay)
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [])

  return <div className={styles.filmFrame}>
    <video ref={videoRef} controls controlsList="nofullscreen nodownload noremoteplayback noplaybackrate" disablePictureInPicture disableRemotePlayback playsInline preload="none" poster="/mafia/film-poster-v5.jpg" width={720} height={1280} aria-label="David explains the MOTION MAFIA box and everything inside, with captions in the video">
      <source src="/mafia/motion-mafia-giveaway-v5.mp4" type="video/mp4" />
      <a href="/mafia/motion-mafia-giveaway-v5.mp4">Watch David explain the MOTION MAFIA box</a>
    </video>
  </div>
}
