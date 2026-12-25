'use strict'
/* Tonwerk, neue Download-Seite. Braucht daten.js (LAENGE, SPUREN, WOERTER, PROBE, OBEN). Keine Bibliotheken. */

const $ = (s, e = document) => e.querySelector(s)
const $$ = (s, e = document) => [...e.querySelectorAll(s)]
const klemm = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const misch = (a, b, x) => a + (b - a) * x
const weich = (x) => { x = klemm(x); return x * x * (3 - 2 * x) }
const neu = (tag, klasse, text) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (text != null) e.textContent = text; return e }
const lebt = document.documentElement.classList.contains('lebt')
let still = false // „Bewegung anhalten“ in der Kopfleiste
const beiRuhe = []
$('#ruhe').onclick = (e) => {
  still = !still
  e.currentTarget.setAttribute('aria-pressed', String(still))
  document.documentElement.classList.toggle('still', still)
  beiRuhe.forEach((f) => f())
}

/* ---------- Laden: Dateien und Stand kommen von GitHub ---------- */

const ABLAGE = 'nfrleithaeuser-beep/tonwerk-releases'
if (/Mac/i.test(navigator.platform) && !navigator.maxTouchPoints) document.body.classList.add('am-mac')
else if (/Win/i.test(navigator.platform)) document.body.classList.add('am-win')

fetch(`https://api.github.com/repos/${ABLAGE}/releases/latest`)
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((f) => {
    for (const [art, endung] of [['win', '.exe'], ['mac', '.dmg']]) {
      const datei = f.assets.find((a) => a.name.endsWith(endung) && a.browser_download_url.startsWith(`https://github.com/${ABLAGE}/releases/download/`))
      if (!datei) continue
      for (const k of $$(`[data-dl="${art}"]`)) {
        k.href = datei.browser_download_url
        k.append(neu('small', '', `${Math.round(datei.size / 1048576)} MB`))
      }
    }
    const tag = new Date(f.published_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
    for (const e of $$('[data-stand]')) e.textContent = `Kostenlos · Fassung ${f.tag_name.replace(/^v/, '')} vom ${tag}`
    $('#fuss').textContent = 'Windows 10 oder 11 · macOS 13 oder neuer'
  })
  .catch(() => {}) // Dann führen die Knöpfe zur Liste der Fassungen, so stehen sie im HTML.

/* ---------- Wörter, die beim Sprechen Gewicht bekommen ---------- */

// Jedes Wort bekommt die Breite seiner fettesten Form, damit beim Anschwellen nichts verrutscht.
function vermesse(woerter) {
  woerter.forEach((w) => { w.style.width = ''; w.classList.add('mass') })
  const breiten = woerter.map((w) => w.getBoundingClientRect().width / parseFloat(getComputedStyle(w).fontSize))
  woerter.forEach((w, i) => { w.classList.remove('mass'); if (breiten[i]) w.style.width = `${breiten[i].toFixed(3)}em` })
}
if (lebt) {
  for (const h of $$('h2.gross')) {
    const text = h.textContent.split(' ')
    h.textContent = ''
    text.forEach((t, i) => { const w = neu('span', 'wo', t); w.style.setProperty('--i', i); h.append(w, ' ') })
  }
  $$('#auftakt .wo').forEach((w, i) => w.style.setProperty('--i', i))
  document.fonts.ready.then(() => { vermesse($$('h1 .wo, h2 .wo')); document.documentElement.classList.add('bereit') })
  const gesehen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('gesehen'); gesehen.unobserve(e.target) } }), { threshold: 0.4 })
  $$('h2.gross').forEach((h) => gesehen.observe(h))
}

/* ---------- Ton: ein AudioContext für die ganze Seite, angelegt erst beim ersten Klick ---------- */

let ac
function tonAn() {
  if (!ac) {
    if (navigator.audioSession) navigator.audioSession.type = 'playback' // iPhone: auch bei stummgeschaltetem Klingelton
    ac = new AudioContext()
  }
  ac.resume()
}
const puffer = new Map()
function holeTon(datei) {
  if (!puffer.has(datei)) {
    const p = fetch(`ton/${datei}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((b) => ac.decodeAudioData(b))
    p.catch(() => puffer.delete(datei))
    puffer.set(datei, p)
  }
  return puffer.get(datei)
}

/* ---------- Klang: derselbe Satz durch die Voreinstellungen ---------- */

const KLAENGE = [['trocken', 'Ohne'], ['hall', 'Hall'], ['echo', 'Echo'], ['kirche', 'Kirche'], ['hoehle', 'Höhle'], ['telefon', 'Telefon'], ['radio', 'Radio'], ['durchsage', 'Durchsage'], ['monsterstimme', 'Monsterstimme'], ['kinderstimme', 'Kinderstimme']]
let klangAus = () => {}
{
  const spruch = $('#spruch'), zeile = $('p', spruch), meldung = $('#klang-meldung'), welle = $('#welle'), wx = welle.getContext('2d')
  const BALKEN = 150
  zeile.textContent = ''
  const woerter = WOERTER.probe.map(([t, von, bis]) => { const e = neu('span', '', t); zeile.append(e, ' '); return { e, von, bis } })
  let ziel = Array.from({ length: BALKEN }, (_, i) => parseInt(PROBE[Math.floor(i / BALKEN * PROBE.length)], 16) / 15)
  let jetzt = ziel.map(() => 0), sichtbar = false, quelle = null, beginn = 0, dauer = 1, malt = false, gewaehlt = null

  function male(uhr = 0) {
    const t = quelle ? ac.currentTime - beginn : -1
    const b = welle.clientWidth, h = welle.clientHeight, d = Math.min(devicePixelRatio, 2)
    if (welle.width !== Math.round(b * d)) { welle.width = Math.round(b * d); welle.height = Math.round(h * d) }
    wx.setTransform(d, 0, 0, d, 0, 0)
    wx.clearRect(0, 0, b, h)
    let bewegt = false
    const schritt = b / BALKEN
    for (let i = 0; i < BALKEN; i++) {
      if (Math.abs(ziel[i] - jetzt[i]) > 0.004) { jetzt[i] += (ziel[i] - jetzt[i]) * 0.16; bewegt = true }
      const hoch = Math.max(2, jetzt[i] * h * (quelle || !lebt || still ? 0.94 : 0.76 + 0.18 * Math.sin(uhr / 420 - Math.abs(i - BALKEN / 2) * 0.22))) // In Ruhe läuft eine leise Welle nach außen.
      wx.fillStyle = t >= 0 && i / BALKEN < t / dauer ? '#ffb13b' : 'rgba(82,189,180,.55)'
      wx.fillRect(i * schritt, (h - hoch) / 2, Math.max(1.5, schritt * 0.56), hoch)
    }
    for (const w of woerter) w.e.className = t < 0 || t >= w.von ? (t >= 0 && t < w.bis ? 'jetzt' : '') : 'gleich'
    malt = !!quelle || bewegt || (lebt && sichtbar && !still)
    if (malt) requestAnimationFrame(male)
  }
  const weck = () => { if (!malt) { malt = true; requestAnimationFrame(male) } }

  klangAus = () => {
    if (quelle) { quelle.onended = null; quelle.stop(); quelle = null; weck() }
    for (const k of $$('#klaenge button')) k.classList.remove('spielt')
  }
  for (const [datei, name] of KLAENGE) {
    const knopf = neu('button', '', name)
    knopf.type = 'button'
    knopf.setAttribute('aria-pressed', 'false')
    knopf.onclick = async () => {
      const nochmal = gewaehlt === datei && quelle
      film.halt?.()
      klangAus()
      if (nochmal) { meldung.textContent = 'Angehalten.'; return }
      gewaehlt = datei
      for (const k of $$('#klaenge button')) k.setAttribute('aria-pressed', String(k === knopf))
      spruch.dataset.klang = datei
      tonAn()
      meldung.textContent = 'Lädt …'
      let p
      try { p = await holeTon(`satz-${datei}`) } catch { if (gewaehlt === datei) meldung.textContent = 'Der Ton ließ sich nicht laden. Versuch es noch einmal.'; return }
      if (gewaehlt !== datei || quelle) return
      const daten = p.getChannelData(0), je = Math.floor(daten.length / BALKEN)
      const spitzen = Array.from({ length: BALKEN }, (_, i) => { let m = 0; for (let j = i * je; j < (i + 1) * je; j += 8) m = Math.max(m, Math.abs(daten[j])); return m })
      const lautest = Math.max(...spitzen, 0.01)
      ziel = spitzen.map((s) => s / lautest)
      dauer = p.duration
      quelle = ac.createBufferSource()
      quelle.buffer = p
      quelle.connect(ac.destination)
      quelle.onended = () => { quelle = null; knopf.classList.remove('spielt'); meldung.textContent = '' }
      beginn = ac.currentTime + 0.04
      quelle.start(beginn)
      knopf.classList.add('spielt')
      meldung.textContent = datei === 'trocken' ? 'Der Satz ohne Effekt.' : `Der Satz mit „${name}“.`
      weck()
    }
    $('#klaenge').append(knopf)
  }
  addEventListener('resize', weck)
  beiRuhe.push(weck)
  new IntersectionObserver((e) => { sichtbar = e[0].isIntersecting; if (sichtbar) weck(); else klangAus() }).observe(spruch.parentElement)
}

/** Lädt ein Video ganz und spielt es aus dem Speicher: Safari verlangt sonst Teilabrufe, und die liefert Cloudflare Pages nicht. */
const holeVideo = (v, url) => fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then(URL.createObjectURL).catch(() => url).then((u) => { v.src = u })

/* ---------- Songs: Das Video läuft nur, solange man es sieht ---------- */
{
  const v = $('#lied')
  let zuSehen = false, geholt = false
  const lauf = () => {
    if (!zuSehen || still) return v.pause()
    if (!geholt) { geholt = true; holeVideo(v, v.dataset.src).then(lauf) }
    if (!v.src) return
    if (v.paused) v.play().then(() => v.classList.add('da'), () => {}) // Ohne Abspielen bleibt das Standbild darunter stehen.
  }
  if (lebt && !navigator.connection?.saveData) {
    new IntersectionObserver((e) => { zuSehen = e[0].isIntersecting; lauf() }, { rootMargin: '20% 0px' }).observe(v)
    addEventListener('click', lauf) // Im Stromsparmodus darf das iPhone erst nach einem Tippen abspielen.
    beiRuhe.push(lauf)
  }
}

/* ---------- Der Film und alles andere, was am Scrollen hängt ---------- */

const film = {}
if (lebt) {
  // [Scrollweg in Bühnenhöhen, Sekunde der Hörprobe, Aufklappen der Zeitleiste]
  const PUNKTE = [[0, 0, 0], [0.8, 1, 0], [2, 4.4, 0], [3.1, 9, 0], [4.1, 13.4, 0], [4.6, 15, 0], [6, 20.4, 0], [7, 24.4, 0], [7.8, 28, 0], [8.6, LAENGE, 1], [9.1, LAENGE, 1]]
  // Ab hier (Scrollweg) spielt der Film zur nächsten Szene: Welle, Regennacht, ganze Welt
  const SZENEN = [0.45, 2.2, 4.5]
  const ENDE = 9.1, OFFEN = 8.5
  // Sucht in Spalte `aus` und liest alle Spalten dazu ab.
  const lies = (x, aus) => {
    let i = 1
    while (i < PUNKTE.length - 1 && PUNKTE[i][aus] < x) i++
    const [a, b] = [PUNKTE[i - 1], PUNKTE[i]], q = klemm((x - a[aus]) / (b[aus] - a[aus] || 1))
    return a.map((w, j) => misch(w, b[j], q))
  }

  const SAETZE = [
    { id: 'satz-1', spur: 'stimme', ort: 'oben', titel: 'Aufnehmen', tut: 'Ein Knopf, und Tonwerk nimmt auf. Daneben steht, ob der Pegel passt.' },
    { id: 'satz-2', spur: 'regen', ort: 'unten', titel: 'Geräusche suchen', tut: 'Such nach „Regen“, hör rein und leg ihn auf eine eigene Spur.' },
    { id: 'satz-3', spur: 'geraeusche', ort: 'unten', titel: 'Schneiden', tut: 'Zieh die Tür genau dorthin, wo sie zufallen soll.' },
    { id: 'satz-4', spur: 'musik', ort: 'unten', titel: 'Musik dazu', tut: 'Nimm ein eigenes Lied oder plan im Programm ein neues.' },
    { id: 'satz-5', spur: 'stimme', ort: 'unten', titel: 'Mischen', tut: 'Ein Haken genügt, und die Musik geht zurück, sobald jemand spricht.' },
  ]
  const MERKER = [[0, ''], [1, 'Nur die Stimme'], [6.4, 'Regen blendet ein'], [12.5, 'Die Tür fällt zu'], [15.4, 'Musik setzt ein'], [19.2, 'Musik geht zurück'], [22.9, 'Musik kommt wieder'], [27.5, 'Alles klingt aus']]

  const el = Object.fromEntries(['film', 'buehne', 'bild', 'auftakt', 'saetze', 'enthuellung', 'vorschau', 'spurwerk', 'runter', 'spiel', 'uhr', 'spuren', 'linie', 'merker', 'fahrt', 'schluss', 'bild2', 'aufruf', 'leiste'].map((n) => [n, $('#' + n)]))

  /* Sätze */
  for (const s of SAETZE) {
    const spur = SPUREN.find((x) => x.id === s.spur)
    s.e = neu('div', `satz ${s.ort}`)
    s.e.style.setProperty('--farbe', spur.farbe)
    s.e.append(neu('span', 'rolle', s.titel))
    const p = neu('p')
    s.w = WOERTER[s.id].map(([t, von, bis]) => { const e = neu('span', 'wo', t); p.append(e, ' '); return { e, von, bis } })
    s.e.append(p, neu('small', '', s.tut))
    s.von = s.w[0].von - 0.5
    s.bis = s.w.at(-1).bis + 2 // Zeit, auch die kleine Zeile zu lesen
    el.saetze.append(s.e)
  }
  SAETZE.forEach((s, i) => { if (SAETZE[i + 1]) s.bis = Math.min(s.bis, SAETZE[i + 1].von) })
  document.fonts.ready.then(() => vermesse($$('.satz .wo')))

  /* Zeitleiste */
  const SVG = 'http://www.w3.org/2000/svg'
  const aus = new Set(), allein = new Set()
  for (const s of SPUREN) {
    const reihe = neu('div', 'spur')
    reihe.style.setProperty('--farbe', s.farbe)
    const kopf = neu('div', 'spur-kopf')
    kopf.append(neu('b', '', s.name))
    for (const [text, menge] of [['Stumm', aus], ['Allein', allein]]) {
      const k = neu('button', '', text)
      k.type = 'button'
      k.setAttribute('aria-pressed', 'false')
      k.setAttribute('aria-label', `${s.name}: ${text}`)
      k.onclick = () => { menge.has(s.id) ? menge.delete(s.id) : menge.add(s.id); k.setAttribute('aria-pressed', String(menge.has(s.id))); mische() }
      kopf.append(k)
    }
    s.bahn = neu('div', 'bahn')
    for (const c of s.clips) {
      const e = neu('div', 'clip')
      e.style.left = `${c.start / LAENGE * 100}%`
      e.style.width = `${c.dauer / LAENGE * 100}%`
      const n = c.w.length - 1, hoch = [...c.w].map((z) => 0.4 + parseInt(z, 16) / 15 * 9)
      const svg = document.createElementNS(SVG, 'svg'), pfad = document.createElementNS(SVG, 'path')
      svg.setAttribute('viewBox', `0 0 ${n} 20`)
      svg.setAttribute('preserveAspectRatio', 'none')
      pfad.setAttribute('d', 'M' + hoch.map((h, i) => `${i} ${(10 - h).toFixed(1)}`).join('L') + 'L' + hoch.map((h, i) => `${i} ${(10 + h).toFixed(1)}`).reverse().join('L') + 'Z')
      svg.append(pfad)
      e.append(svg, neu('span', '', c.name))
      s.bahn.append(e)
    }
    s.e = reihe
    reihe.append(kopf, s.bahn)
    el.spuren.append(reihe)
  }
  // Ein echter Schieberegler über den Spuren: Klicken, Ziehen und Pfeiltasten kommen so vom Browser.
  const sucher = neu('input', 'sucher')
  Object.assign(sucher, { type: 'range', min: 0, max: LAENGE, step: 0.05, value: 0 })
  sucher.setAttribute('aria-label', 'Stelle in der Hörprobe')
  el.spuren.append(sucher)

  /* Bilder: erst grob, dann alle. Gepackt bleiben sie im Speicher, entpackt sind nur die rund um die aktuelle Stelle:
     Entpacken kostet je Bild rund 8 ms und läuft deshalb vorab im Hintergrund. Schlüssel ist z. B. "a-017". */
  const CLIPS = { a: 61, b: 61, c: 61, e: 61 }
  const nummer = (clip, i) => `${clip}-${String(i + 1).padStart(3, '0')}`
  const folge = (clips) => [...clips].flatMap((c) => Array.from({ length: CLIPS[c] }, (_, i) => nummer(c, i)))
  
  const hochkant = matchMedia('(max-aspect-ratio: 4/5)')
  const sparsam = !!navigator.connection?.saveData
  let gepackt = new Map(), entpackt = new Map(), schlange = [], bestellt = new Set(), laden = 0, packt = 0, runde = 0
  let stelle = { folge: folge('a'), i: 0 }
  function bestelle(clip, schritt, zuerst) {
    const n = CLIPS[clip], liste = [n - 1]
    if (sparsam) schritt = Math.max(schritt, 15)
    for (let i = 0; i < n; i += schritt) liste.push(i)
    if (clip !== 'e') liste.push(liste.shift()) // Beim Schluss zählt das letzte Bild zuerst, sonst das erste.
    const dazu = [...new Set(liste)].map((i) => nummer(clip, i)).filter((k) => !bestellt.has(k))
    dazu.forEach((k) => bestellt.add(k))
    schlange = zuerst ? [...dazu, ...schlange] : [...schlange, ...dazu]
    pumpe()
  }
  async function hole(url) {
    if (location.protocol !== 'file:') { const a = await fetch(url); if (!a.ok) throw new Error(a.status); return a.blob() }
    const b = new Image() // Doppelklick auf index.html: Dort darf fetch nichts lesen.
    b.src = url
    await b.decode()
    return b
  }
  function pumpe() {
    while (laden < 6 && schlange.length) {
      const k = schlange.shift(), r = runde
      laden++
      hole(`film/${hochkant.matches ? 'klein' : 'gross'}/${k}.webp`).then((b) => { if (r === runde) { gepackt.set(k, b); entpacke() } }, () => {}).finally(() => { laden--; pumpe() })
    }
  }
  function entpacke() {
    const { folge, i } = stelle, nah = []
    for (let d = 0; d < 60 && nah.length < 15; d++) for (const k of d ? [folge[i + d], folge[i - d]] : [folge[i]]) if (gepackt.has(k)) nah.push(k)
    for (const [k, b] of entpackt) if (b && !nah.includes(k)) { b.close(); entpackt.delete(k) }
    for (const k of nah) {
      if (packt >= 3) break
      if (entpackt.has(k)) continue
      const r = runde
      entpackt.set(k, null)
      packt++
      createImageBitmap(gepackt.get(k)).then((b) => { if (r === runde) { entpackt.set(k, b); wecke(true) } else b.close() }, () => {}).finally(() => { packt--; entpacke() })
    }
  }
  let gescrollt = false
  function grundstock() {
    bestelle('a', 60)
    const rest = () => { filmbild.lade(0); filmbild.lade(1); bestelle('a', 4); bestelle('a', 1); 'bc'.split('').forEach((c) => bestelle(c, 4)); schirme.forEach((b) => { b.loading = 'eager' }); if (gescrollt) mehr() }
    document.readyState === 'complete' ? rest() : addEventListener('load', rest, { once: true })
  }
  function mehr() { 'bc'.split('').forEach((c) => bestelle(c, 1)); filmbild.lade(2); filmbild.lade(3) }
  hochkant.addEventListener('change', () => { runde++; gepackt = new Map(); entpackt = new Map(); schlange = []; bestellt = new Set(); filmbild.leere(); schlussbild.leere(); grundstock(); if (gescrollt) mehr(); if (schlussNah) holeSchluss(); miss() })
  function holeSchluss() { schlussNah = true; bestelle('e', 60, true); bestelle('e', 4); bestelle('e', 1); schlussbild.lade(0); schlussbild.lade(1) }
  let schlussNah = false
  new IntersectionObserver((e, io) => { if (e[0].isIntersecting) { io.disconnect(); holeSchluss() } }, { rootMargin: '250% 0px' }).observe(el.schluss)

  /* Maße, nur bei Größenänderung */
  const M = {}
  function miss() {
    const y = scrollY, altH = M.H, drin = M.film && y < M.film.oben + M.film.hoch - M.H, lage = (e) => { const r = e.getBoundingClientRect(); return { oben: r.top + y, hoch: r.height } }
    M.W = el.buehne.clientWidth
    M.H = el.buehne.clientHeight
    el.buehne.style.setProperty('--e', 0); M.b0 = el.spurwerk.offsetHeight
    el.buehne.style.setProperty('--e', 1); M.b1 = el.spurwerk.offsetHeight
    const r = el.vorschau.getBoundingClientRect(), s = el.buehne.getBoundingClientRect()
    M.klein = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }
    M.film = lage(el.film); M.fahrt = lage(el.fahrt); M.schluss = lage(el.schluss)
    M.weg = (M.film.hoch - M.H) / ENDE
    M.auftakt = el.auftakt.offsetHeight
    M.schlussH = $('.schluss-stand').clientHeight
    M.fenster = [fenster.clientWidth, fenster.clientHeight]
    M.hell = $$('[data-hell]').map(lage)
    for (const c of [el.bild, el.bild2]) {
      const d = Math.min(devicePixelRatio, 1.5), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d)
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      c.d = d
    }
    if (altH && altH !== M.H && drin) { scrollTo({ top: M.film.oben + v * M.weg, behavior: 'instant' }); yVorher = gesetzt = scrollY }
    wecke(true)
  }

  /* Zeichnet ein Bild formatfüllend in das Rechteck r, unten bündig. Reicht es nicht bis oben, geht der Himmel in der Randfarbe weiter. */
  function zeichne(x, b, farbe, r, deckt) {
    const bw = b.videoWidth || b.width, bh = b.videoHeight || b.height
    const m = Math.max(r.w / bw, r.h / bh), qw = r.w / m, qh = r.h / m
    x.save()
    x.globalAlpha = deckt
    if (r.rund > 0.5) { x.beginPath(); x.roundRect(r.x, r.y, r.w, r.h, r.rund); x.clip() }
    x.drawImage(b, (bw - qw) / 2, bh - qh, qw, qh, r.x, r.y, r.w, r.h)
    if (r.himmel > 0.5) {
      const g = x.createLinearGradient(0, r.y, 0, r.y + r.himmel)
      g.addColorStop(0, farbe); g.addColorStop(0.35, farbe + 'aa'); g.addColorStop(1, farbe + '00')
      x.fillStyle = farbe; x.fillRect(r.x, 0, r.w, r.y + 1)
      x.fillStyle = g; x.fillRect(r.x, r.y, r.w, r.himmel)
    }
    x.restore()
  }

  /* Der Vorführer: Zwischen zwei Szenen laufen Einzelbilder, vorwärts wie rückwärts. In jeder Szene läuft eine nahtlose
     Schleife, die mit demselben Bild beginnt und endet. So bewegt sich immer etwas, und Scrollen führt nur weiter.
     `pos` zählt Szenen: 1.5 ist die Mitte des Wegs von Szene 1 zu Szene 2. */
  function vorfuehrer(leinwand, clips, ab) {
    const bilder = folge(clips), schleifen = []
    let pos = 0, dran = null, mix = 0, stau = 0, stand = ''
    const nr = (p) => { const c = Math.min(clips.length - 1, Math.floor(p)); return bilder.indexOf(nummer(clips[c], Math.round((p - c) * (CLIPS[clips[c]] - 1)))) }
    return {
      ziel: 0, rahmen: null,
      get pos() { return pos },
      springe() { pos = this.ziel },
      lade(k) {
        if (sparsam || schleifen[k]) return
        schleifen[k] = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' })
        holeVideo(schleifen[k], `film/schleife-${ab + k}${hochkant.matches ? '-klein' : ''}.mp4`)
      },
      leere() { dran?.pause(); dran = null; mix = 0; schleifen.length = 0 },
      ruh() { dran?.pause() },
      /** Nach einem Tippen noch einmal versuchen, was der Browser vorher abgelehnt hat. */
      frei() { for (const s of schleifen) if (s?.gesperrt) { s.gesperrt = false; s.play().then(() => { if (s !== dran) s.pause() }, () => {}) } },
      /** Ein Schritt um dt Sekunden mit `tempo` Szenen je Sekunde. Liefert, ob sich noch etwas bewegt. */
      weiter(dt, tempo, neu) {
        const weg = this.ziel - pos
        if (weg) {
          const soll = Math.abs(weg) <= tempo * dt ? this.ziel : pos + Math.sign(weg) * tempo * dt
          // Fehlt das nächste Bild noch, kurz darauf warten statt zu springen.
          if (bestellt.has(bilder[nr(soll)]) && !entpackt.get(bilder[nr(soll)]) && stau < 0.4) stau += dt
          else { stau = 0; pos = soll }
        }
        const s = this.ziel === pos && !still ? schleifen[pos] : null
        if (!mix && dran !== s) { dran?.pause(); dran = s ?? null; if (s) s.currentTime = 0 }
        if (s?.src && dran === s && s.paused && !s.gesperrt) s.play().catch((e) => { if (e.name === 'NotAllowedError') s.gesperrt = true }) // Stromsparmodus: Dann bleibt das Standbild.
        const an = !!s && dran === s && s.readyState > 1 && !s.paused
        mix = klemm(mix + (an ? dt : -dt) / 0.35)
        const i = nr(pos), jetzt = `${i} ${mix} ${mix ? dran.currentTime : ''}`
        if (stelle.folge !== bilder || stelle.i !== i) { stelle = { folge: bilder, i }; entpacke() }
        if (this.rahmen && (neu || jetzt !== stand)) {
          let k, b
          for (let d = 0; d < 60 && !b; d++) for (k of [bilder[i - d], bilder[i + d]]) if ((b = entpackt.get(k))) break
          if (b || mix === 1) {
            stand = jetzt
            const x = leinwand.getContext('2d'), n = ((b ? k : bilder[i]).slice(2) - 1) * 6, farbe = '#' + OBEN[(b ? k : bilder[i])[0]].slice(n, n + 6)
            x.setTransform(leinwand.d, 0, 0, leinwand.d, 0, 0)
            x.clearRect(0, 0, leinwand.width, leinwand.height)
            if (mix < 1) zeichne(x, b, farbe, this.rahmen, 1)
            if (mix) zeichne(x, dran, farbe, this.rahmen, mix)
            leinwand.classList.add('da')
          }
        }
        return !!weg || mix > 0 || (!!s && !s.gesperrt)
      },
    }
  }
  const filmbild = vorfuehrer(el.bild, 'abc', 0), schlussbild = vorfuehrer(el.bild2, 'e', 3)

  addEventListener('click', () => { filmbild.frei(); schlussbild.frei(); wecke() })
  beiRuhe.push(() => wecke(true))

  /* Abspielen. Beim Film führt der Ton das Scrollen, an der offenen Zeitleiste läuft er für sich. */
  let v = 0, laeuft = null, gesetzt = 0, kopf = null, laedt = false, versuch = 0
  const pegel = {}
  function mische() {
    for (const s of SPUREN) {
      const hoerbar = allein.size ? allein.has(s.id) : !aus.has(s.id)
      s.e.classList.toggle('leise', !hoerbar)
      pegel[s.id]?.gain.setTargetAtTime(hoerbar ? 1 : 0, ac.currentTime, 0.015)
    }
  }
  function beschrifte(text) { $('span', el.spiel).textContent = text; el.spiel.classList.toggle('laeuft', !!laeuft) }
  const tonZeit = () => klemm(ac.currentTime - laeuft.null, laeuft.ab, LAENGE)
  async function starte(ab, mitFilm) {
    klangAus()
    tonAn()
    const ich = ++versuch
    laedt = true
    beschrifte('Lädt …')
    let p
    try { p = await Promise.all(SPUREN.map((s) => holeTon(`spur-${s.id}`))) } catch { if (ich === versuch) { laedt = false; beschrifte('Laden misslungen, noch einmal') } return }
    if (ich !== versuch) return
    laedt = false
    if (mitFilm) { // Wer inzwischen weitergescrollt ist, hört ab dort. Wer den Film verlassen hat, wird nicht zurückgeholt.
      if (v >= OFFEN || scrollY >= M.film.oben + M.film.hoch - M.H) return beschrifte('Hörprobe abspielen')
      ab = lies(v, 0)[1]
    }
    klangAus()
    halt()
    if (ab > LAENGE - 0.5) ab = 0
    const summe = ac.createGain(), los = ac.currentTime + 0.06
    summe.connect(ac.destination)
    const quellen = p.map((b, i) => {
      const id = SPUREN[i].id, q = ac.createBufferSource()
      pegel[id] = ac.createGain()
      pegel[id].gain.value = (allein.size ? allein.has(id) : !aus.has(id)) ? 1 : 0
      q.buffer = b
      q.connect(pegel[id]).connect(summe)
      q.start(los, ab)
      return q
    })
    laeuft = { null: los - ab, ab, mitFilm, summe, quellen }
    gesetzt = scrollY
    beschrifte('Anhalten')
    wecke()
  }
  function halt() {
    versuch++
    if (laedt) { laedt = false; beschrifte(laeuft ? 'Anhalten' : 'Hörprobe abspielen') }
    if (!laeuft) return
    const { summe, quellen, mitFilm } = laeuft
    kopf = mitFilm ? null : tonZeit()
    if (kopf != null && kopf >= LAENGE - 0.05) kopf = null
    summe.gain.setTargetAtTime(0, ac.currentTime, 0.06)
    quellen.forEach((q) => q.stop(ac.currentTime + 0.4))
    laeuft = null
    beschrifte('Hörprobe abspielen')
    wecke()
  }
  film.halt = halt
  el.spiel.onclick = () => {
    if (laeuft || laedt) return halt()
    const offen = v >= OFFEN
    starte(offen ? kopf ?? 0 : lies(v, 0)[1], !offen)
  }
  el.runter.onclick = () => { scrollTo({ top: M.film.oben + 1.7 * M.weg, behavior: 'smooth' }); el.spiel.focus({ preventScroll: true }) }
  sucher.oninput = () => {
    const t = +sucher.value
    if (v >= OFFEN) { if (laeuft) { starte(t, false) } else { kopf = t; wecke(true) } } else { halt(); scrollTo(0, M.film.oben + lies(t, 1)[0] * M.weg) }
  }
  const selbst = () => { if (laeuft?.mitFilm) halt() }
  addEventListener('wheel', selbst, { passive: true })
  addEventListener('touchmove', selbst, { passive: true })
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt() })

  /* Die Fahrt durchs Programm: Bild, Mittelpunkt im Bildschirmfoto (2000 x 1270), Vergrößerung, Mittelpunkt x auf dem Handy */
  const HALTE = [['studio', 880, 230, 1.9, 880], ['geraeusche', 790, 700, 1.4, 560], ['studio', 880, 700, 1.45, 700], ['skript', 790, 410, 1.5, 560], ['musik', 780, 760, 1.45, 540]]
  const fenster = $('.fenster'), stationen = $$('.stationen li'), schirme = $$('.fenster img')
  function fahre(p) {
    const s = klemm(p * HALTE.length - 0.5, 0, HALTE.length - 1), i = Math.min(HALTE.length - 2, Math.floor(s))
    const q = weich((s - i - 0.28) / 0.44), a = HALTE[i], b = HALTE[i + 1]
    const schmal = innerWidth < 760, eng = schmal ? 1.6 : 1, sp = schmal ? 4 : 1 // Auf dem Handy näher heran, sonst ist nichts zu lesen.
    const z = misch(a[3], b[3], q) * eng * (1 - 0.12 * Math.sin(q * Math.PI)), [w, h] = M.fenster, bh = w * 0.635
    const x = klemm(w / 2 - misch(a[sp], b[sp], q) / 2000 * w * z, w - w * z, 0), y = klemm(h / 2 - misch(a[2], b[2], q) / 1270 * bh * z, h - bh * z, 0)
    for (const bild of schirme) {
      const n = bild.dataset.bild
      bild.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${z.toFixed(4)})`
      bild.style.opacity = n === (q < 0.5 ? a : b)[0] ? 1 : 0 // Die Blende macht das CSS, so bleibt nie ein halber Zustand stehen.
    }
    stationen.forEach((li, j) => li.classList.toggle('da', j === Math.round(misch(i, i + 1, q))))
  }

  /* Ein Durchgang: aus Scrollstand und Ton alles ableiten */
  let geplant = false, zuletzt = 0, frisch = true, yVorher = scrollY, draussen = false
  function wecke(neuZeichnen) { if (neuZeichnen) frisch = true; if (!geplant) { geplant = true; requestAnimationFrame(schritt) } }
  function schritt(uhr) {
    geplant = false
    const dt = klemm((uhr - zuletzt) / 1000, 0.001, 0.05), y = scrollY
    zuletzt = uhr
    const ziel = klemm((y - M.film.oben) / M.weg, 0, ENDE)
    const nah = y < M.film.oben + M.film.hoch, zurueck = nah && draussen
    const sprung = zurueck || Math.abs(y - yVorher) > 1.5 * innerHeight
    if (zurueck) frisch = true
    draussen = !nah
    yVorher = y

    if (laeuft) {
      const t = tonZeit()
      if (laeuft.mitFilm) {
        if (Math.abs(y - gesetzt) > 4) halt()
        else {
          v = lies(t, 1)[0]
          gesetzt = Math.round(M.film.oben + v * M.weg)
          scrollTo(0, gesetzt)
          gesetzt = scrollY
        }
      } else if (!nah || ziel < OFFEN - 0.6) halt()
      if (laeuft && t >= LAENGE) halt()
    }
    const vorher = v
    if (!laeuft?.mitFilm) {
      v += (ziel - v) * (1 - Math.exp(-dt * 10))
      if (Math.abs(ziel - v) < 0.0008 || Math.abs(ziel - v) > 2.5) v = ziel // Bei großen Sprüngen nicht durch den halben Film rasen
    }
    let lebendig = false
    if (nah) {
      if (v !== vorher || laeuft || frisch) buehne()
      if (sprung) filmbild.springe()
      // Wer schneller scrollt, sieht den Film schneller. Zur Hörprobe läuft er so ruhig wie sie.
      const tempo = (laeuft?.mitFilm ? 0.22 : 0.34) * Math.max(1, Math.abs(filmbild.ziel - filmbild.pos)) + Math.abs(v - vorher) / dt * 0.5
      lebendig = filmbild.weiter(dt, tempo, frisch)
    } else filmbild.ruh()
    if (y + innerHeight > M.fahrt.oben && y < M.fahrt.oben + M.fahrt.hoch) fahre(klemm((y - M.fahrt.oben) / (M.fahrt.hoch - M.H)))
    if (y + innerHeight > M.schluss.oben && y < M.schluss.oben + M.schluss.hoch) lebendig = schluss(klemm((y - M.schluss.oben) / (M.schluss.hoch - M.schlussH)), dt, sprung) || lebendig
    else schlussbild.ruh()
    el.leiste.classList.toggle('auf-hell', M.hell.some((h) => y + 34 > h.oben && y + 34 < h.oben + h.hoch) || (y > M.schluss.oben && schlussHell))
    el.leiste.classList.toggle('gescrollt', y > 40)
    frisch = false
    if (laeuft || lebendig || v !== ziel) wecke()
  }

  const setze = (e, name, wert) => { if (e.style.getPropertyValue(name) !== wert) e.style.setProperty(name, wert) }
  function buehne() {
    let [, t, e] = lies(v, 0), weg = v
    const offen = v >= OFFEN
    if (!offen) kopf = null
    if (offen && (kopf != null || (laeuft && !laeuft.mitFilm))) { t = laeuft ? tonZeit() : kopf; weg = lies(t, 1)[0] }
    filmbild.ziel = SZENEN.filter((x) => weg >= x).length
    const { W, H } = M, auf = weich(e), band = misch(M.b0, M.b1, auf)
    setze(el.buehne, '--e', auf.toFixed(4))

    // Bild
    const voll = { x: 0, y: 0, w: W, h: H - band, himmel: 0 }
    if (hochkant.matches) {
      voll.h = H * 0.57
      voll.y = H - band - voll.h
      voll.himmel = voll.h * 0.3
    }
    // Am Anfang steht das Mikrofon tiefer, damit Überschrift und Knöpfe auf dunklem Grund liegen: Sein Kopf beginnt bei 39 % der Bildhöhe.
    const bildhoehe = Math.max(voll.h, voll.w * (hochkant.matches ? 720 / 794 : 9 / 16))
    const tiefer = (1 - weich((v - 0.15) / 0.6)) * Math.max(0, M.auftakt + 14 - (voll.y + voll.h - 0.61 * bildhoehe))
    voll.y += tiefer
    voll.himmel = Math.max(voll.himmel, tiefer * 1.2)
    const k = M.klein, r = { rund: 14 * auf }
    for (const n of ['x', 'y', 'w', 'h']) r[n] = misch(voll[n], k[n], auf)
    r.himmel = voll.himmel * (1 - klemm(e * 5))
    filmbild.rahmen = r
    frisch = true

    // Auftakt
    const a = klemm(1 - (v - 0.05) / 0.35)
    el.auftakt.style.opacity = a
    el.auftakt.style.transform = `translateY(${((1 - a) * -7).toFixed(2)}vh)`
    el.auftakt.style.visibility = a ? '' : 'hidden'

    // Gesprochenes
    const zu = !offen && e < 0.1
    for (const s of SAETZE) {
      const da = zu && t >= s.von && t < s.bis
      s.e.classList.toggle('da', da)
      if (da) for (const w of s.w) { w.e.classList.toggle('jetzt', t >= w.von && t < w.bis + 0.08); w.e.classList.toggle('war', t >= w.bis + 0.08) }
    }
    el.buehne.classList.toggle('unten', zu && t > 4.8 && t < 26)

    // Zeitleiste
    const p = t / LAENGE * 100
    el.spuren.style.setProperty('--t', p.toFixed(3))
    el.buehne.classList.toggle('offen', e > 0.6)
    el.buehne.classList.toggle('begonnen', v > 0.25)
    const m = MERKER.findLast((x) => t >= x[0])[1]
    if (el.merker.textContent !== m) el.merker.textContent = m
    el.merker.classList.toggle('da', !!m && e < 0.05)
    el.uhr.textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')},${Math.floor(t * 10 % 10)}`
    if (document.activeElement !== sucher || laeuft) sucher.value = t
    sucher.setAttribute('aria-valuetext', `${Math.round(t)} Sekunden`)
  }

  let schlussHell = false
  function schluss(p, dt, sprung) {
    const W = el.bild2.clientWidth, H = el.bild2.clientHeight, r = { x: 0, y: 0, w: W, h: H, rund: 0, himmel: 0 }
    if (hochkant.matches) { r.h = H * 0.62; r.y = H - r.h; r.himmel = r.h * 0.3 }
    schlussbild.rahmen = r
    schlussbild.ziel = p > 0.12 ? 1 : 0
    if (sprung) schlussbild.springe()
    const lebendig = schlussbild.weiter(dt, p > 0.7 ? 0.8 : 0.36, frisch), q = schlussbild.pos
    el.schluss.style.setProperty('--p', q.toFixed(3))
    schlussHell = el.bild2.classList.contains('da') && parseInt(OBEN.e.slice(Math.round(q * 60) * 6 + 2, Math.round(q * 60) * 6 + 4), 16) > 130 // Grünanteil des Himmels reicht als Maß für hell
    el.aufruf.classList.toggle('da', q > 0.72)
    return lebendig
  }

  addEventListener('scroll', () => { if (!gescrollt) { gescrollt = true; if (document.readyState === 'complete') mehr() } wecke() }, { passive: true })
  new ResizeObserver(miss).observe(document.body)
  addEventListener('resize', miss)
  miss()
  v = klemm((scrollY - M.film.oben) / M.weg, 0, ENDE)
  filmbild.ziel = SZENEN.filter((x) => v >= x).length
  filmbild.springe()
  grundstock()
  if (scrollY) gescrollt = true
} else {
  // Ohne Bewegung bleibt nur die Kopfleiste zu versorgen: dunkle Schrift auf hellem Grund.
  const hell = $$('[data-hell], .schluss'), leiste = $('#leiste')
  const passe = () => { leiste.classList.toggle('gescrollt', scrollY > 40); leiste.classList.toggle('auf-hell', hell.some((e) => { const r = e.getBoundingClientRect(); return r.top < 34 && r.bottom > 34 })) }
  addEventListener('scroll', passe, { passive: true })
  passe()

  // Die Hörprobe gibt es trotzdem, ohne Film.
  const knopf = neu('button', 'knopf', 'Hörprobe abspielen')
  let quellen = null, versuch = 0
  knopf.type = 'button'
  film.halt = () => {
    versuch++
    if (quellen) { quellen[0].onended = null; quellen.forEach((q) => q.stop()); quellen = null }
    knopf.textContent = 'Hörprobe abspielen'
  }
  knopf.onclick = async () => {
    if (quellen) return film.halt()
    klangAus()
    tonAn()
    const ich = ++versuch
    knopf.textContent = 'Lädt …'
    let p
    try { p = await Promise.all(SPUREN.map((s) => holeTon(`spur-${s.id}`))) } catch { if (ich === versuch) knopf.textContent = 'Laden misslungen, noch einmal'; return }
    if (ich !== versuch) return
    klangAus()
    const los = ac.currentTime + 0.06
    quellen = p.map((b) => { const q = ac.createBufferSource(); q.buffer = b; q.connect(ac.destination); q.start(los); return q })
    quellen[0].onended = film.halt
    knopf.textContent = 'Anhalten'
  }
  $('.drehbuch').append(knopf, neu('p', 'fein', 'Mit Ton, 32 Sekunden. Stimme, Geräusche und Musik hat eine KI erzeugt.'))
}
