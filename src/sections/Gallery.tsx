import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Reveal from '../components/Reveal'
import SectionHeading from '../components/SectionHeading'
import { GALLERY, PREVIEW_COUNT, editionGroups, type GalleryPhoto } from '../config/gallery'
import { sound } from '../lib/sound'

const base = import.meta.env.BASE_URL
const url = (src: string) => base + src.replace(/^\//, '')

/**
 * Horizontal, swipeable photo strip: scroll with a trackpad / touch, drag
 * with the mouse, use the arrow buttons or the keyboard (← →). Photos keep
 * their own proportions (fixed height, natural width).
 */
function Track({ photos, label, onOpen }: { photos: GalleryPhoto[]; label: string; onOpen: (p: GalleryPhoto) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 })
  }, [])
  useEffect(() => {
    measure()
    const el = ref.current
    const ro = new ResizeObserver(measure)
    if (el) ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  const step = (dir: 1 | -1) => {
    const el = ref.current
    if (!el) return
    sound.play('slide')
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.75), behavior: 'smooth' })
  }

  return (
    <div className="relative">
      <div
        ref={ref}
        role="region"
        aria-label={`${label} — photos. Use the arrow keys or drag to move through them.`}
        tabIndex={0}
        data-testid="gallery-track"
        onScroll={measure}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
          if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || !ref.current) return
          drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          const el = ref.current
          if (!d || !el) return
          const dx = e.clientX - d.x
          if (Math.abs(dx) > 5 && !d.moved) {
            d.moved = true
            el.setPointerCapture(e.pointerId)
            el.style.scrollSnapType = 'none'
            el.style.scrollBehavior = 'auto'
          }
          if (d.moved) el.scrollLeft = d.left - dx
        }}
        onPointerUp={(e) => {
          const d = drag.current
          const el = ref.current
          drag.current = null
          if (!el) return
          if (d?.moved) {
            el.releasePointerCapture(e.pointerId)
            el.style.scrollSnapType = ''
            el.style.scrollBehavior = ''
            // swallow the click that follows a drag
            const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }
            el.addEventListener('click', stop, { capture: true, once: true })
            setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 0)
          }
        }}
        className="flex cursor-grab snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-5 outline-none [scrollbar-color:rgba(217,71,106,0.5)_transparent] [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-accent/60 active:cursor-grabbing"
      >
        {photos.map((p) => (
          <figure key={p.src} className="group shrink-0 snap-start" data-testid="gallery-photo">
            <button
              type="button"
              onClick={() => onOpen(p)}
              className="relative block h-[min(15rem,52vw)] overflow-hidden rounded-2xl border border-bone/10 transition-[border-color,box-shadow,transform] duration-500 hover:-translate-y-1 hover:border-accent/50 hover:shadow-[0_20px_50px_-25px_rgba(217,71,106,0.7)] sm:h-[19rem] lg:h-[23rem]"
              aria-label={`Open photo: ${p.alt}`}
            >
              <img src={url(p.src)} alt={p.alt} width={p.width} height={p.height} loading="lazy" draggable={false} className="h-full w-auto max-w-none select-none object-contain transition-transform duration-700 group-hover:scale-[1.03]" />
            </button>
            {(p.edition || p.caption) && (
              <figcaption className="mt-3 max-w-[22rem]">
                {p.edition && <span className="label-mono block text-[0.58rem] text-accent" data-testid="gallery-edition">{p.edition}</span>}
                {p.caption && <span className="mt-1 block text-sm text-mist/75">{p.caption}</span>}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      {!(edges.start && edges.end) && (
        <div className="mt-2 flex justify-end gap-2">
          {([-1, 1] as const).map((d) => (
            <button
              key={d}
              type="button"
              data-sound="off"
              onClick={() => step(d)}
              disabled={d === -1 ? edges.start : edges.end}
              aria-label={d === -1 ? 'Previous photos' : 'Next photos'}
              className="grid h-11 w-11 place-items-center rounded-full border border-bone/20 transition-all hover:border-accent hover:bg-crimson disabled:pointer-events-none disabled:opacity-30"
            >
              <span aria-hidden>{d === -1 ? '←' : '→'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Lightbox({ photo, onClose, onStep }: { photo: GalleryPhoto | null; onClose: () => void; onStep: (d: 1 | -1) => void }) {
  useEffect(() => {
    if (!photo) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onStep(1)
      if (e.key === 'ArrowLeft') onStep(-1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [photo, onClose, onStep])
  return (
    <AnimatePresence>
      {photo && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={photo.alt}
          className="fixed inset-0 z-[120] grid place-items-center bg-void/90 p-4 backdrop-blur"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.figure key={photo.src} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <img src={url(photo.src)} alt={photo.alt} className="max-h-[80vh] rounded-2xl object-contain" />
            {(photo.caption || photo.edition) && (
              <figcaption className="mt-3 text-center text-sm text-mist/80">{[photo.edition, photo.caption].filter(Boolean).join(' — ')}</figcaption>
            )}
          </motion.figure>
          <button type="button" onClick={onClose} className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full border border-bone/20 hover:border-accent" aria-label="Close photo">✕</button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Previous Editions. `preview` = the short homepage version (hidden while there are no photos). */
/** Homepage preview: a few photos from each edition in turn. */
function previewPhotos(): GalleryPhoto[] {
  const groups = editionGroups().map((g) => [...g.photos])
  const out: GalleryPhoto[] = []
  while (out.length < PREVIEW_COUNT && groups.some((g) => g.length)) for (const g of groups) if (g.length && out.length < PREVIEW_COUNT) out.push(g.shift()!)
  return out
}

export default function Gallery({ preview = false }: { preview?: boolean }) {
  const [open, setOpen] = useState<GalleryPhoto | null>(null)
  const [edition, setEdition] = useState<string>('all')
  const editions = useMemo(() => editionGroups().map((g) => g.edition).filter((e): e is string => !!e), [])
  const shown = useMemo(
    () => (preview ? previewPhotos() : edition === 'all' ? GALLERY : GALLERY.filter((p) => p.edition === edition)),
    [preview, edition],
  )
  const onStep = useCallback(
    (d: 1 | -1) => setOpen((cur) => (cur ? shown[(shown.indexOf(cur) + d + shown.length) % shown.length] : cur)),
    [shown],
  )
  if (preview && GALLERY.length === 0) return null
  return (
    <Reveal as="section" id="previous-editions" className={`relative px-5 md:px-8 ${preview ? 'py-20 md:py-28' : 'pb-24 pt-28 md:pb-32 md:pt-40'}`} aria-label="Previous editions">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          kicker="Previous editions"
          title={<>Six conquests <span className="text-outline">before this one.</span></>}
          intro={preview ? undefined : 'Moments from earlier editions of Epsilon.'}
        />
        {GALLERY.length === 0 ? (
          <p className="panel max-w-xl rounded-3xl p-7 text-mist/80" data-testid="gallery-empty">
            Photographs from previous Epsilon editions will be added here soon.
          </p>
        ) : (
          <div data-testid="gallery">
            {!preview && editions.length > 1 && (
              <div role="tablist" aria-label="Filter by edition" className="-mx-1 mb-8 flex flex-wrap gap-2" data-testid="gallery-filters">
                {['all', ...editions].map((e) => {
                  const n = e === 'all' ? GALLERY.length : GALLERY.filter((p) => p.edition === e).length
                  return (
                    <button
                      key={e}
                      type="button"
                      role="tab"
                      aria-selected={edition === e}
                      onClick={() => setEdition(e)}
                      className={`rounded-full border px-4 py-2 text-sm transition-all duration-300 ${edition === e ? 'border-accent bg-crimson text-bone shadow-[0_0_24px_-6px_rgba(217,71,106,0.7)]' : 'border-bone/15 text-mist/75 hover:-translate-y-0.5 hover:border-accent/60 hover:text-bone'}`}
                    >
                      {e === 'all' ? 'All editions' : e} <span className="ml-1 text-xs opacity-60">{n}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <Track key={preview ? 'preview' : edition} photos={shown} label={edition === 'all' ? 'Previous editions' : edition} onOpen={setOpen} />
          </div>
        )}
        {preview && (
          <Link to="/previous-editions" className="btn-ghost mt-8 inline-flex">
            See previous editions <span aria-hidden>→</span>
          </Link>
        )}
      </div>
      <Lightbox photo={open} onClose={() => setOpen(null)} onStep={onStep} />
    </Reveal>
  )
}
