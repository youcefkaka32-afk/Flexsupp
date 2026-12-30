import { useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { gsap } from 'gsap'
import * as THREE from 'three'
import './HeroWithProducts.css'
import { slides, shoeMarkup } from '../../data/siteData'
import CartIcon from '../Cart/CartIcon'

// Escapes HTML special chars to prevent XSS when injecting into innerHTML
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isWebGLSupported() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')))
  } catch {
    return false
  }
}

// Parse each slide's EXACT original radial-gradient from siteData.js
function parseRadialGradient(bgStr) {
  let centerX = 0.5
  let centerY = 0.5
  const centerMatch = bgStr.match(/circle\s+at\s+([\d.]+)%\s+([\d.]+)%/)
  if (centerMatch) {
    centerX = parseFloat(centerMatch[1]) / 100
    centerY = 1.0 - parseFloat(centerMatch[2]) / 100
  }

  const colors = []
  const offsets = []
  const colorStopRegex = /(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\s+([\d.]+)%/g
  let match
  while ((match = colorStopRegex.exec(bgStr)) !== null) {
    colors.push(new THREE.Color(match[1]))
    offsets.push(parseFloat(match[2]) / 100)
  }

  while (colors.length < 4) {
    colors.push(colors[colors.length - 1] || new THREE.Color('#000000'))
    offsets.push(1.0)
  }

  return {
    center: new THREE.Vector2(centerX, centerY),
    colors: colors.slice(0, 4),
    offsets: offsets.slice(0, 4),
  }
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

// Runs AirZone's water.glsl (curlNoise liquid tear) + GlitchNoisePass (rgbWave, rgbDiff,
// 2-layer digital blocks, scanlines, whiteNoise, CircularIn fade-out) directly on
// Flex Supps' EXACT original radial-gradient colors from siteData.js.
// Uses clamp() on X so side margins stay completely clean with zero wrap artifacts,
// and smoothly decays distortion to 0 as progress -> 1 so there is ZERO last-second snap!
const fragmentShader = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uScanFreq;
  uniform vec2 uResolution;

  uniform vec2 uPrevCenter;
  uniform vec3 uPrevC0;
  uniform vec3 uPrevC1;
  uniform vec3 uPrevC2;
  uniform vec3 uPrevC3;
  uniform vec4 uPrevOffsets;

  uniform vec2 uNextCenter;
  uniform vec3 uNextC0;
  uniform vec3 uNextC1;
  uniform vec3 uNextC2;
  uniform vec3 uNextC3;
  uniform vec4 uNextOffsets;

  varying vec2 vUv;

  float random(vec2 c) {
    return fract(sin(dot(c.xy, vec2(12.9898, 78.233))) * 43758.5453);
  }

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise3(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  vec3 curlNoise(vec3 p) {
    const float e = 0.1;
    float n1 = snoise3(vec3(p.x, p.y + e, p.z));
    float n2 = snoise3(vec3(p.x, p.y - e, p.z));
    float n3 = snoise3(vec3(p.x, p.y, p.z + e));
    float n4 = snoise3(vec3(p.x, p.y, p.z - e));
    float n5 = snoise3(vec3(p.x + e, p.y, p.z));
    float n6 = snoise3(vec3(p.x - e, p.y, p.z));
    float x = n2 - n1 - n4 + n3;
    float y = n4 - n3 - n6 + n5;
    float z = n6 - n5 - n2 + n1;
    const float divisor = 1.0 / (2.0 * e);
    return normalize(vec3(x, y, z) * divisor);
  }

  float CircularIn(float t) {
    return sqrt(max(0.0, (2.0 - t) * t));
  }

  // Exact original Flex Supps radial-gradient renderer (with portrait-safe aspect scaling on mobile)
  vec3 getGradient(vec2 uv, vec2 center, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec4 offsets) {
    vec2 animCenter = center + vec2(
      sin(uTime * 0.22) * 0.03,
      cos(uTime * 0.18) * 0.02
    );
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 aspectUV = aspect < 1.0
      ? (uv - animCenter) * vec2(1.0, 1.0 / aspect) * 0.72
      : (uv - animCenter) * vec2(aspect, 1.0);
    float dist = length(aspectUV);
    float scaledDist = dist * 0.75;

    if (scaledDist < offsets.y) {
      return mix(c0, c1, (scaledDist - offsets.x) / max(0.0001, offsets.y - offsets.x));
    } else if (scaledDist < offsets.z) {
      return mix(c1, c2, (scaledDist - offsets.y) / max(0.0001, offsets.z - offsets.y));
    } else {
      return mix(c2, c3, clamp((scaledDist - offsets.z) / max(0.0001, offsets.w - offsets.z), 0.0, 1.0));
    }
  }

  // Amplified AirZone water.glsl liquid warping + organic liquid continent tear mask
  // Keeps exact original Flex Supps radial-gradient colors at rest (f=0 and f=1),
  // while mid-transition swirls both colors in 2D and tears crisp liquid boundaries between them!
  vec3 sampleWater(vec2 uv, float f, vec2 curlXY) {
    float env = sin(f * 3.14159265);
    vec2 disp0 = vec2(curlXY.y * 0.24, curlXY.x * 1.05) * f;
    vec2 disp1 = vec2(curlXY.y * 0.24, curlXY.x * 1.05) * (1.0 - f);
    vec2 uv0 = vec2(clamp(uv.x + disp0.x, 0.0, 1.0), fract(uv.y + disp0.y));
    vec2 uv1 = vec2(clamp(uv.x + disp1.x, 0.0, 1.0), fract(uv.y + disp1.y));
    vec3 t0 = getGradient(uv0, uPrevCenter, uPrevC0, uPrevC1, uPrevC2, uPrevC3, uPrevOffsets);
    vec3 t1 = getGradient(uv1, uNextCenter, uNextC0, uNextC1, uNextC2, uNextC3, uNextOffsets);

    // Balanced organic liquid wave boundary between old & new slide colors
    float liquidField = 0.5 + curlXY.x * 0.36 + curlXY.y * 0.20;
    float tearMix = smoothstep(liquidField - 0.14, liquidField + 0.14, f);
    float finalMix = mix(f, tearMix, env * 0.72);
    return mix(t0, t1, finalMix);
  }

  void main() {
    vec2 uv = vUv;
    float f = clamp(uProgress, 0.0, 1.0);
    vec3 color;

    // Fast path at rest: 100% crisp original Flex Supps gradient with zero overhead
    if (f >= 0.999) {
      color = getGradient(uv, uNextCenter, uNextC0, uNextC1, uNextC2, uNextC3, uNextOffsets);
    } else {
      // Exact AirZone GlitchNoisePass: full strength=1.0 throughout, melts cleanly at 85% -> 100%
      float strength = 1.0;

      // Normalize pixel divisors so mobile (narrow/scaled buffer) never blows up rgbWave/rgbDiff 7x
      float normW = max(uResolution.x, 1100.0);
      float normH = max(uResolution.y, 700.0);

      vec2 shake = vec2(strength * 8.0 + 0.5) * vec2(
        random(vec2(f)) * 2.0 - 1.0,
        random(vec2(f * 2.0)) * 2.0 - 1.0
      ) / normH;

      float y = uv.y * normH;
      float rgbWave = (
        snoise3(vec3(0.0, y * 0.01, f * 400.0)) * (2.0 + strength * 32.0) *
        snoise3(vec3(0.0, y * 0.02, f * 200.0)) * (1.0 + strength * 4.0) +
        step(0.9995, sin(y * 0.005 + f * 1.6)) * 12.0 +
        step(0.9999, sin(y * 0.005 + f * 2.0)) * -18.0
      ) / normW;
      float rgbDiff = (6.0 + sin(f * 500.0 + uv.y * 40.0) * (16.0 * strength + 1.0)) / normW;

      // Aspect-corrected noise UVs so portrait mobile waves & glitch blocks match desktop proportions
      float aspect = uResolution.x / max(1.0, uResolution.y);
      vec2 baseUv = vec2(clamp(uv.x + rgbWave, 0.0, 1.0), uv.y) + shake;
      vec2 noiseUvG = aspect < 1.0 ? vec2(baseUv.x * aspect * 1.45, baseUv.y) : baseUv;
      vec2 noiseUvR = aspect < 1.0
        ? vec2((baseUv.x + rgbDiff * 1.35) * aspect * 1.45, baseUv.y)
        : (baseUv + vec2(rgbDiff * 1.35, 0.0));
      vec2 curlG = curlNoise(vec3(noiseUvG, 1.0) * 2.5 + f * 0.55).xy;
      vec2 curlR = curlNoise(vec3(noiseUvR, 1.0) * 2.5 + f * 0.55).xy;
      vec2 curlB = curlG * 2.0 - curlR;

      float r = sampleWater(baseUv + vec2(rgbDiff, 0.0), f, curlR).r;
      float g = sampleWater(baseUv, f, curlG).g;
      float b = sampleWater(baseUv - vec2(rgbDiff, 0.0), f, curlB).b;
      vec3 baseRgb = vec3(r, g, b);

      // White noise + 2-layer digital rectangular glitch blocks + crisp horizontal scanlines
      float whiteNoise = (random(uv + mod(f, 10.0)) * 2.0 - 1.0) * (0.15 + strength * 0.15);
      float blockXScale = aspect < 1.0 ? aspect * 1.45 : 1.0;

      float bnTime = floor(f * 20.0) * 200.0;
      float noiseX = step((snoise3(vec3(0.0, uv.x * 3.0 * blockXScale, bnTime)) + 1.0) / 2.0, 0.22);
      float noiseY = step((snoise3(vec3(0.0, uv.y * 3.0, bnTime)) + 1.0) / 2.0, 0.22);
      float bnMask = noiseX * noiseY;
      float bnUvX = clamp(uv.x + sin(bnTime) * 0.2 + rgbWave, 0.0, 1.0);
      vec3 blockNoise = vec3(
        sampleWater(vec2(bnUvX + rgbDiff, uv.y), f, curlR).r,
        sampleWater(vec2(bnUvX, uv.y), f, curlG).g,
        sampleWater(vec2(bnUvX - rgbDiff, uv.y), f, curlB).b
      ) * bnMask;

      float bnTime2 = floor(f * 25.0) * 300.0;
      float noiseX2 = step((snoise3(vec3(0.0, uv.x * 2.0 * blockXScale, bnTime2)) + 1.0) / 2.0, 0.12 + strength * 0.5);
      float noiseY2 = step((snoise3(vec3(0.0, uv.y * 8.0, bnTime2)) + 1.0) / 2.0, 0.12 + strength * 0.3);
      float bnMask2 = noiseX2 * noiseY2;
      vec3 blockNoise2 = vec3(
        sampleWater(vec2(bnUvX + rgbDiff, uv.y), f, curlR).r,
        sampleWater(vec2(bnUvX, uv.y), f, curlG).g,
        sampleWater(vec2(bnUvX - rgbDiff, uv.y), f, curlB).b
      ) * bnMask2;

      float waveNoise = (sin(uv.y * uScanFreq) + 1.0) / 2.0 * (0.15 + strength * 0.2);

      // Exact AirZone CircularIn fade-out envelope (85% -> 100%)
      float diffuse = (1.0 - smoothstep(0.85, 1.0, f)) * smoothstep(0.0, 0.03, f);
      diffuse = CircularIn(diffuse);

      vec3 glitched = baseRgb * (1.0 - bnMask - bnMask2) + (vec3(whiteNoise) + blockNoise + blockNoise2 - vec3(waveNoise));
      color = mix(baseRgb, glitched, diffuse);
    }

    // Exact original Flex Supps bottom white fade (opens up slightly mid-transition)
    float bottomFade = smoothstep(0.35, 0.0, uv.y);
    float fadeStrength = mix(0.95, 0.62, sin(f * 3.14159265));
    color = mix(color, vec3(1.0, 1.0, 1.0), bottomFade * fadeStrength);

    gl_FragColor = vec4(color, 1.0);
  }
`

export default function HeroWithProducts() {
  const heroRef = useRef(null)
  const glCanvasRef = useRef(null)
  const bgARef = useRef(null)
  const bgBRef = useRef(null)
  const prevBtnRef = useRef(null)
  const nextBtnRef = useRef(null)
  const cursorRef = useRef(null)
  const infoSubRef = useRef(null)
  const infoKickerRef = useRef(null)
  const voirPlusRef = useRef(null)
  const dotsRef = useRef(null)

  // Two independent slide slots (0 and 1) for simultaneous counter-directional transitions
  const slotARefs = useRef({
    root: null,
    titleBack: null,
    titleFront: null,
    shoeStage: null,
    shoeFloat: null,
    shoeBase: null,
    shoeTilt: null,
    shoeMount: null,
  })
  const slotBRefs = useRef({
    root: null,
    titleBack: null,
    titleFront: null,
    shoeStage: null,
    shoeFloat: null,
    shoeBase: null,
    shoeTilt: null,
    shoeMount: null,
  })

  const navigate = useNavigate()
  const { t, i18n } = useTranslation()

  const state = useRef({
    currentIndex: 0,
    activeSlot: 0,
    activeBackground: null,
    inactiveBackground: null,
    autoplay: null,
    paused: false,
    isHeroVisible: true,
    transitioning: false,
    cursorTarget: { x: 0, y: 0 },
    cursorPos: { x: 0, y: 0 },
    isGLActive: false,
    glRenderer: null,
    glMaterial: null,
    glWakeRender: null,
    floatTIs: [null, null],
    tilt: { x: 0, y: 0, ry: 0, rx: 0 },
    setTiltX: null,
    setTiltY: null,
    setTiltRX: null,
    setTiltRY: null,
  })

  const getSlot = (slotIdx) => (slotIdx === 0 ? slotARefs.current : slotBRefs.current)

  const isMobileDevice = () => {
    if (typeof window === 'undefined') return false
    return window.innerWidth <= 768 || window.matchMedia('(hover: none) and (pointer: coarse)').matches
  }

  // Original titleSplit helper (2-letter outline split from siteData.js)
  const titleSpec = (slide) => {
    const letters = slide.title.split('')
    const visibleFront = slide.titleSplit?.front || []
    const visibleBack = slide.titleSplit?.back || []
    const outlines = slide.titleSplit?.outlines || []
    return letters.map((letter, index) => ({
      letter,
      frontVisible: visibleFront.includes(index),
      backVisible: visibleBack.includes(index),
      outline: outlines.includes(index),
    }))
  }

  const buildTitleLayerHtml = useCallback((slide, layer) => {
    const isFront = layer === 'front'
    const isAr = i18n.language === 'ar'

    if (isAr) {
      if (!isFront) return ''
      const key = slide.title.toLowerCase()
      const translatedTitle = t(`hero.slides.${key}.title`, slide.title)
      return `<span class="letter solid" data-idx="0">${escHtml(translatedTitle)}</span>`
    }

    const spec = titleSpec(slide)
    return spec
      .map((item, index) => {
        const visible = isFront ? item.frontVisible : item.backVisible
        const visibilityClass = visible ? '' : 'hidden'
        const outlineClass = item.outline ? 'outline' : 'solid'
        return `<span class="letter ${outlineClass} ${visibilityClass}" data-idx="${index}">${escHtml(item.letter)}</span>`
      })
      .join('')
  }, [i18n.language, t])

  const populateSlot = useCallback((slotIdx, slideIndex) => {
    const slot = getSlot(slotIdx)
    const slide = slides[slideIndex]
    if (!slot.titleBack || !slot.titleFront || !slot.shoeStage || !slot.shoeBase || !slot.shoeMount) return

    // Original title styling & 2-letter outline split
    const alignLeft = slide.titleStyle?.align === 'left'
    const isLong = slide.title.length > 8
    const topPos = slide.titleStyle?.top || '53%'
    const leftPos = slide.titleStyle?.left || '50%'
    const widthVal = slide.titleStyle?.width || 'auto'

    slot.titleFront.style.top = topPos
    slot.titleFront.style.left = leftPos
    slot.titleFront.style.width = widthVal
    slot.titleFront.style.justifyContent = alignLeft ? 'flex-start' : 'center'
    slot.titleBack.style.top = topPos
    slot.titleBack.style.left = leftPos
    slot.titleBack.style.width = widthVal
    slot.titleBack.style.justifyContent = alignLeft ? 'flex-start' : 'center'

    slot.titleFront.className = `title-layer front${isLong ? ' long-title' : ''}`
    slot.titleBack.className = `title-layer back${isLong ? ' long-title' : ''}`
    slot.titleFront.innerHTML = buildTitleLayerHtml(slide, 'front')
    slot.titleBack.innerHTML = buildTitleLayerHtml(slide, 'back')

    // Original product size & full scale (Protein 1.9, Vitamins 1.4, Mass Gainer 1.4, Creatine 2.2)
    slot.shoeStage.style.left = slide.shoeStyle?.left || '50%'
    slot.shoeStage.style.top = slide.shoeStyle?.top || '50%'
    slot.shoeStage.style.width = slide.shoeStyle?.width || '400px'
    slot.shoeStage.style.height = slide.shoeStyle?.height || '400px'

    const isMobile = window.innerWidth <= 768
    const isSmallMobile = window.innerWidth <= 520
    const baseScale = parseFloat(slide.shoeStyle?.scale || '1.0')
    const isSmallerOnMobile = slide.shoe === 'extra' || slide.shoe === 'superfly'
    const mobileReduction = isSmallerOnMobile
      ? (isSmallMobile ? 0.70 : 0.76)
      : (isSmallMobile ? 0.85 : 0.90)
    const computedScale = isMobile ? baseScale * mobileReduction : baseScale
    slot.shoeBase.style.transform = `rotate(${slide.shoeStyle?.baseRotate || '0deg'}) scale(${computedScale})`

    const shoe = shoeMarkup[slide.shoe] || shoeMarkup.superfly
    slot.shoeMount.innerHTML = ''
    const img = document.createElement('img')
    img.className = 'shoe-svg'
    img.src = shoe.src
    img.alt = shoe.alt
    img.draggable = false
    img.loading = 'eager'
    if (shoe.style) img.style.cssText = shoe.style
    slot.shoeMount.appendChild(img)
  }, [buildTitleLayerHtml])

  // Start gentle float seamlessly on a slot (so it is ALREADY floating as it glides in — zero snap on settle!)
  const ensureSlotFloating = useCallback((slotIdx) => {
    const s = state.current
    const slot = getSlot(slotIdx)
    if (!slot.shoeFloat) return
    if (s.floatTIs[slotIdx]) return
    s.floatTIs[slotIdx] = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
    s.floatTIs[slotIdx].to(slot.shoeFloat, { y: -18, rotationZ: 1.4, duration: 3.2 }, 0)
  }, [])

  const applyCSSBackground = (slide, layer) => {
    if (!layer) return
    layer.className = 'bg-layer is-active'
    if (slide.backdrop) layer.classList.add(slide.backdrop)
    if (slide.backgroundOverlay) {
      layer.style.background = slide.backgroundOverlay + ', ' + slide.background
    } else {
      layer.style.background = slide.background
    }
  }

  const syncNav = (slide) => {
    document.querySelectorAll('.center-nav a').forEach((link) => {
      link.classList.toggle('active', link.dataset.nav === slide.nav)
    })
  }

  const syncCTA = useCallback((slide) => {
    if (!infoSubRef.current || !voirPlusRef.current || !infoKickerRef.current) return
    const key = slide.title.toLowerCase()
    infoKickerRef.current.textContent = t(`hero.slides.${key}.kicker`, slide.kicker)
    if (slide.infoSubHtml) {
      infoSubRef.current.innerHTML = slide.infoSubHtml
    } else {
      infoSubRef.current.textContent = t(`hero.slides.${key}.subtitle`, slide.subtitle)
    }
    voirPlusRef.current.textContent = t(`hero.slides.${key}.cta`, slide.cta)
    voirPlusRef.current.href = slide.ctaHref
    voirPlusRef.current.classList.toggle('prominent', !!slide.ctaProminent)
  }, [t])

  const syncDots = (index) => {
    if (!dotsRef.current) return
    dotsRef.current.querySelectorAll('.slide-dot').forEach((dot, i) => {
      dot.classList.toggle('active', i === index)
    })
  }

  const triggerGLTransition = (prevSlide, nextSlide) => {
    const s = state.current
    if (!s.isGLActive || !s.glMaterial) return

    const prevGrad = parseRadialGradient(prevSlide.background)
    const nextGrad = parseRadialGradient(nextSlide.background)

    s.glMaterial.uniforms.uPrevCenter.value.copy(prevGrad.center)
    s.glMaterial.uniforms.uPrevC0.value.copy(prevGrad.colors[0])
    s.glMaterial.uniforms.uPrevC1.value.copy(prevGrad.colors[1])
    s.glMaterial.uniforms.uPrevC2.value.copy(prevGrad.colors[2])
    s.glMaterial.uniforms.uPrevC3.value.copy(prevGrad.colors[3])
    s.glMaterial.uniforms.uPrevOffsets.value.set(...prevGrad.offsets)

    s.glMaterial.uniforms.uNextCenter.value.copy(nextGrad.center)
    s.glMaterial.uniforms.uNextC0.value.copy(nextGrad.colors[0])
    s.glMaterial.uniforms.uNextC1.value.copy(nextGrad.colors[1])
    s.glMaterial.uniforms.uNextC2.value.copy(nextGrad.colors[2])
    s.glMaterial.uniforms.uNextC3.value.copy(nextGrad.colors[3])
    s.glMaterial.uniforms.uNextOffsets.value.set(...nextGrad.offsets)

    s.glMaterial.uniforms.uProgress.value = 0.0
    if (s.glWakeRender) s.glWakeRender()
    gsap.killTweensOf(s.glMaterial.uniforms.uProgress)
    gsap.to(s.glMaterial.uniforms.uProgress, {
      value: 1.0,
      duration: 1.5,
      ease: 'power2.inOut',
      onUpdate: () => {
        if (s.glWakeRender) s.glWakeRender()
      },
    })
  }

  const setSlotInitial = useCallback((slotIdx, slideIndex, animateIn = false) => {
    const slot = getSlot(slotIdx)
    const otherSlot = getSlot(slotIdx === 0 ? 1 : 0)
    const slide = slides[slideIndex]
    const alignLeft = slide.titleStyle?.align === 'left'
    const xPct = alignLeft ? 0 : -50

    populateSlot(slotIdx, slideIndex)
    ensureSlotFloating(0)
    ensureSlotFloating(1)

    if (otherSlot.root) otherSlot.root.style.visibility = 'hidden'
    if (slot.root) slot.root.style.visibility = 'visible'

    if (animateIn) {
      gsap.set(slot.shoeStage, { opacity: 0, scale: 0.88, y: 260, x: 0, xPercent: -50, yPercent: -50 })
      gsap.set([slot.titleBack, slot.titleFront], { opacity: 0, y: -70, x: 0, xPercent: xPct, yPercent: -50 })

      gsap.to(slot.shoeStage, {
        opacity: 1,
        scale: 1,
        y: 0,
        duration: 1.05,
        ease: 'power3.out',
      })
      gsap.to([slot.titleBack, slot.titleFront], {
        opacity: 1,
        y: 0,
        duration: 0.95,
        delay: 0.08,
        ease: 'power3.out',
      })

      if (infoKickerRef.current && infoSubRef.current && voirPlusRef.current) {
        gsap.set([infoKickerRef.current, infoSubRef.current, voirPlusRef.current], { opacity: 0, y: 16 })
        gsap.to([infoKickerRef.current, infoSubRef.current, voirPlusRef.current], {
          opacity: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.08,
          delay: 0.28,
          ease: 'power2.out',
        })
      }
    } else {
      gsap.set(slot.shoeStage, { opacity: 1, scale: 1, x: 0, y: 0, xPercent: -50, yPercent: -50 })
      gsap.set([slot.titleBack, slot.titleFront], { opacity: 1, x: 0, y: 0, xPercent: xPct, yPercent: -50 })
    }
  }, [populateSlot, ensureSlotFloating])

  const scheduleAutoplay = useCallback(() => {
    const s = state.current
    clearTimeout(s.autoplay)
    if (s.paused || s.transitioning) return
    s.autoplay = setTimeout(() => {
      transitionTo((s.currentIndex + 1) % slides.length)
    }, 5600)
  }, []) // eslint-disable-line

  // Silky simultaneous dual-slot transition:
  // - Random direction (horizontal or vertical), product & headline ALWAYS move in OPPOSITE directions
  // - Energetic pop on product entry (scale 0.84 -> 1.0, power3.out)
  // - ZERO last-second locking/fidgeting (continuous float already running, smooth power3.out tail, no parallax snap!)
  const transitionTo = useCallback((nextIndex) => {
    const s = state.current
    if (s.transitioning || nextIndex === s.currentIndex) return
    s.transitioning = true
    s.paused = true
    clearTimeout(s.autoplay)

    const prevIndex = s.currentIndex
    const outSlotIdx = s.activeSlot
    const inSlotIdx = outSlotIdx === 0 ? 1 : 0
    const outSlot = getSlot(outSlotIdx)
    const inSlot = getSlot(inSlotIdx)

    s.currentIndex = nextIndex
    s.activeSlot = inSlotIdx

    const isForward = nextIndex > prevIndex || (prevIndex === slides.length - 1 && nextIndex === 0)
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800
    const offX = Math.max(vw * 1.08, 1200)
    const offY = Math.max(vh * 1.18, 950)

    // Exact AirZone dramatic cross-overlap choreography (random horizontal vs SUPERFLY vertical drop)
    const useVerticalDrop = Math.random() > 0.65
    const shoeOutX  = isForward ? offX : -offX
    const shoeInX   = isForward ? -offX : offX
    const titleOutX = isForward ? -offX : offX
    const titleInX  = isForward ? offX : -offX

    const prevSlide = slides[prevIndex]
    const nextSlide = slides[nextIndex]
    const nextXPct = nextSlide.titleStyle?.align === 'left' ? 0 : -50

    // Populate incoming slot off-screen before revealing
    populateSlot(inSlotIdx, nextIndex)
    syncNav(nextSlide)
    syncDots(nextIndex)

    // Trigger AirZone water.glsl + GlitchNoisePass on your original Flex Supps colors
    if (s.isGLActive) {
      triggerGLTransition(prevSlide, nextSlide)
    } else if (s.activeBackground && s.inactiveBackground) {
      applyCSSBackground(nextSlide, s.inactiveBackground)
      gsap.killTweensOf([s.activeBackground, s.inactiveBackground])
      gsap.set(s.inactiveBackground, { opacity: 0 })
      s.inactiveBackground.classList.add('is-active')
      gsap.to(s.inactiveBackground, { opacity: 1, duration: 1.2, ease: 'power2.inOut' })
      gsap.to(s.activeBackground, {
        opacity: 0,
        duration: 1.2,
        ease: 'power2.inOut',
        onComplete: () => s.activeBackground.classList.remove('is-active'),
      })
      ;[s.activeBackground, s.inactiveBackground] = [s.inactiveBackground, s.activeBackground]
    }

    // Match incoming tilt smoothly with current mouse tilt (zero last-second jump!)
    if (inSlot.shoeTilt) {
      const t = s.tilt
      inSlot.shoeTilt.style.transform = `translate3d(${t.x}px, ${t.y}px, 0px) rotateY(${t.ry}deg) rotateX(${t.rx}deg)`
    }

    if (inSlot.root) inSlot.root.style.visibility = 'visible'
    gsap.killTweensOf([
      outSlot.shoeStage, outSlot.titleBack, outSlot.titleFront,
      inSlot.shoeStage, inSlot.titleBack, inSlot.titleFront,
      infoKickerRef.current, infoSubRef.current, voirPlusRef.current,
    ])

    // AirZone full-opacity off-screen start with subtle energetic scale pop (0.88 -> 1.0)
    gsap.set(inSlot.shoeStage, {
      x: shoeInX,
      y: 0,
      scale: 0.88,
      opacity: 1,
      xPercent: -50,
      yPercent: -50,
    })
    gsap.set([inSlot.titleBack, inSlot.titleFront], {
      x: titleInX,
      y: 0,
      opacity: 1,
      xPercent: nextXPct,
      yPercent: -50,
    })

    const tl = gsap.timeline()

    // ── t = 0.00s: Outgoing slide exits at full opacity (d = 800ms power3.inOut) ──
    if (useVerticalDrop) {
      tl.to(outSlot.shoeStage, {
        y: isForward ? offY : -offY,
        duration: 0.95,
        ease: 'power2.inOut',
      }, 0)
    } else {
      tl.to(outSlot.shoeStage, {
        x: shoeOutX,
        duration: 0.80,
        ease: 'power3.inOut',
      }, 0)
    }

    tl.to([outSlot.titleBack, outSlot.titleFront], {
      x: titleOutX,
      duration: 0.80,
      ease: 'power3.inOut',
    }, 0)

    if (infoKickerRef.current && infoSubRef.current && voirPlusRef.current) {
      tl.to([infoKickerRef.current, infoSubRef.current, voirPlusRef.current], {
        opacity: 0,
        duration: 0.28,
        ease: 'power3.inOut',
      }, 0)
    }

    // ── t = 0.20s: Incoming slide crosses paths from opposite side (d = 1300ms power2.inOut, smooth pop, zero lock!) ──
    tl.to(inSlot.shoeStage, {
      x: 0,
      y: 0,
      scale: 1,
      duration: 1.30,
      ease: 'power2.inOut',
    }, 0.20)

    tl.to([inSlot.titleBack, inSlot.titleFront], {
      x: 0,
      y: 0,
      duration: 1.30,
      ease: 'power2.inOut',
    }, 0.20)

    // Fade in new CTA info block
    tl.call(() => {
      syncCTA(nextSlide)
      if (infoKickerRef.current && infoSubRef.current && voirPlusRef.current) {
        gsap.set([infoKickerRef.current, infoSubRef.current, voirPlusRef.current], { opacity: 0, y: 12 })
        gsap.to([infoKickerRef.current, infoSubRef.current, voirPlusRef.current], {
          opacity: 1,
          y: 0,
          duration: 0.38,
          stagger: 0.05,
          ease: 'power3.inOut',
        })
      }
    }, null, 0.55)

    // Hide outgoing slot cleanly once off-screen
    tl.call(() => {
      if (outSlot.root) outSlot.root.style.visibility = 'hidden'
    }, null, 1.00)

    // Unlock smoothly (continuous float already running — ZERO snap or fidget!)
    tl.call(() => {
      s.transitioning = false
      s.paused = false
      scheduleAutoplay()
    }, null, 1.50)
  }, [populateSlot, syncCTA, scheduleAutoplay])

  // Re-sync text when language changes
  useEffect(() => {
    const s = state.current
    populateSlot(s.activeSlot, s.currentIndex)
    syncCTA(slides[s.currentIndex])
  }, [i18n.language, populateSlot, syncCTA])

  // Initialize WebGL + offscreen visibility observer
  useEffect(() => {
    const s = state.current
    s.activeBackground = bgARef.current
    s.inactiveBackground = bgBRef.current
    s.cursorTarget.x = window.innerWidth / 2
    s.cursorTarget.y = window.innerHeight / 2
    s.cursorPos.x = s.cursorTarget.x
    s.cursorPos.y = s.cursorTarget.y

    const isMobile = isMobileDevice()

    let visibilityObserver = null
    if (typeof IntersectionObserver !== 'undefined' && heroRef.current) {
      visibilityObserver = new IntersectionObserver(
        ([entry]) => {
          s.isHeroVisible = entry.isIntersecting
        },
        { threshold: 0.01 }
      )
      visibilityObserver.observe(heroRef.current)
    }

    let cancelled = false
    let rafGL = 0
    let onResize = null
    let initTimer = null
    let idleId = null

    // Always paint the instant CSS gradient first so the loader & LCP never wait on WebGL shader compile
    applyCSSBackground(slides[s.currentIndex], s.activeBackground)
    if (bgBRef.current) gsap.set(bgBRef.current, { opacity: 0 })
    if (bgARef.current) gsap.set(bgARef.current, { opacity: 1 })

    const initWebGL = () => {
      if (cancelled || !isWebGLSupported() || !glCanvasRef.current) return
      try {
        const canvas = glCanvasRef.current
        // Full CSS resolution + 1.5x DPR cap on mobile: razor-sharp on OLED screens (zero pixelation),
        // while staying ~4x lighter than 3x DPR and using 0% idle GPU via on-demand rendering!
        const getDims = () => ({
          w: Math.max(1, window.innerWidth),
          h: Math.max(1, window.innerHeight),
        })
        const targetDpr = isMobile
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 2)
        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(targetDpr)
        const dims = getDims()
        renderer.setSize(dims.w, dims.h, false)
        s.glRenderer = renderer
        s.isGLActive = true

        const scene = new THREE.Scene()
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

        const initGrad = parseRadialGradient(slides[s.currentIndex].background)
        const mat = new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          uniforms: {
            uTime: { value: 0 },
            uProgress: { value: 1.0 },
            uScanFreq: { value: isMobile ? 900.0 : 1200.0 },
            uResolution: { value: new THREE.Vector2(dims.w, dims.h) },
            uPrevCenter: { value: initGrad.center.clone() },
            uPrevC0: { value: initGrad.colors[0].clone() },
            uPrevC1: { value: initGrad.colors[1].clone() },
            uPrevC2: { value: initGrad.colors[2].clone() },
            uPrevC3: { value: initGrad.colors[3].clone() },
            uPrevOffsets: { value: new THREE.Vector4(...initGrad.offsets) },
            uNextCenter: { value: initGrad.center.clone() },
            uNextC0: { value: initGrad.colors[0].clone() },
            uNextC1: { value: initGrad.colors[1].clone() },
            uNextC2: { value: initGrad.colors[2].clone() },
            uNextC3: { value: initGrad.colors[3].clone() },
            uNextOffsets: { value: new THREE.Vector4(...initGrad.offsets) },
          },
          depthWrite: false,
          depthTest: false,
        })
        s.glMaterial = mat
        scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))

        const clock = new THREE.Clock()

        if (isMobile) {
          // On-demand rendering on mobile: 0% GPU/battery at rest, 100% power during transitions!
          const renderFrame = () => {
            if (cancelled) return
            mat.uniforms.uTime.value = clock.getElapsedTime()
            renderer.render(scene, camera)
          }
          s.glWakeRender = renderFrame
          renderFrame()
        } else {
          const animateGL = () => {
            if (cancelled) return
            rafGL = requestAnimationFrame(animateGL)
            if (!s.isHeroVisible) return
            mat.uniforms.uTime.value = clock.getElapsedTime()
            renderer.render(scene, camera)
          }
          animateGL()
        }

        // Render first frame, reveal canvas, then hide CSS fallback underneath (zero black flash)
        canvas.classList.add('is-ready')
        if (bgARef.current) bgARef.current.style.display = 'none'
        if (bgBRef.current) bgBRef.current.style.display = 'none'

        onResize = () => {
          const dpr = isMobile
            ? Math.min(window.devicePixelRatio || 1, 1.5)
            : Math.min(window.devicePixelRatio || 1, 2)
          renderer.setPixelRatio(dpr)
          const d = getDims()
          renderer.setSize(d.w, d.h, false)
          mat.uniforms.uResolution.value.set(d.w, d.h)
          if (isMobile && s.glWakeRender) s.glWakeRender()
        }
        window.addEventListener('resize', onResize)
      } catch (err) {
        console.warn('Hero WebGL init failed; keeping CSS backgrounds.', err)
      }
    }

    // Defer WebGL shader compile until AFTER PageTransition / LoaderReveal settles
    // (instant CSS gradient shows immediately so switching to HomePage never freezes!)
    const deferMs = isMobile ? 1100 : 380
    initTimer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(initWebGL, { timeout: 600 })
      } else {
        initWebGL()
      }
    }, deferMs)

    return () => {
      cancelled = true
      if (initTimer) window.clearTimeout(initTimer)
      if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId)
      if (visibilityObserver) visibilityObserver.disconnect()
      cancelAnimationFrame(rafGL)
      s.glWakeRender = null
      if (onResize) window.removeEventListener('resize', onResize)
      if (s.glRenderer) {
        s.glRenderer.dispose()
        s.glRenderer = null
      }
    }
  }, [])

  // Initialize first slide, original magnetic arrows, mouse parallax/tilt, cursor, keyboard, autoplay
  useEffect(() => {
    const s = state.current
    setSlotInitial(0, 0, true)
    syncNav(slides[0])
    syncCTA(slides[0])
    syncDots(0)

    const isTouchDevice = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches
    if (cursorRef.current && isTouchDevice()) {
      cursorRef.current.style.display = 'none'
    }

    const cursorPos = s.cursorPos
    const cursorTarget = s.cursorTarget
    let rafCursor = 0

    if (!isTouchDevice()) {
      const animateCursor = () => {
        if (s.isHeroVisible) {
          cursorPos.x += (cursorTarget.x - cursorPos.x) * 0.15
          cursorPos.y += (cursorTarget.y - cursorPos.y) * 0.15
          if (cursorRef.current) {
            cursorRef.current.style.transform = `translate(${cursorPos.x}px,${cursorPos.y}px) translate(-50%,-50%)`
          }
        }
        rafCursor = requestAnimationFrame(animateCursor)
      }
      animateCursor()
    }

    const hero = heroRef.current
    const onMouseMove = (e) => {
      if (isTouchDevice()) return
      const rect = hero.getBoundingClientRect()
      const over = e.clientY >= rect.top && e.clientY <= rect.bottom && e.clientX >= rect.left && e.clientX <= rect.right
      if (cursorRef.current) cursorRef.current.style.display = over ? 'block' : 'none'
      cursorTarget.x = e.clientX
      cursorTarget.y = e.clientY
    }
    const onEnter = () => {
      s.paused = true
      clearTimeout(s.autoplay)
      if (cursorRef.current && !isTouchDevice()) cursorRef.current.style.display = 'block'
    }
    const onLeave = () => {
      s.paused = false
      scheduleAutoplay()
      if (cursorRef.current) cursorRef.current.style.display = 'none'
    }

    window.addEventListener('mousemove', onMouseMove)
    hero.addEventListener('mouseenter', onEnter)
    hero.addEventListener('mouseleave', onLeave)

    hero.querySelectorAll('a,button').forEach((el) => {
      el.addEventListener('mouseenter', () => cursorRef.current?.classList.add('hovering'))
      el.addEventListener('mouseleave', () => cursorRef.current?.classList.remove('hovering'))
    })

    const onKey = (e) => {
      if (e.key === 'ArrowRight') transitionTo((s.currentIndex + 1) % slides.length)
      if (e.key === 'ArrowLeft') transitionTo((s.currentIndex - 1 + slides.length) % slides.length)
    }
    const onBlur = () => { s.paused = true; clearTimeout(s.autoplay) }
    const onFocus = () => { s.paused = false; scheduleAutoplay() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)

    // Original magnetic ghost-nav buttons
    const navs = [
      { container: hero.querySelector('.ghost-nav.left'), btn: prevBtnRef.current, symbol: hero.querySelector('.ghost-nav.left .arrow-symbol') },
      { container: hero.querySelector('.ghost-nav.right'), btn: nextBtnRef.current, symbol: hero.querySelector('.ghost-nav.right .arrow-symbol') },
    ]
    navs.forEach(({ container, btn, symbol }) => {
      if (!container || !btn || !symbol) return
      const resetNav = () => {
        gsap.to(container, { x: 0, y: 0, scale: 1, borderColor: 'rgba(255,255,255,.14)', backgroundColor: 'rgba(255,255,255,0)', duration: 0.8, ease: 'elastic.out(1.1,.6)' })
        gsap.to(symbol, { x: 0, y: 0, scale: 1, duration: 0.8, ease: 'elastic.out(1.1,.6)' })
      }
      btn.addEventListener('mousemove', (e) => {
        const rect = container.getBoundingClientRect()
        const dX = e.clientX - (rect.left + rect.width / 2)
        const dY = e.clientY - (rect.top + rect.height / 2)
        gsap.to(container, { x: dX * 0.15, y: dY * 0.15, scale: 1.45, borderColor: 'rgba(255,255,255,.45)', backgroundColor: 'rgba(255,255,255,.04)', duration: 0.3, ease: 'power2.out' })
        gsap.to(symbol, { x: dX * 0.32, y: dY * 0.32, scale: 1.15, duration: 0.3, ease: 'power2.out' })
      })
      btn.addEventListener('mouseleave', resetNav)
      btn.addEventListener('click', resetNav)
    })

    // Smooth mouse tilt/parallax on active slot (never snaps during or after transitions)
    const applyTilt = () => {
      const activeSlot = getSlot(s.activeSlot)
      if (!activeSlot.shoeTilt) return
      const t = s.tilt
      activeSlot.shoeTilt.style.transform = `translate3d(${t.x}px, ${t.y}px, 0px) rotateY(${t.ry}deg) rotateX(${t.rx}deg)`
    }

    s.setTiltX  = gsap.quickTo(s.tilt, 'x',  { duration: 0.7, ease: 'power3.out', onUpdate: applyTilt })
    s.setTiltY  = gsap.quickTo(s.tilt, 'y',  { duration: 0.7, ease: 'power3.out', onUpdate: applyTilt })
    s.setTiltRY = gsap.quickTo(s.tilt, 'ry', { duration: 0.75, ease: 'power3.out', onUpdate: applyTilt })
    s.setTiltRX = gsap.quickTo(s.tilt, 'rx', { duration: 0.75, ease: 'power3.out', onUpdate: applyTilt })

    const onHeroMove = (e) => {
      if (isTouchDevice()) return
      const rect = hero.getBoundingClientRect()
      const dX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
      const dY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
      s.setTiltX(dX * 22)
      s.setTiltY(dY * 11)
      s.setTiltRY(dX * 8)
      s.setTiltRX(-dY * 6)
    }

    const onHeroLeave = () => {
      s.setTiltX(0)
      s.setTiltY(0)
      s.setTiltRY(0)
      s.setTiltRX(0)
    }

    hero.addEventListener('mousemove', onHeroMove)
    hero.addEventListener('mouseleave', onHeroLeave)

    scheduleAutoplay()
    return () => {
      cancelAnimationFrame(rafCursor)
      clearTimeout(s.autoplay)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      hero.removeEventListener('mouseenter', onEnter)
      hero.removeEventListener('mouseleave', onLeave)
      hero.removeEventListener('mousemove', onHeroMove)
      hero.removeEventListener('mouseleave', onHeroLeave)
      s.floatTIs.forEach((tl) => tl && tl.kill())
      s.floatTIs = [null, null]
    }
  }, [setSlotInitial, syncCTA, transitionTo, scheduleAutoplay])

  const handleHeroClick = (event) => {
    if (event.target.closest('a, button, input, textarea, select')) return
    const targetHref = slides[state.current.currentIndex]?.ctaHref
    if (targetHref) {
      navigate(targetHref)
    }
  }

  const renderSlotMarkup = (refsObj, slotKey) => (
    <div className="hero-slot" key={slotKey} ref={(el) => { refsObj.current.root = el }}>
      <div className="title-stage">
        <div className="title-layer back" ref={(el) => { refsObj.current.titleBack = el }} />
        <div className="title-layer front" ref={(el) => { refsObj.current.titleFront = el }} />
      </div>

      <div className="shoe-stage" ref={(el) => { refsObj.current.shoeStage = el }}>
        <div className="shoe-shadow" />
        <div className="shoe-float" ref={(el) => { refsObj.current.shoeFloat = el }}>
          <div className="shoe-base" ref={(el) => { refsObj.current.shoeBase = el }}>
            <div className="shoe-tilt" ref={(el) => { refsObj.current.shoeTilt = el }}>
              <div className="shoe-media-mount" ref={(el) => { refsObj.current.shoeMount = el }} aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <main className="hero hero-with-products" id="hero" ref={heroRef} onClick={handleHeroClick}>
      <canvas id="hero-gl-canvas" className="bg-gl-canvas" ref={glCanvasRef} />
      <div className="bg-layer is-active" id="bgA" ref={bgARef} />
      <div className="bg-layer" id="bgB" ref={bgBRef} />
      <div className="bg-veil" />
      <div className="crt-overlay" aria-hidden="true" />

      <header className="nav">
        <div className="logo">FLEX SUPPS</div>
        <nav className="center-nav" aria-label="Primary">
          <a href="#" data-nav="accueil">{t('nav.home').toUpperCase()}</a>
          <a href="/shop" data-nav="boutique">{t('nav.shop').toUpperCase()}</a>
          <a href="#" data-nav="apropos">{t('nav.about').toUpperCase()}</a>
        </nav>
        <div className="right-nav">
          <a href="#">{t('hero.login').toUpperCase()}</a>
          <CartIcon />
        </div>
      </header>

      <div className="ghost-nav left">
        <button
          type="button"
          id="prevBtn"
          ref={prevBtnRef}
          aria-label="Previous slide"
          onClick={() => transitionTo((state.current.currentIndex - 1 + slides.length) % slides.length)}
        >
          <span className="arrow-symbol">←</span>
        </button>
      </div>
      <div className="ghost-nav right">
        <button
          type="button"
          id="nextBtn"
          ref={nextBtnRef}
          aria-label="Next slide"
          onClick={() => transitionTo((state.current.currentIndex + 1) % slides.length)}
        >
          <span className="arrow-symbol">→</span>
        </button>
      </div>

      <section className="stage" id="stage" aria-live="polite">
        {renderSlotMarkup(slotARefs, 'slot-a')}
        {renderSlotMarkup(slotBRefs, 'slot-b')}

        <div className="info-block">
          <div className="info-line kicker" ref={infoKickerRef}>HIGH QUALITY</div>
          <div className="info-line sub" ref={infoSubRef}>Premium Whey Formula</div>
          <a className="voir-plus info-line" ref={voirPlusRef} href="#">voir plus</a>
        </div>
      </section>

      {/* Slide indicator dots */}
      <div className="slide-dots" ref={dotsRef} role="tablist" aria-label="Slide indicators">
        {slides.map((slide, i) => (
          <button
            key={i}
            type="button"
            className={`slide-dot${i === 0 ? ' active' : ''}`}
            data-index={i}
            role="tab"
            aria-label={`Go to ${slide.title}`}
            onClick={() => transitionTo(i)}
          />
        ))}
      </div>

      <div className="cursor" id="cursor" ref={cursorRef} />
    </main>
  )
}
