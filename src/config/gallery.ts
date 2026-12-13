/**
 * PREVIOUS EDITIONS — photographs from earlier Epsilon events.
 *
 * At most MAX_PHOTOS photographs are shown (extra entries are ignored);
 * the homepage preview shows PREVIEW_COUNT photos, taken in turn from each edition.
 * To add one: put the file in  public/gallery/  (e.g. public/gallery/opening.jpg)
 * and add an entry below:
 *   src:     'gallery/opening.jpg'
 *   alt:     a short description for screen readers (required)
 *   caption: optional text shown under the photo
 *   edition: optional — ONLY if you know which edition it is from, e.g. 'Epsilon VI'.
 *            It is shown above the caption; photos without one show the caption only.
 *   width, height: optional — the photo's size in pixels; reserves its space while it loads.
 *
 * If this list is ever emptied, the homepage hides the gallery preview and the
 * Previous Editions page says the photos are coming soon — no stand-in or
 * stock images are used.
 */
export interface GalleryPhoto {
  src: string
  /** pixel size of the file, so the space is reserved before the photo loads */
  width?: number
  height?: number
  alt: string
  caption?: string
  edition?: string
}

export const MAX_PHOTOS = 30
/** How many photos the homepage preview shows (the full page shows all). */
export const PREVIEW_COUNT = 8

// Edition names are taken from the watermark / signage visible in each photo.
const VI = 'Epsilon VI'
const V = 'Epsilon V'
const IV = 'Epsilon IV'

const PHOTOS: GalleryPhoto[] = [
  // Epsilon VI
  { src: 'gallery/e6-stage.webp', width: 675, height: 450, alt: 'A speaker at a podium beside a large Epsilon VI "Ignite the Unknown" screen', caption: 'On the Epsilon VI stage', edition: VI },
  { src: 'gallery/e6-robot-arena.webp', width: 671, height: 446, alt: 'A crowd of students around a netted robot arena on an outdoor court', caption: 'Crowd around the robot arena', edition: VI },
  { src: 'gallery/e6-robot-armour.webp', width: 668, height: 449, alt: 'A robot car armoured with cardboard panels, sticks and a tyre, held up by a participant', caption: 'A battle-ready robot', edition: VI },
  { src: 'gallery/e6-trophies.webp', width: 660, height: 438, alt: 'Colourful Epsilon VI trophies marked Module Winner and Module Runner Up', caption: 'Module winner and runner-up trophies', edition: VI },
  { src: 'gallery/e6-audience.webp', width: 1064, height: 707, alt: 'A seated audience under colourful bunting in an open courtyard', caption: 'A full courtyard', edition: VI },
  { src: 'gallery/e6-teams-at-work.webp', width: 1071, height: 712, alt: 'Students working with laptops and equipment at a workbench', caption: 'Teams at work', edition: VI },
  { src: 'gallery/e6-robot-track.webp', width: 996, height: 663, alt: 'A small robot car driving along a raised track', caption: 'Robot car on the track', edition: VI },
  { src: 'gallery/e6-building-court.webp', width: 1017, height: 674, alt: 'A participant working on a laptop and circuit kit on a blue court', caption: 'Building on the court', edition: VI },
  { src: 'gallery/e6-red-room.webp', width: 1088, height: 724, alt: 'People in a dark room lit in deep red', caption: 'The red room', edition: VI },
  { src: 'gallery/e6-fence-letters.webp', width: 1071, height: 712, alt: 'Large purple Epsilon letters fixed to a court fence', caption: 'Epsilon on the fence', edition: VI },
  // Epsilon V
  { src: 'gallery/stage-opening.webp', width: 895, height: 590, alt: 'Sparkler fountains in front of the Epsilon V stage backdrop', caption: 'Opening on the main stage', edition: V },
  { src: 'gallery/epsilon-sign.webp', width: 1027, height: 685, alt: 'Students on a balcony behind large pink Epsilon V letters, with model planets hanging below', caption: 'The Epsilon V sign and hanging planets', edition: V },
  { src: 'gallery/robot-football.webp', width: 770, height: 508, alt: 'Two small robot cars on an Epsilon V branded robot football pitch', caption: 'Robot football', edition: V },
  { src: 'gallery/trophies.webp', width: 892, height: 584, alt: 'Rows of colourful Epsilon trophies marked Winner and Runner-up', caption: 'Winner and runner-up trophies', edition: V },
  { src: 'gallery/team-hoodies.webp', width: 1193, height: 790, alt: 'Two people from behind wearing purple Epsilon V hoodies', caption: 'Epsilon V hoodies', edition: V },
  // Epsilon IV
  { src: 'gallery/e4-sign.webp', width: 1023, height: 638, alt: 'Large purple Epsilon IV letters on a building balcony', caption: 'The Epsilon IV sign', edition: IV },
  { src: 'gallery/e4-court-aerial.webp', width: 1046, height: 733, alt: 'Aerial view of teams working in groups across a sports court', caption: 'Teams on the court, from above', edition: IV },
  { src: 'gallery/e4-aerial-track.webp', width: 1024, height: 717, alt: 'Aerial view of a robot obstacle track laid out on green turf', caption: 'The robot track from above', edition: IV },
  { src: 'gallery/e4-chemistry.webp', width: 1063, height: 744, alt: 'A hand pouring yellow liquid from a beaker into another beaker on a stand', caption: 'A chemistry challenge', edition: IV },
  { src: 'gallery/e4-robot-car.webp', width: 1027, height: 719, alt: 'A small yellow-wheeled robot car on a black track', caption: 'Robot car on the track', edition: IV },
  { src: 'gallery/e4-string-build.webp', width: 1050, height: 746, alt: 'A wooden structure held together with string', caption: 'A string-and-wood build', edition: IV },
  { src: 'gallery/e4-workshop.webp', width: 1018, height: 713, alt: 'Participants working at benches in a workshop with shelves of equipment', caption: 'The workshop', edition: IV },
  { src: 'gallery/e4-power-tools.webp', width: 966, height: 674, alt: 'Participants cutting and drilling on a wooden workbench with power tools', caption: 'Building with power tools', edition: IV },
  { src: 'gallery/e4-turf-aerial.webp', width: 822, height: 576, alt: 'Aerial view of students sitting in groups on artificial turf', caption: 'Teams on the turf, from above', edition: IV },
  { src: 'gallery/e4-costume.webp', width: 1032, height: 722, alt: 'A participant in a face shield and costume holding a toy water gun', caption: 'Costumed fun', edition: IV },
  // Edition not visible in this photo — add `edition` once confirmed.
  { src: 'gallery/race-car.webp', width: 1191, height: 800, alt: 'A red and black student-built race car on display behind rope barriers', caption: 'Race car on display' },
]

export const GALLERY: GalleryPhoto[] = PHOTOS.filter((p) => p.src.trim() && p.alt.trim()).slice(0, MAX_PHOTOS)

/** Photos grouped by edition, in the order they first appear. */
export function editionGroups(photos: GalleryPhoto[] = GALLERY): { edition: string | null; photos: GalleryPhoto[] }[] {
  const groups: { edition: string | null; photos: GalleryPhoto[] }[] = []
  for (const p of photos) {
    const key = p.edition?.trim() || null
    let g = groups.find((x) => x.edition === key)
    if (!g) groups.push((g = { edition: key, photos: [] }))
    g.photos.push(p)
  }
  return groups
}
