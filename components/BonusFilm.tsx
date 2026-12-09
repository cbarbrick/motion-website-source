"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./BonusSpotlight.module.css";

/** Continuous muted footage that respects reduced-motion preferences. */
export default function BonusFilm() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = true;
    let playPending = false;
    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    const bounds = video.getBoundingClientRect();
    let inView = bounds.bottom > 0 && bounds.top < window.innerHeight;

    const sync = () => {
      if (!active) return;
      if (document.hidden || reducedMotion.matches) {
        video.pause();
        return;
      }
      if (!inView || playPending || !video.paused) return;

      // Reapply the properties before every attempt, including after a restored tab.
      video.muted = true;
      video.defaultMuted = true;
      playPending = true;
      video.play()
        .catch(() => { /* Retry on visibility, media readiness, or a user gesture. */ })
        .finally(() => { playPending = false; });
    };
    const resumeAfterPause = () => {
      clearTimeout(resumeTimer);
      // A browser can pause inline video without changing the document visibility.
      // Give its media state time to settle before attempting one restart.
      resumeTimer = setTimeout(sync, 200);
    };
    const reconnect = () => {
      if (video.error?.code === MediaError.MEDIA_ERR_NETWORK) video.load();
      sync();
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) sync();
    });

    video.muted = true;
    video.defaultMuted = true;
    observer.observe(video);
    video.addEventListener("canplay", sync);
    video.addEventListener("pause", resumeAfterPause);
    document.addEventListener("visibilitychange", sync);
    // These gestures unlock playback when a browser initially refuses autoplay.
    document.addEventListener("pointerup", sync, { passive: true });
    document.addEventListener("touchend", sync, { passive: true });
    document.addEventListener("keydown", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("online", reconnect);
    reducedMotion.addEventListener("change", sync);
    sync();
    return () => {
      active = false;
      clearTimeout(resumeTimer);
      observer.disconnect();
      video.removeEventListener("canplay", sync);
      video.removeEventListener("pause", resumeAfterPause);
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("pointerup", sync);
      document.removeEventListener("touchend", sync);
      document.removeEventListener("keydown", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("online", reconnect);
      reducedMotion.removeEventListener("change", sync);
      video.pause();
    };
  }, []);

  return <div className={styles.film}>
    <video ref={videoRef} className={failed ? styles.failed : undefined}
      width={1080} height={1920} autoPlay muted loop playsInline preload="auto"
      src="/campaign/urus-giveaway-film.mp4"
      controls={false} disablePictureInPicture disableRemotePlayback
      poster="/campaign/urus-giveaway-poster.jpg" aria-hidden="true"
      onPlaying={() => setFailed(false)} onError={() => setFailed(true)} />
  </div>;
}
