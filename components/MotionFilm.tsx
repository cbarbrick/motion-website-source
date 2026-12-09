"use client";

import { useEffect, useRef, useState } from "react";

export default function MotionFilm() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const manuallyPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let disposed = false;
    let request = 0;
    const sync = () => {
      const currentRequest = ++request;
      if (!visible || document.hidden || reduced.matches || manuallyPaused.current) {
        video.pause();
        return;
      }
      video.play().then(() => {
        // A slow load must not start playback after the viewer has scrolled away.
        if (disposed || currentRequest !== request || !visible || document.hidden) video.pause();
      }).catch(() => {
        // If autoplay is restricted, tapping the film can still start playback.
        // Media/network failures are reported by the video error event below.
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.3;
      sync();
    }, { threshold: [0, 0.3], rootMargin: "-76px 0px 0px" });
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      disposed = true; request++;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      video.pause();
    };
  }, []);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      manuallyPaused.current = true;
      video.pause();
    } else {
      manuallyPaused.current = false;
      setFailed(false);
      if (video.error) video.load();
      video.play().catch(() => setFailed(true));
    }
  };

  return (
    <section className="me-film" id="motion-film" aria-label="The MOTION lifestyle film">
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        controls={false}
        controlsList="nodownload nofullscreen noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        preload="none"
        poster="/campaign/hero-poster.jpg"
        onPlay={() => { setPlaying(true); setFailed(false); }}
        onPause={() => setPlaying(false)}
        onError={() => { setFailed(true); setPlaying(false); }}
        aria-hidden="true"
      >
        <source src="/campaign/hero-montage.mp4" type="video/mp4" />
      </video>
      <button
        className="me-film-toggle"
        type="button"
        onClick={togglePlayback}
        aria-label={failed ? "Retry playing the MOTION film" : playing ? "Pause the MOTION film" : "Play the MOTION film"}
      />
      {failed && <p className="sr-only" role="status">The film couldn’t load. Activate the film to try again.</p>}
    </section>
  );
}
