import { useState, useEffect, useRef } from 'react'
import { motion, useMotionValue, useSpring, AnimatePresence } from 'framer-motion'
import { DotLottieReact } from '@lottiefiles/dotlottie-react'
import './Loader.css'

const BRAND_PHRASES = [
  'SYSTEM: INITIALIZING...',
  'GEAR: CALIBRATING POWER...',
  'ACTION: SHATTER LIMITS...',
  'ENERGY: RESTLESS FORCE...',
  'DRIVE: RAW INTENSITY...',
  'FUEL: SCIENTIFIC MASS...',
  'FLEX: UNLEASH THE BEAST...',
  'LOAD: COMPLETED.'
]

/**
 * LoaderReveal - Zero-jank preloader: drives 0->100% progress via refs + GPU clip-path
 * (0 React re-renders during the progress sweep) before lifting the 4 curtains.
 */
export default function LoaderReveal({ isFirstLoad, onComplete }) {
  const [startCurtainLift, setStartCurtainLift] = useState(false)
  const [isComplete, setIsComplete] = useState(false)

  const logoFillRef = useRef(null)
  const percentRef = useRef(null)
  const phraseRef = useRef(null)
  const done = useRef(false)

  const isMobile = typeof window !== 'undefined' && (
    window.innerWidth <= 768 || window.matchMedia('(hover: none) and (pointer: coarse)').matches
  )

  // Mouse Glow Position Tracking (desktop only)
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)
  const springX = useSpring(mouseX, { damping: 45, stiffness: 250 })
  const springY = useSpring(mouseY, { damping: 45, stiffness: 250 })

  useEffect(() => {
    if (typeof window === 'undefined' || isMobile || !isFirstLoad) return
    mouseX.set(window.innerWidth / 2)
    mouseY.set(window.innerHeight / 2)

    const handleMouseMove = (e) => {
      mouseX.set(e.clientX)
      mouseY.set(e.clientY)
    }
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [mouseX, mouseY, isMobile, isFirstLoad])

  // Single-loop ref-driven progress driver (0 React re-renders during 0 -> 100%)
  useEffect(() => {
    if (done.current) return
    done.current = true

    if (!isFirstLoad) {
      const t = window.setTimeout(() => {
        setIsComplete(true)
        onComplete?.()
      }, 280)
      return () => {
        window.clearTimeout(t)
        done.current = false
      }
    }

    let raf = 0
    let liftTimer = null
    const DURATION = 1200
    const start = performance.now()
    let lastShownPct = -1
    let lastPhraseIdx = -1

    const step = (ts) => {
      const elapsed = Math.max(0, ts - start)
      const raw = Math.min(1, elapsed / DURATION)
      // Smooth cubic ease-out for silky counter progression
      const eased = 1 - Math.pow(1 - raw, 2.2)
      const pct = eased * 100

      if (logoFillRef.current) {
        logoFillRef.current.style.clipPath = `inset(${100 - pct}% 0 0 0)`
      }

      const rounded = Math.round(pct)
      if (rounded !== lastShownPct) {
        lastShownPct = rounded
        if (percentRef.current) {
          percentRef.current.textContent = `${String(rounded).padStart(3, '0')}%`
        }
        const phraseIndex = Math.min(
          Math.floor((pct / 100) * BRAND_PHRASES.length),
          BRAND_PHRASES.length - 1
        )
        if (phraseIndex !== lastPhraseIdx) {
          lastPhraseIdx = phraseIndex
          if (phraseRef.current) {
            phraseRef.current.textContent = BRAND_PHRASES[phraseIndex]
          }
        }
      }

      if (raw >= 1) {
        liftTimer = window.setTimeout(() => {
          setStartCurtainLift(true)
        }, 280)
        return
      }
      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      if (liftTimer) window.clearTimeout(liftTimer)
      done.current = false
    }
  }, [isFirstLoad, onComplete])

  // Complete after curtains lift
  useEffect(() => {
    if (!startCurtainLift) return
    onComplete?.()

    const timer = window.setTimeout(() => {
      setIsComplete(true)
      try {
        sessionStorage.setItem('loader_shown', 'true')
      } catch (e) {}
    }, 1300)

    return () => window.clearTimeout(timer)
  }, [startCurtainLift, onComplete])

  if (isComplete) return null

  return (
    <div className="loader-reveal-wrapper">
      {/* The 4 curtains */}
      <div className="page-loader__curtains">
        {[0, 1, 2, 3].map((i) => (
          <motion.div
            key={i}
            className="page-loader__curtain"
            initial={{ y: '0%' }}
            animate={startCurtainLift ? { y: '-100%' } : { y: '0%' }}
            transition={{
              duration: 1.05,
              ease: [0.85, 0, 0.15, 1],
              delay: i === 0 ? 0.04 : i === 1 ? 0.18 : i === 2 ? 0.10 : 0.24
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: `${i * 25}%`,
              width: '25%',
              height: '100vh',
              background: '#0a0a0a',
              zIndex: 99998,
              willChange: 'transform',
            }}
          />
        ))}
      </div>

      {/* Grid lines */}
      {isFirstLoad && (
        <>
          <div className="page-loader__grid-line page-loader__grid-line--v1" style={{ zIndex: 99999 }} />
          <div className="page-loader__grid-line page-loader__grid-line--v2" style={{ zIndex: 99999 }} />
          <div className="page-loader__grid-line page-loader__grid-line--h1" style={{ zIndex: 99999 }} />
          <div className="page-loader__grid-line page-loader__grid-line--h2" style={{ zIndex: 99999 }} />
        </>
      )}

      {/* Mouse glow (desktop only) */}
      {isFirstLoad && !isMobile && (
        <motion.div className="loader-radial-glow" style={{ left: springX, top: springY, zIndex: 99999 }} />
      )}

      {/* Scanlines */}
      {isFirstLoad && <div className="loader-scanlines" style={{ zIndex: 99999 }} />}

      {/* Lightning animation - desktop only (skips heavy DotLottie WASM init on mobile startup) */}
      {isFirstLoad && !startCurtainLift && !isMobile && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 99997,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <DotLottieReact
            src="/lightning.lottie"
            loop
            autoplay
            style={{
              width: '100%',
              height: '100%',
              maxWidth: '1200px',
              maxHeight: '1200px',
            }}
          />
        </div>
      )}

      {/* Loader content */}
      <AnimatePresence>
        {isFirstLoad && (
          <motion.div
            initial={{ opacity: 1, y: 0 }}
            animate={startCurtainLift ? { opacity: 0, y: -30 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <div className="page-loader__content">
              <div className="loader-corners" />

              <div className="page-loader__logo-wrapper">
                <img
                  src="/flexlgo.png"
                  className="logo-base"
                  alt=""
                  decoding="async"
                />
                <div
                  ref={logoFillRef}
                  className="logo-fill"
                  style={{ clipPath: 'inset(100% 0 0 0)' }}
                >
                  <img
                    src="/flexlgo.png"
                    className="logo-vivid"
                    alt="FLEX SUPPS"
                    decoding="async"
                  />
                </div>
              </div>

              <div className="page-loader__info">
                <span ref={percentRef} className="loader-percent font-display">000%</span>
                <span ref={phraseRef} className="loader-phrase">{BRAND_PHRASES[0]}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Repeat visit flash */}
      {!isFirstLoad && (
        <motion.div
          className="page-loader-flash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            inset: 0,
            background: '#0a0a0a',
            zIndex: 99999,
          }}
        />
      )}
    </div>
  )
}
