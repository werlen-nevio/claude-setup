// The Sternwarte scene: an amethyst night sky over a small observatory dome,
// in the black-and-amethyst colors of the look. Dark only, like the look.
// Built once at load; the render hook only hands out the kept string.
//
// Layout: the root has no viewBox so its nested <svg>s see the real box.
// The sky fills it (slice); the planet pins to the top-left corner and the
// hill with the dome to the bottom-left (meet), so neither is cropped and
// both stay clear of the middle (words) and the docked panes on the right.
// Every moving part has a resting place in the plain markup, so the scene
// still looks finished with motion reduced.

export const SCENE_NAME = 'sternwarte'

const W = 1600
const H = 1000

// mulberry32: the same sky on every load.
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const fx = (n: number): string => String(Math.round(n * 10) / 10)

// About 340 stars over a field larger than the box, so the slow sway of the
// sky never shows an empty edge; thinner toward the horizon. Group 0 holds
// still, groups 1 to 4 twinkle each on their own beat.
function starField(): string {
  const rand = seeded(20261221)
  const sizes = [0.75, 0.9, 1.05, 1.25, 1.6]
  const groups = ['', '', '', '', '']
  for (let i = 0; i < 340; i++) {
    const x = -320 + rand() * (W + 640)
    const y = -320 + Math.pow(rand(), 1.35) * (H + 520)
    const size = sizes[Math.min(sizes.length - 1, Math.floor(Math.pow(rand(), 2.2) * sizes.length))]
    const dim = rand() < 0.45
    const group = rand() < 0.45 ? 0 : 1 + Math.floor(rand() * 4)
    groups[group] += `<circle cx="${fx(x)}" cy="${fx(y)}" r="${size}"${dim ? ' opacity="0.6"' : ''}/>`
  }
  return groups.map((body, i) => `<g class="${i === 0 ? 'st' : `st t${i}`}" fill="#dfe4ec">${body}</g>`).join('')
}

// The few bright stars, each a soft halo, a four-point glint and a core.
const BRIGHT: readonly (readonly [number, number, number])[] = [
  [520, 72, 0.9], [790, 205, 0.7], [1040, 96, 1], [1255, 290, 0.75], [1480, 140, 0.85],
  [330, 430, 0.6], [1530, 520, 0.65], [690, 470, 0.5], [1120, 560, 0.55],
]

function brightStars(): string {
  const glint = 'M0-8L.9-.9L8 0L.9.9L0 8L-.9.9L-8 0L-.9-.9Z'
  const stars = BRIGHT.map(
    ([x, y, s]) =>
      `<g transform="translate(${x} ${y}) scale(${s})"><circle r="10" fill="url(#halo)"/><path d="${glint}"/><circle r="1.8"/></g>`,
  ).join('')
  return `<g class="st tb" fill="#eef1f6">${stars}</g>`
}

// Palette: blacks #060708 to #111418, amethyst #a85ff1, magenta #d46ec0,
// steel blue #3585bb, amber #c7910c.
const DEFS =
  '<defs>' +
  '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#060708"/>' +
  '<stop offset="0.6" stop-color="#0b0d10"/>' +
  '<stop offset="1" stop-color="#140f22"/>' +
  '</linearGradient>' +
  '<radialGradient id="n1"><stop offset="0" stop-color="#a85ff1" stop-opacity="0.3"/><stop offset="1" stop-color="#a85ff1" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="n2"><stop offset="0" stop-color="#d46ec0" stop-opacity="0.2"/><stop offset="1" stop-color="#d46ec0" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="n3"><stop offset="0" stop-color="#3585bb" stop-opacity="0.18"/><stop offset="1" stop-color="#3585bb" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="hz"><stop offset="0" stop-color="#a85ff1" stop-opacity="0.28"/><stop offset="1" stop-color="#a85ff1" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="halo"><stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="lamp"><stop offset="0" stop-color="#e8a93a" stop-opacity="0.8"/><stop offset="1" stop-color="#e8a93a" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="planet" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#d4b3ff"/><stop offset="1" stop-color="#3d1f6e"/></radialGradient>' +
  '<linearGradient id="tail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="-170" y2="-68"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
  '</defs>'

const STYLE =
  '<style>' +
  '.field{transform-box:view-box;transform-origin:1300px -200px;animation:sway 300s ease-in-out infinite alternate}' +
  '@keyframes sway{to{transform:rotate(7deg)}}' +
  '.t1{animation:tw 4.7s ease-in-out infinite}' +
  '.t2{animation:tw 6.3s ease-in-out -1.9s infinite}' +
  '.t3{animation:tw 8.1s ease-in-out -4.2s infinite}' +
  '.t4{animation:tw 5.6s ease-in-out -3.1s infinite}' +
  '.tb{animation:tw 9.5s ease-in-out -2.4s infinite}' +
  '@keyframes tw{50%{opacity:.3}}' +
  '.d1{animation:dr1 80s ease-in-out infinite alternate}' +
  '.d2{animation:dr2 110s ease-in-out infinite alternate}' +
  '.d3{animation:dr3 140s ease-in-out infinite alternate}' +
  '@keyframes dr1{to{transform:translate(70px,-30px)}}' +
  '@keyframes dr2{to{transform:translate(-60px,28px)}}' +
  '@keyframes dr3{to{transform:translate(45px,22px)}}' +
  '.met{animation:met 23s linear infinite}' +
  '@keyframes met{0%,92%{opacity:0;transform:translate(560px,60px)}94%{opacity:.9}100%{opacity:0;transform:translate(940px,212px)}}' +
  '.sat{animation:sat 75s linear infinite}' +
  '@keyframes sat{from{transform:translate(-40px,40px)}to{transform:translate(1640px,250px)}}' +
  '.lamp{animation:lamp 7s ease-in-out infinite}' +
  '@keyframes lamp{50%{opacity:.55}}' +
  '</style>'

// The sky: gradient, nebulae drifting, the swaying star field, a meteor now
// and then, a satellite crossing, the amethyst glow over the horizon.
const SKY =
  `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
  `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
  '<g class="d3"><ellipse cx="820" cy="380" rx="980" ry="170" fill="url(#n3)" transform="rotate(-22 820 380)"/></g>' +
  '<g class="d1"><ellipse cx="380" cy="250" rx="470" ry="250" fill="url(#n1)" transform="rotate(-14 380 250)"/><ellipse cx="600" cy="170" rx="260" ry="140" fill="url(#n2)"/></g>' +
  '<g class="d2"><ellipse cx="1180" cy="160" rx="420" ry="210" fill="url(#n2)" transform="rotate(12 1180 160)"/><ellipse cx="1330" cy="340" rx="300" ry="170" fill="url(#n1)"/></g>' +
  `<g class="field">${starField()}${brightStars()}</g>` +
  '<g class="met" opacity="0" transform="translate(-400 -400)"><line x1="0" y1="0" x2="-170" y2="-68" stroke="url(#tail)" stroke-width="2" stroke-linecap="round"/></g>' +
  '<circle class="sat" r="1.5" fill="#ffffff" opacity="0.8" transform="translate(-40 40)"/>' +
  `<ellipse cx="${W / 2}" cy="${H}" rx="1100" ry="380" fill="url(#hz)"/>` +
  '</svg>'

// Top left: an amethyst planet with a ring. The full ring goes behind it,
// the near half of the ring again in front.
const PLANET =
  `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMin meet">` +
  '<g transform="translate(170 160) rotate(-20)"><ellipse rx="92" ry="22" fill="none" stroke="#c193f7" stroke-width="2.5" opacity="0.5"/></g>' +
  '<circle cx="170" cy="160" r="44" fill="url(#planet)"/>' +
  '<g transform="translate(170 160) rotate(-20)"><path d="M-92 0A92 22 0 0 0 92 0" fill="none" stroke="#d6b8fb" stroke-width="2.5" opacity="0.85"/></g>' +
  '</svg>'

// Bottom left: two black hills and the observatory, its slit lit amber, the
// telescope pointing up at the planet.
const OBSERVATORY =
  `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMax meet">` +
  '<path fill="#0a0c0f" d="M0 940C40 922 110 907 200 905C330 902 480 935 620 1000H0Z"/>' +
  '<circle class="lamp" cx="200" cy="866" r="38" fill="url(#lamp)"/>' +
  '<rect x="172" y="880" width="56" height="27" fill="#111418"/>' +
  '<path fill="#111418" d="M168 882A32 32 0 0 1 232 882Z"/>' +
  '<rect x="197" y="853" width="7" height="27" rx="2" fill="#e0a63a"/>' +
  '<path d="M201 862L198 828" stroke="#111418" stroke-width="6" stroke-linecap="round"/>' +
  '<path fill="#060708" d="M0 958C180 944 350 958 480 1000H0Z"/>' +
  '</svg>'

export const SCENE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' + DEFS + STYLE + SKY + PLANET + OBSERVATORY + '</svg>'
