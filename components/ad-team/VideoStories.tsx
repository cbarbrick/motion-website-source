'use client'
import { memo } from 'react'
import styles from './ProductProof.module.css'
const clips = [
  { name: 'SteveWillDoIt', file: 'steve', duration: '48 SEC' },
  { name: 'Andy Glaze', file: 'andy', duration: '12 SEC' },
  { name: 'Jack Doherty', file: 'jack', duration: '21 SEC' },
  { name: 'Fred Beck', file: 'fred', duration: '50 SEC' },
] as const
export default memo(function VideoStories() {
  return <section id="video-stories" className={styles.section} aria-labelledby="stories-heading"><h2 id="stories-heading">Your favorite<br />influencers’ experience.</h2><div className={styles.videos}>{clips.map(c => <article key={c.file}><div className={styles.videoFrame}><video controls playsInline preload="none" poster={`/creators/${c.file}/testimonial-poster.jpg`} aria-label={`${c.name} MOTION testimonial`} onPlay={event => { const playing = event.currentTarget; playing.closest('section')?.querySelectorAll('video').forEach(video => { if (video !== playing) video.pause() }) }}><source src={`/creators/${c.file}/testimonial.mp4`} type="video/mp4" /></video><span>{c.duration}</span></div><div className={styles.videoCaption}><h3>{c.name}</h3></div></article>)}</div></section>
})
