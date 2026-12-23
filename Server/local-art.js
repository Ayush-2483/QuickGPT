// A lightweight offline illustration mode. No prompt text is inserted into SVG.
import sharp from 'sharp'
import { createHash } from 'node:crypto'

const palettes = {
  night: ['#0c1336', '#4f4e9e', '#e192af', '#fff8d5', '#272452', '#0b1030'],
  sunrise: ['#594fbd', '#fb8096', '#ffd998', '#fff4b4', '#82396e', '#241847'],
  green: ['#143954', '#53bda4', '#ffeca6', '#fff4da', '#1c6464', '#002e40'],
  ocean: ['#1958a0', '#56c4db', '#ffe3c5', '#fff1c2', '#205696', '#132354'],
  desert: ['#842f65', '#ee725a', '#ffcf78', '#fff0a1', '#9d3e50', '#371b41'],
}

export async function illustration(prompt) {
  let seed = createHash('sha256').update(prompt.toLowerCase()).digest().readUInt32LE()
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const night = /night|star|moon|space|purple|galaxy/i.test(prompt)
  const ocean = /sea\b|ocean|beach|lake|water|wave|coast/i.test(prompt)
  const city = /city|skyline|building|town|urban/i.test(prompt)
  const desert = /desert|dune|red|orange/i.test(prompt)
  const forest = /green|forest|pine|tree|aurora/i.test(prompt)
  const scheme = night ? 'night' : desert ? 'desert' : forest ? 'green' :
    /sunrise|sunset|pink/i.test(prompt) ? 'sunrise' : ocean || /blue/i.test(prompt) ? 'ocean' : 'sunrise'
  const [sky, middle, light, sun, hill, ink] = palettes[scheme]
  const x = Math.round(225 + rand() * 350), y = Math.round(200 + rand() * 120)
  const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('')
  const stars = night ? repeat(220, () =>
    `<circle cx="${rand()*800}" cy="${rand()*425}" r="${rand()*1.7+0.5}" fill="white" opacity="${rand()}"/>`) : ''
  const layers = repeat(5, i => {
    const base = 415 + i * 58
    const points = repeat(26, j => {
      const height = Math.cos(j*0.46 + i*2.2) * 44 + rand() * (desert ? 8 : 60)
      return (j*34) + ',' + (base - height) + ' '
    })
    return `<polygon points="0,800 ${points} 850,800" fill="${i < 2 ? hill : ink}" opacity="${0.25+i*0.13}"/>`
  })
  const buildings = city ? repeat(38, i => {
    const h = 60 + rand()*205
    return `<g transform="translate(${i*23-16},${555-h})"><rect width="28" height="${h+100}" fill="${ink}"/>
      ${repeat(Math.floor(h/15), j => `<path d="M5 ${j*15+10}h4m5 0h4" stroke="${sun}" opacity="${rand()}" stroke-width="3"/>`)}</g>`
  }) : ''
  const water = `<rect y="520" width="800" height="280" fill="url(#lake)"/>
    ${repeat(330, () => {
      const ry = rand(), dx = (rand() - 0.5) * (130+ry*480)
      return `<path d="M${x+dx} ${520+ry*280}h${rand()*42}" stroke="${sun}" stroke-width="${1+ry*3}" opacity="${rand()*0.56}"/>`
    })}
    ${ocean ? '<path fill="' + ink + '" d="M148 585h91l-16 12h-62z M189 576v-76l-36 76zm6 0v-88l38 88z"/>' : ''}`
  const trees = repeat(63, i => {
    const left = i*13, height = 42 + rand()*95 + Math.abs(left-400)*0.34
    return `<path fill="${ink}" transform="translate(${left},811) scale(${height/100})" d="M0 -100l-12 37h6l-12 26h8l-14 37h48l-14-37h8L6-63h6z"/>`
  })
  const svg = `<svg width="800" height="800" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".5" stop-color="${middle}"/><stop offset="1" stop-color="${light}"/></linearGradient>
      <linearGradient id="lake" x2="0" y2="1"><stop stop-color="${middle}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
    </defs>
    <rect width="800" height="800" fill="${light}"/><rect width="800" height="490" fill="url(#sky)"/>
    ${stars}<circle cx="${x}" cy="${y}" r="128" fill="${sun}" opacity=".11"/>
    <circle cx="${x}" cy="${y}" r="94" fill="${sun}"/>
    ${layers}${buildings}${ocean || city ? water : ''}${!ocean && !city && !desert ? trees : ''}
    </svg>`
  return sharp(Buffer.from(svg)).webp({ quality: 91 }).toBuffer()
}

