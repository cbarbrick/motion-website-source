/** One entrance per mount, with a static fallback and no offscreen playback. */
export function createHeroProductVideo(
  host: HTMLDivElement,
  video: HTMLVideoElement,
  src: string,
  onReady: () => void,
  onStatic: () => void,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let disposed = false;
  let visible = false;
  let finished = reduced.matches;
  let failed = false;

  const updatePhase = () => {
    host.dataset.elapsed = video.currentTime.toFixed(3);
    host.dataset.phase = finished || failed || video.ended ? 'settled' : 'animating';
  };
  const fail = () => {
    if (disposed || failed) return;
    failed = true;
    video.pause();
    host.dataset.phase = 'settled';
    onStatic();
  };
  const sync = () => {
    if (disposed) return;
    if (reduced.matches) {
      finished = true;
      video.pause();
      updatePhase();
      // Keep the finished poster visible if the preference changes mid-shot.
      // Re-enabling motion must not reveal the paused intermediate frame.
      onStatic();
      return;
    }
    if (finished || failed || !visible || document.hidden) {
      video.pause();
      return;
    }
    if (!video.getAttribute('src')) video.src = src;
    void video.play().then(() => {
      if (disposed || finished || !visible || document.hidden || reduced.matches) video.pause();
    }).catch(error => {
      if (!disposed && visible && !document.hidden && !finished && error.name !== 'AbortError') fail();
    });
  };
  const playing = () => {
    if (disposed) return;
    onReady();
    updatePhase();
  };
  const ended = () => { finished = true; updatePhase(); };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  host.dataset.phase = finished ? 'settled' : 'loading';
  host.dataset.elapsed = '0.000';
  video.addEventListener('playing', playing);
  video.addEventListener('timeupdate', updatePhase);
  video.addEventListener('ended', ended);
  video.addEventListener('error', fail);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  observer.observe(host);

  return () => {
    disposed = true;
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', sync);
    video.removeEventListener('playing', playing);
    video.removeEventListener('timeupdate', updatePhase);
    video.removeEventListener('ended', ended);
    video.removeEventListener('error', fail);
    video.pause();
    video.removeAttribute('src');
    video.load();
  };
}
