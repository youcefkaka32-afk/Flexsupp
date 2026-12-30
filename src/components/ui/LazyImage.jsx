import { useState, useEffect, useRef } from 'react'
import './LazyImage.css'

export default function LazyImage({ src, alt, className = '', ...props }) {
  const [loaded, setLoaded] = useState(false)
  const [inView, setInView] = useState(false)
  const containerRef = useRef(null)
  const imgRef = useRef(null)

  useEffect(() => {
    setLoaded(false)
  }, [src])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }

    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight + 350 && rect.bottom > -350) {
      setInView(true)
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      {
        rootMargin: '450px',
        threshold: 0,
      }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Instant reveal for already-cached images
  useEffect(() => {
    if (inView && imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true)
    }
  }, [inView, src])

  return (
    <div
      ref={containerRef}
      className={`lazy-image-container ${loaded ? 'is-loaded' : ''}`}
    >
      <span className="lazy-image-corner lazy-image-corner--tl" />
      <span className="lazy-image-corner lazy-image-corner--br" />

      {!loaded && (
        <div className="lazy-image-placeholder">
          <div className="lazy-image-shimmer" />
        </div>
      )}

      {inView && (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`lazy-image-el ${loaded ? 'is-visible' : ''} ${className}`}
          {...props}
        />
      )}
    </div>
  )
}
