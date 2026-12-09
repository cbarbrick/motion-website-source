'use client';
import { useEffect, useRef, useState } from 'react';
export default function HeroFilm() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const paused = useRef(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 760px)');
    let visible = true;
    let disposed = false;
    const sync = () => {
      if (!visible || document.hidden || reduce.matches || paused.current) video.pause();
      else video.play().then(() => { if (disposed || !visible || document.hidden || reduce.matches || paused.current) video.pause(); }).catch(() => {});
    };
    const updatePoster = () => { video.poster = `/black-friday/campaign/hero-product-${mobile.matches ? 'mobile' : 'desktop'}.jpg?v=homepage-cut-v1`; };
    const updateFormat = () => { updatePoster(); video.load(); sync(); };
    updatePoster();
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(video);
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    mobile.addEventListener('change', updateFormat);
    sync();
    return () => { disposed = true; observer.disconnect(); document.removeEventListener('visibilitychange', sync); reduce.removeEventListener('change', sync); mobile.removeEventListener('change', updateFormat); video.pause(); };
  }, []);
  return <>
    <div className="bf-hero-film"><video ref={ref} muted loop playsInline controls={false} disablePictureInPicture disableRemotePlayback controlsList="nodownload nofullscreen noremoteplayback" x-webkit-airplay="deny" tabIndex={-1} poster="/black-friday/campaign/hero-product-desktop.jpg?v=homepage-cut-v1" preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)} aria-hidden="true"><source media="(max-width: 760px)" src="/black-friday/campaign/hero-product-mobile.mp4?v=homepage-cut-v1" type="video/mp4" /><source src="/black-friday/campaign/hero-product-desktop.mp4?v=homepage-cut-v1" type="video/mp4" /></video></div>
    <button className="bf-film-accessibility-control" type="button" aria-label={playing ? 'Pause background film' : 'Play background film'} onClick={() => {
      const video = ref.current;
      if (!video) return;
      if (playing) { paused.current = true; video.pause(); }
      else { paused.current = false; if (failed) video.load(); video.play().then(() => setFailed(false)).catch(() => setFailed(true)); }
    }}>{failed ? 'Retry background video' : playing ? 'Pause background video' : 'Play background video'}</button>
  </>;
}
