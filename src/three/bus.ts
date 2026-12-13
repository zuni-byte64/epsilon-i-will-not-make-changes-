/**
 * Tiny shared state between the DOM and the 3D scene, without React re-renders.
 * The page writes here; the scene reads it every frame.
 */
export const sceneBus = {
  /** -1 = none, otherwise index of hovered module (0..6). */
  focus: -1,
  /** Camera viewpoint for the current page (index into VIEWS in Scene.tsx). */
  view: 0,
  /** Normalised pointer, -1..1 */
  pointer: { x: 0, y: 0 },
  perturbListeners: new Set<(x: number, y: number) => void>(),
  perturb(x = 0, y = 0) {
    this.perturbListeners.forEach((fn) => fn(x, y))
  },
}
