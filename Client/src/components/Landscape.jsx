import { memo, useLayoutEffect, useRef } from 'react'

// Fixed seeds keep the skyline stable as the composer changes size.
function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function ridge(heights, seed, roughness, forest = false) {
  const random = randomSequence(seed)
  function segment(left, right, from, to, scale) {
    if (right - left < 3) return 'L' + right.toFixed(1) + ',' + to.toFixed(1)
    const mid = (left + right) / 2
    const h = (from + to) / 2 + (random() - .5) * scale
    return segment(left, mid, from, h, scale * .63) + segment(mid, right, h, to, scale * .63)
  }
  const step = 1440 / (heights.length - 1)
  let d = 'M0 720V' + heights[0]
  for (let i = 1; i < heights.length; i++) {
    d += segment((i - 1) * step, i * step, heights[i - 1], heights[i], roughness)
  }
  let trees = ''
  if (forest) {
    for (let x = 0; x < 1440; x += 2 + random() * 5) {
      const i = Math.floor(x / step)
      const y = heights[i] + (heights[i+1] - heights[i]) * (x / step - i) + 13
      const h = (16 + random() * 46) * (.6 + Math.abs(x / 720 - 1) * .8)
      const w = h * .135
      trees += 'M' + x.toFixed(1) + ',' + (y-h).toFixed(1)
      for (const [a,b] of [[.56,.48],[.32,.44],[.81,.75],[.49,.69],[1,1],[-1,1],[-.49,.69],[-.81,.75],[-.32,.44],[-.56,.48]]) {
        trees += 'L' + (x + a*w).toFixed(1) + ',' + (y-h+b*h).toFixed(1)
      }
      trees += 'Z'
    }
  }
  return d + 'V720Z' + trees
}

const hills = [
  ridge([206,250,213,272,306,279,343,338,300,324,245,288,224], 91, 37),
  ridge([255,302,291,325,339,363,379,363,388,339,315,308,260], 65, 26),
  ridge([307,325,387,376,403,418,430,409,399,408,360,352,319], 19, 18),
  ridge([373,396,443,451,475,480,499,475,470,444,415,412,376], 83, 16),
  ridge([434,476,505,528,546,579,580,557,527,511,478,454,429], 6, 13, true),
  ridge([492,537,569,611,632,655,665,654,646,613,580,523,480], 29, 15, true),
]
const random = randomSequence(13)
const stars = Array.from({ length: 120 }, () => [random()*1440, random()*320, random()*1.45+.5])

function Landscape({ cover = false }) {
  const artwork = useRef(null)
  // Fill the available sky with the ridgelines, but keep the sun circular.
  useLayoutEffect(() => {
    const svg = artwork.current
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (!width || !height) return
      const ratio = width / (2 * height)
      svg.style.setProperty('--unit-x', Math.min(1, 1 / ratio))
      svg.style.setProperty('--unit-y', Math.min(1, ratio))
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  return <div className={'landscape' + (cover ? ' cover-scene' : '')} aria-hidden="true">
    <svg ref={artwork} viewBox="0 0 1440 720" preserveAspectRatio="none">
      <defs>
        <linearGradient id="horizon" x2="0" y2="1">
          <stop stopColor="var(--zenith)" />
          <stop offset=".26" stopColor="var(--sky)" />
          <stop offset=".51" stopColor="var(--blush)" />
          <stop offset="1" stopColor="var(--mist)" />
        </linearGradient>
        <linearGradient id="haze" x2="0" y2="1">
          <stop stopColor="var(--mist)" stopOpacity="0" />
          <stop offset=".86" stopColor="var(--mist)" stopOpacity=".74" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="var(--glow)" stopOpacity=".96" />
          <stop offset=".37" stopColor="var(--glow)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="valley">
          <stop stopColor="var(--mist)" stopOpacity=".85" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0H1440V720H0Z" fill="url(#horizon)" />
      <g className="night-sky" fill="#fff">
        {stars.map(([cx,cy,r],i) => <circle key={i} cx={cx} cy={cy} r={r} opacity={.25 + r/3} />)}
      </g>
      <ellipse cx="1180" cy="232" rx="450" ry="300" fill="url(#halo)" />
      <g fill="var(--cloud)">
        <path opacity=".55" d="M2 141Q73 130 208 147T510 169Q311 175 110 152Z" />
        <path opacity=".68" d="M1450 175Q1325 165 1242 184T992 215Q1160 214 1296 192T1450 175" />
        <path opacity=".48" d="M-5 204Q82 189 180 206T409 227Q264 235 151 214T-5 204" />
      </g>
      <g className="birds" fill="none" stroke="var(--bird)" strokeWidth="2.1" strokeLinecap="round">
        <path d="M229 176q10-1 16 8q4-10 14-12M288 156q7 0 12 6q3-8 12-9M280 200q6-1 11 5q3-7 9-8M189 191q6 0 9 4q2-5 8-7" />
      </g>
      <g className="sun"><circle cx="1180" cy="224" r="60" fill="#fff" opacity=".2" />
        <circle cx="1180" cy="224" r="48" fill="#fffce8" />
      </g>
      {hills.map((d,i) => <g key={i}>
        <path d={d} fill={'var(--ridge' + i + ')'} />
        {i < 5 && <path d={d} fill="url(#haze)" />}
      </g>)}
      <ellipse cx="700" cy="398" rx="635" ry="236" fill="url(#valley)" />
    </svg>
  </div>
}
export default memo(Landscape)
