'use client'

import { useEffect, useRef, useState } from 'react'
import type { AthleteFilm } from '@/lib/athlete-landings'
import styles from './AthleteLanding.module.css'

export default function AthleteHeroFilm({ film }: { film: AthleteFilm }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const manuallyPaused = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let disposed = false
    let request = 0
    const sync = () => {
      const currentRequest = ++request
      if (!visible || document.hidden || reduced.matches || manuallyPaused.current) {
        video.pause()
        return
      }
      video.play().then(() => {
        if (disposed || currentRequest !== request || !visible || document.hidden) video.pause()
      }).catch(() => {
        // Tapping the film can start playback when autoplay is restricted.
      })
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.2
      sync()
    }, { threshold: [0, 0.2] })
    observer.observe(video)
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    return () => {
      disposed = true
      request++
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
      video.pause()
    }
  }, [])

  const togglePlayback = () => {
    const video = videoRef.current
    if (!video) return
    const needsReload = failed || Boolean(video.error) || video.networkState === video.NETWORK_NO_SOURCE
    if (!video.paused && !needsReload) {
      manuallyPaused.current = true
      video.pause()
    } else {
      manuallyPaused.current = false
      setFailed(false)
      if (needsReload) video.load()
      video.play().catch(() => setFailed(true))
    }
  }

  return (
    <div className={styles.heroFilm} role="region" aria-label={film.label}>
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="none"
        poster={film.poster}
        style={film.position ? { objectPosition: film.position } : undefined}
        onPlay={() => { setPlaying(true); setFailed(false) }}
        onPause={() => setPlaying(false)}
        onError={() => { setPlaying(false); setFailed(true) }}
        aria-hidden="true"
      >
        <source src={film.src} type="video/mp4" />
      </video>
      <button className={styles.heroFilmToggle} type="button" onClick={togglePlayback} aria-label={`${failed ? 'Retry' : playing ? 'Pause' : 'Play'} ${film.label}`} />
      {failed && <p className={styles.heroFilmError} role="status">Film unavailable. <a href={film.sourceUrl} target="_blank" rel="noopener noreferrer">{film.sourceLabel}</a></p>}
    </div>
  )
}
