/**
 * The one continuous scene of the hundred-households story.
 *
 * A hundred pegs in ten rows of ten, poorest row at the front, each standing on
 * its stack of coins. The view tells the scene what to show (where coins sit,
 * where the camera looks); the scene moves there and stops drawing when still.
 *
 * It knows nothing about money. Numbers live in storyData.ts, words in beats.ts.
 */
import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Euler,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three"
import type { Placement } from "./assign"

const COLS = 10
const GAP_X = 1.36
const GAP_Z = 1.62
const COIN_R = 0.52
/** Height one coin adds to a stack. */
export const COIN_H = 0.16
const FOV = 30
/** How far a household outside the focus fades towards the paper. */
const FADE = 0.8

/** Where the camera looks and how much it must fit in the free part of the screen. */
export interface Shot {
  /** Centre of interest: household column 0 to 9, row 0 to 9, height in coins. */
  at: [col: number, row: number, coins: number]
  /** Half width and half height to keep in view, in scene units. */
  fit: [halfWidth: number, halfHeight: number]
  /** Degrees around the block, 0 = from the front row, positive = from the right. */
  turn: number
  /** Degrees above the ground. */
  tilt: number
  /** Push the block sideways, as a share of the free half-width. 0 or left out: centred. */
  aside?: number
}

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export interface SceneTheme {
  dark: boolean
  /** CSS colour of the page behind the scene. */
  paper: string
}

const CUBIC = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const OUT = (t: number) => 1 - (1 - t) ** 3

/** Deterministic noise, so the scene looks the same every time. */
function noise(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

function seatX(household: number) {
  return ((household % COLS) - (COLS - 1) / 2) * GAP_X
}
function seatZ(household: number) {
  return ((COLS - 1) / 2 - Math.floor(household / COLS)) * GAP_Z
}

/** Colours of the four kinds of wealth, plus the plain coin. The legend in the view repeats them in CSS. */
export const COIN_COLOURS = {
  plain: "#c99a3f",
  parts: ["#2f7467", "#3b5f8a", "#d9a63a", "#a3978a"],
} as const

export class StoryScene {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 900)
  private readonly coins: InstancedMesh
  private readonly pegs: InstancedMesh
  private readonly sun = new DirectionalLight(0xffffff, 2.6)
  private readonly slab: Mesh<BoxGeometry, MeshStandardMaterial>
  private readonly shadowPlane: Mesh<PlaneGeometry, ShadowMaterial>

  private readonly n: number
  private readonly pos: Float32Array
  private readonly from: Float32Array
  private readonly to: Float32Array
  private readonly start: Float64Array
  private readonly span: Float32Array
  private readonly colour: Float32Array
  private readonly colourTo: Float32Array
  private readonly stack = new Float32Array(100)
  private readonly stackTo = new Float32Array(100)
  private pegShow = 0
  private pegShowTo = 0
  private you: number | null = null
  /** 1 = full colour, 0 = faded back towards the paper. Per household. */
  private readonly lit = new Float32Array(100).fill(1)
  private readonly litTo = new Float32Array(100).fill(1)
  private readonly seat: Int16Array
  private readonly paper = new Color("#f4efe6")
  private readonly pegPlain = new Color("#24211d")
  private readonly pegYou = new Color("#c8161d")

  private shot: Shot | null = null
  private camPos = new Vector3()
  private camAt = new Vector3()
  private camPosFrom = new Vector3()
  private camAtFrom = new Vector3()
  private camPosTo = new Vector3()
  private camAtTo = new Vector3()
  private camStart = 0
  private camSpan = 0
  private camEase = CUBIC

  private size = new Vector2(1, 1)
  private rect: Rect = { left: 0, top: 0, width: 1, height: 1 }
  /** Offset that puts the picture's centre in the free area; moves with the camera. */
  private readonly shift = new Vector2()
  private readonly shiftFrom = new Vector2()
  private readonly shiftTo = new Vector2()
  private raf = 0
  private dirty = true
  private last = 0
  private paused = false
  /** Called after every drawn frame, for labels that follow the scene. */
  onFrame: (() => void) | null = null
  /** With reduced motion every change is a cut. */
  still = false

  constructor(canvas: HTMLCanvasElement, components: ArrayLike<number>) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap

    const n = (this.n = components.length)
    this.pos = new Float32Array(n * 3)
    this.from = new Float32Array(n * 3)
    this.to = new Float32Array(n * 3)
    this.start = new Float64Array(n)
    this.span = new Float32Array(n)
    this.colour = new Float32Array(n * 3)
    this.colourTo = new Float32Array(n * 3)
    this.parts = components
    this.seat = new Int16Array(n)

    const coin = new CylinderGeometry(COIN_R, COIN_R, COIN_H * 0.84, 28, 1)
    this.coins = new InstancedMesh(
      coin,
      new MeshStandardMaterial({ roughness: 0.52, metalness: 0.08 }),
      n,
    )
    this.coins.instanceMatrix.setUsage(DynamicDrawUsage)
    this.coins.castShadow = this.coins.receiveShadow = true
    this.coins.frustumCulled = false

    this.pegs = new InstancedMesh(
      pegGeometry(),
      new MeshStandardMaterial({ roughness: 0.62, metalness: 0 }),
      100,
    )
    this.pegs.instanceMatrix.setUsage(DynamicDrawUsage)
    this.pegs.castShadow = this.pegs.receiveShadow = true
    this.pegs.frustumCulled = false

    this.slab = new Mesh(
      new BoxGeometry(COLS * GAP_X + 0.9, 0.5, COLS * GAP_Z + 0.7),
      new MeshStandardMaterial({ roughness: 0.95 }),
    )
    this.slab.position.y = -0.25 - COIN_H * 0.08
    this.slab.receiveShadow = true
    this.shadowPlane = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ opacity: 0.16 }))
    this.shadowPlane.rotation.x = -Math.PI / 2
    this.shadowPlane.position.y = -0.52
    this.shadowPlane.receiveShadow = true

    this.sun.position.set(-16, 30, 18)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.radius = 5
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.03
    const s = this.sun.shadow.camera
    s.left = s.bottom = -19
    s.right = s.top = 19
    s.near = 1
    s.far = 90
    this.scene.add(
      this.coins,
      this.pegs,
      this.slab,
      this.shadowPlane,
      this.sun,
      this.sun.target,
      new HemisphereLight(0xffffff, 0xd9c9ae, 1.5),
      new AmbientLight(0xffffff, 0.35),
    )

    // Coins wait above the block, ready to fall in.
    for (let i = 0; i < n; i++) {
      this.pos[i * 3] = seatX(i % 100) + (noise(i, 1) - 0.5) * 3
      this.pos[i * 3 + 1] = 34 + noise(i, 2) * 30
      this.pos[i * 3 + 2] = seatZ(i % 100) + (noise(i, 3) - 0.5) * 3
    }
    this.from.set(this.pos)
    this.to.set(this.pos)
    this.setColours(false, true)
  }

  private readonly parts: ArrayLike<number>

  setTheme(theme: SceneTheme) {
    const paper = this.paper.set(theme.paper)
    this.pegPlain.set(theme.dark ? "#d9d3c7" : "#24211d")
    this.pegYou.set(theme.dark ? "#ef4444" : "#c8161d")
    // Clear: the page shows through, so the scene has no edge of its own.
    this.renderer.setClearColor(paper, 0)
    const slab = paper.clone()
    if (theme.dark) slab.offsetHSL(0, 0, 0.05)
    else slab.offsetHSL(0, 0.02, 0.015)
    this.slab.material.color.copy(slab)
    this.shadowPlane.material.opacity = theme.dark ? 0.5 : 0.17
    this.wake()
  }

  /** `free` is the part of the canvas that text does not cover. */
  resize(width: number, height: number, free: Rect, pixelRatio: number) {
    this.size.set(width, height)
    this.rect = free
    this.renderer.setPixelRatio(Math.min(2, pixelRatio))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    if (this.shot) this.aim(this.shot, 0)
    this.wake()
  }

  /** Move every coin to its place. `rain` drops them in from above. */
  setCoins(place: Placement, mode: "move" | "rain" = "move") {
    const now = performance.now()
    const cut = this.still
    const counts = new Array<number>(100).fill(0)
    for (let i = 0; i < this.n; i++) {
      const h = (this.seat[i] = place.household[i])
      counts[h]++
      const j = i * 3
      const x = seatX(h) + (noise(i, 4) - 0.5) * 0.07
      const y = (place.level[i] + 0.5) * COIN_H
      const z = seatZ(h) + (noise(i, 5) - 0.5) * 0.07
      const moved =
        Math.abs(this.to[j] - x) + Math.abs(this.to[j + 1] - y) + Math.abs(this.to[j + 2] - z)
      if (moved < 1e-4 && !cut) continue
      this.from[j] = this.pos[j]
      this.from[j + 1] = this.pos[j + 1]
      this.from[j + 2] = this.pos[j + 2]
      this.to[j] = x
      this.to[j + 1] = y
      this.to[j + 2] = z
      const far = Math.hypot(this.from[j] - x, this.from[j + 2] - z)
      if (cut) {
        this.start[i] = now
        this.span[i] = 0
      } else if (mode === "rain") {
        this.start[i] = now + place.level[i] * 95 + noise(i, 6) * 260
        this.span[i] = 620 + noise(i, 7) * 180
      } else {
        this.start[i] = now + (far > 0.2 ? 60 + noise(i, 6) * 900 + place.level[i] * 2 : 0)
        this.span[i] = far > 0.2 ? 900 + far * 28 : 260
      }
    }
    for (let h = 0; h < 100; h++) this.stackTo[h] = counts[h] * COIN_H
    if (cut) this.stack.set(this.stackTo)
    this.wake()
  }

  /** Colour coins by what they are made of, or all the same. */
  setColours(byPart: boolean, cut = false) {
    const c = new Color()
    for (let i = 0; i < this.n; i++) {
      c.set(byPart ? COIN_COLOURS.parts[this.parts[i]] : COIN_COLOURS.plain)
      // A little variation keeps a stack from reading as one solid column.
      c.offsetHSL(0, 0, (noise(i, 8) - 0.5) * 0.06)
      c.toArray(this.colourTo, i * 3)
    }
    if (cut || this.still) this.colour.set(this.colourTo)
    this.wake()
  }

  setPegs(show: boolean) {
    this.pegShowTo = show ? 1 : 0
    if (this.still) this.pegShow = this.pegShowTo
    this.wake()
  }

  /** Mark one household as the reader's. */
  setYou(household: number | null) {
    if (household === this.you) return
    this.you = household
    this.wake()
  }

  /** Keep these households in full colour and fade the rest. Null lights everyone. */
  setFocus(households: readonly number[] | null) {
    this.litTo.fill(households ? 0 : 1)
    households?.forEach((h) => (this.litTo[h] = 1))
    if (this.still) this.lit.set(this.litTo)
    this.wake()
  }

  setShot(shot: Shot, free: Rect, seconds = 1.6) {
    this.shot = shot
    this.rect = free
    this.aim(shot, this.still ? 0 : seconds * 1000)
    this.wake()
  }

  /**
   * Screen position of a point above a household, in CSS pixels, or null when it
   * is behind the camera. `coins` is the height; leave it out for the peg's head.
   */
  project(household: number, coins?: number): { x: number; y: number } | null {
    const y = coins === undefined ? this.stack[household] + 1.25 : coins * COIN_H
    return this.projectPoint(seatX(household), y, seatZ(household))
  }

  projectPoint(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new Vector3(x, y, z).project(this.camera)
    if (v.z > 1) return null
    return { x: ((v.x + 1) / 2) * this.size.x, y: ((1 - v.y) / 2) * this.size.y }
  }

  /** Stop drawing while the scene is off screen. */
  setPaused(paused: boolean) {
    this.paused = paused
    if (!paused) this.wake()
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.onFrame = null
    this.coins.geometry.dispose()
    ;(this.coins.material as MeshStandardMaterial).dispose()
    this.pegs.geometry.dispose()
    ;(this.pegs.material as MeshStandardMaterial).dispose()
    this.slab.geometry.dispose()
    this.slab.material.dispose()
    this.shadowPlane.geometry.dispose()
    this.shadowPlane.material.dispose()
    this.coins.dispose()
    this.pegs.dispose()
    this.sun.dispose() // and its shadow map
    this.renderer.dispose()
  }

  // ---------------------------------------------------------------- internals

  /** Turn a shot into a camera position for the current screen shape. */
  private aim(shot: Shot, ms: number) {
    const [col, row, coins] = shot.at
    const at = new Vector3(
      (col - (COLS - 1) / 2) * GAP_X,
      coins * COIN_H,
      ((COLS - 1) / 2 - row) * GAP_Z,
    )
    const half = Math.tan((FOV * Math.PI) / 360)
    const perPx = half / (this.size.y / 2)
    const dist = Math.max(
      shot.fit[1] / (perPx * (this.rect.height / 2)),
      shot.fit[0] / (perPx * (this.rect.width / 2)),
    )
    const turn = (shot.turn * Math.PI) / 180
    const tilt = (shot.tilt * Math.PI) / 180
    const away = new Vector3(
      Math.sin(turn) * Math.cos(tilt),
      Math.sin(tilt),
      Math.cos(turn) * Math.cos(tilt),
    )
    const posTo = at.clone().addScaledVector(away, dist)
    const shiftTo = new Vector2(
      this.size.x / 2 - (this.rect.left + (this.rect.width / 2) * (1 + (shot.aside ?? 0))),
      this.size.y / 2 - (this.rect.top + this.rect.height / 2),
    )
    // The same picture asked for again (every scrolled year does): let the move run on.
    if (
      ms &&
      this.camAtTo.distanceToSquared(at) < 1e-6 &&
      this.camPosTo.distanceToSquared(posTo) < 1e-6 &&
      this.shiftTo.distanceToSquared(shiftTo) < 1e-2
    )
      return
    // A new target during a move carries on at speed instead of easing in again.
    const moving = this.camSpan > 0 && performance.now() - this.camStart < this.camSpan
    this.camEase = moving ? OUT : CUBIC
    this.camAtFrom.copy(this.camAt)
    this.camPosFrom.copy(this.camPos)
    this.camAtTo.copy(at)
    this.camPosTo.copy(posTo)
    this.shiftFrom.copy(this.shift)
    this.shiftTo.copy(shiftTo)
    this.camStart = performance.now()
    this.camSpan = this.camPos.lengthSq() === 0 ? 0 : ms
  }

  private wake() {
    this.dirty = true
    if (!this.raf && !this.paused) this.raf = requestAnimationFrame(this.frame)
  }

  private readonly m = new Matrix4()
  private readonly q = new Quaternion()
  private readonly e = new Euler()
  private readonly v = new Vector3()
  private readonly s = new Vector3(1, 1, 1)
  private readonly c = new Color()

  private readonly frame = (now: number) => {
    this.raf = 0
    if (this.paused) return
    // Shared with performance.now() used by the setters; rAF time can lag it.
    now = Math.max(now, performance.now())
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016)
    this.last = now
    let busy = false

    const ct = this.camSpan ? Math.min(1, (now - this.camStart) / this.camSpan) : 1
    const ce = this.camEase(ct)
    this.camAt.lerpVectors(this.camAtFrom, this.camAtTo, ce)
    this.camPos.lerpVectors(this.camPosFrom, this.camPosTo, ce)
    this.shift.lerpVectors(this.shiftFrom, this.shiftTo, ce)
    this.camera.setViewOffset(
      this.size.x,
      this.size.y,
      this.shift.x,
      this.shift.y,
      this.size.x,
      this.size.y,
    )
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camAt)
    if (ct < 1) busy = true

    const litStep = this.still ? 1 : 1 - Math.exp(-dt * 4)
    for (let h = 0; h < 100; h++) {
      const d = this.litTo[h] - this.lit[h]
      if (Math.abs(d) > 0.004) {
        this.lit[h] += d * litStep
        busy = true
      } else this.lit[h] = this.litTo[h]
    }

    const colourStep = this.still ? 1 : 1 - Math.exp(-dt * 5)
    let colourMoving = false
    for (let i = 0; i < this.n; i++) {
      const j = i * 3
      const span = this.span[i]
      const raw = span ? (now - this.start[i]) / span : 1
      const t = Math.min(1, Math.max(0, raw))
      if (raw < 1) busy = true
      const e = CUBIC(t)
      const fx = this.from[j]
      const fy = this.from[j + 1]
      const fz = this.from[j + 2]
      const x = fx + (this.to[j] - fx) * e
      const z = fz + (this.to[j + 2] - fz) * e
      const far = Math.hypot(this.to[j] - fx, this.to[j + 2] - fz)
      const falling = fy > 30
      const lift = falling || far < 0.2 ? 0 : Math.sin(Math.PI * t) * (2.2 + far * 0.32)
      const y = fy + (this.to[j + 1] - fy) * (falling ? t * t : e) + lift
      this.pos[j] = x
      this.pos[j + 1] = y
      this.pos[j + 2] = z
      const spin =
        lift || (falling && t < 1) ? Math.sin(Math.PI * t) * (0.6 + noise(i, 9) * 1.6) : 0
      this.e.set(spin, noise(i, 10) * 6.28, spin * 0.6)
      this.q.setFromEuler(this.e)
      this.m.compose(this.v.set(x, y, z), this.q, this.s.set(1, 1, 1))
      this.coins.setMatrixAt(i, this.m)

      for (let k = 0; k < 3; k++) {
        const d = this.colourTo[j + k] - this.colour[j + k]
        if (Math.abs(d) > 0.002) {
          this.colour[j + k] += d * colourStep
          colourMoving = true
        }
      }
      this.c.fromArray(this.colour, j).lerp(this.paper, (1 - this.lit[this.seat[i]]) * FADE)
      this.coins.setColorAt(i, this.c)
    }
    if (colourMoving) busy = true
    this.coins.instanceMatrix.needsUpdate = true
    if (this.coins.instanceColor) this.coins.instanceColor.needsUpdate = true

    const pegStep = this.still ? 1 : 1 - Math.exp(-dt * 3.2)
    const show = this.pegShowTo - this.pegShow
    if (Math.abs(show) > 0.002) {
      this.pegShow += Math.sign(show) * Math.min(Math.abs(show), dt / 1.1)
      busy = true
    } else this.pegShow = this.pegShowTo
    for (let h = 0; h < 100; h++) {
      const d = this.stackTo[h] - this.stack[h]
      if (Math.abs(d) > 0.004) {
        this.stack[h] += d * pegStep
        busy = true
      } else this.stack[h] = this.stackTo[h]
      // Pegs drop in one after another, front row first.
      const p = OUT(Math.min(1, Math.max(0, this.pegShow * 1.8 - (h / 100) * 0.8)))
      const grow = h === this.you ? 1.18 : 1
      this.m.compose(
        this.v.set(seatX(h), this.stack[h] + (1 - p) * 9, seatZ(h)),
        this.q.identity(),
        this.s.setScalar(p === 0 ? 0.0001 : grow),
      )
      this.pegs.setMatrixAt(h, this.m)
      const mine = h === this.you
      this.c.copy(mine ? this.pegYou : this.pegPlain)
      if (!mine) this.c.lerp(this.paper, (1 - this.lit[h]) * FADE)
      this.pegs.setColorAt(h, this.c)
    }
    this.pegs.instanceMatrix.needsUpdate = true
    if (this.pegs.instanceColor) this.pegs.instanceColor.needsUpdate = true

    this.renderer.render(this.scene, this.camera)
    this.onFrame?.()
    this.dirty = false
    if (busy || this.dirty) this.raf = requestAnimationFrame(this.frame)
  }
}

/** A plain wooden peg figure: body, neck, head. */
function pegGeometry(): LatheGeometry {
  const p: Vector2[] = [new Vector2(0, 0), new Vector2(0.3, 0), new Vector2(0.315, 0.03)]
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    p.push(new Vector2(0.31 - 0.17 * t ** 1.6, 0.08 + t * 0.52))
  }
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + 0.55 + (i / 10) * (Math.PI - 0.55)
    p.push(new Vector2(Math.max(0, Math.cos(a) * 0.225), 0.82 + Math.sin(a) * 0.225))
  }
  return new LatheGeometry(p, 18)
}
