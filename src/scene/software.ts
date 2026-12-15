import * as T from 'three'

// Reduced quality renderer for browsers without WebGL2. Use the same meshes,
// world transforms and camera as WebGL. Rasterize in inverse depth order.
export class SoftwareRenderer {
  private ctx: CanvasRenderingContext2D
  private w = 1
  private h = 1
  private depth = new Float32Array(1)
  private image: ImageData
  private vertices = new Float32Array(1)
  private rgba = new T.Color()
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.image = this.ctx.createImageData(1, 1)
  }
  setPixelRatio(_n: number) {}
  setSize(w: number, h: number, _css: boolean) {
    const k = Math.min(1.35, Math.sqrt(510000 / (w * h)))
    this.w = this.ctx.canvas.width = Math.round(w * k)
    this.h = this.ctx.canvas.height = Math.round(h * k)
    this.depth = new Float32Array(this.w * this.h)
    this.image = this.ctx.createImageData(this.w, this.h)
  }
  dispose() {}
  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    const w = this.w,
      h = this.h,
      depth = this.depth,
      buf = this.image.data,
      wire = !!scene.overrideMaterial
    const focal = 0.5 * h * camera.projectionMatrix.elements[5]
    const night = (0.39 - scene.environmentIntensity) / 0.34
    const v = new T.Matrix4(),
      center = new T.Vector3(),
      n = new T.Matrix3()
    buf.fill(0)
    depth.fill(0)
    const panes: T.Mesh[] = []
    const draw = (m: T.Mesh) => {
      const mat = m.material as T.MeshStandardMaterial
      if (!mat.visible || !mat.color || mat.map) return
      v.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld)
      n.getNormalMatrix(m.matrixWorld)
      const e = v.elements,
        b = n.elements
      if (m instanceof T.InstancedMesh) {
        if (wire) return
        const instances = m.instanceMatrix.array
        for (let i = 0; i < m.count; i += 2) {
          center.fromArray(instances, i * 16 + 12).applyMatrix4(v)
          if (center.z > -0.12) continue
          const q = -1 / center.z,
            x = Math.round(w / 2 + center.x * focal * q),
            y = Math.round(h / 2 - center.y * focal * q),
            size = Math.min(16, Math.ceil(focal * q * 0.027))
          if (x < 0 || x >= w || y < 0 || y >= h) continue
          m.getColorAt(i, this.rgba)
          this.rgba.convertLinearToSRGB()
          const k = 225 - night * 111
          for (let j = Math.max(0, y - size); j < Math.min(h, y + size); j++)
            for (let a = Math.max(0, x - size); a < Math.min(w, x + size); a++) {
              if ((a - x) ** 2 + 0.95 * (j - y) ** 2 > size * size) continue
              const s = j * w + a
              if (depth[s] > q) continue
              depth[s] = q
              buf[s * 4] = this.rgba.r * k
              buf[s * 4 + 1] = this.rgba.g * k
              buf[s * 4 + 2] = this.rgba.b * k
              buf[s * 4 + 3] = 255
            }
        }
        return
      }
      const g = m.geometry,
        positions = g.attributes.position.array,
        normals = g.attributes.normal?.array
      if (!normals) return
      const count = positions.length / 3,
        indices = g.index?.array
      if (this.vertices.length < count * 4) this.vertices = new Float32Array(count * 4)
      const verts = this.vertices
      for (let i = 0; i < count; i++) {
        const j = i * 3,
          k = i * 4,
          x = positions[j],
          y = positions[j + 1],
          z = positions[j + 2]
        const q = 1 / Math.max(0.055, -(e[2] * x + e[6] * y + e[10] * z + e[14]))
        verts[k] = w / 2 + focal * q * (e[0] * x + e[4] * y + e[8] * z + e[12])
        verts[k + 1] = h / 2 - focal * q * (e[1] * x + e[5] * y + e[9] * z + e[13])
        verts[k + 2] = q
        const nx = normals[j],
          ny = normals[j + 1],
          nz = normals[j + 2]
        const lx = b[0] * nx + b[3] * ny + b[6] * nz,
          ly = b[1] * nx + b[4] * ny + b[7] * nz,
          lz = b[2] * nx + b[5] * ny + b[8] * nz
        verts[k + 3] =
          0.81 +
          0.16 * ly -
          0.1 * lx +
          0.09 * lz +
          0.1 * Math.pow(Math.max(0, ly * 0.65 + lz * 0.75), 8)
      }
      const c = this.rgba.copy(mat.color).convertLinearToSRGB()
      const lit = mat instanceof T.MeshBasicMaterial,
        alpha = mat.transparent ? mat.opacity : 1
      const red = lit ? 255 : c.r * (264 - night * 167),
        green = lit ? 255 : c.g * (269 - night * 157),
        blue = lit ? 255 : c.b * (278 - night * 122)
      const len = indices ? indices.length : count
      for (let i = 0; i < len; i += 3) {
        const a = 4 * (indices ? indices[i] : i),
          d = 4 * (indices ? indices[i + 1] : i + 1),
          f = 4 * (indices ? indices[i + 2] : i + 2)
        const ax = verts[a],
          ay = verts[a + 1],
          bx = verts[d],
          by = verts[d + 1],
          cx = verts[f],
          cy = verts[f + 1]
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
          x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))
        const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
          y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
        if (x0 > x1 || y0 > y1) continue
        const az = verts[a + 2],
          bz = verts[d + 2],
          cz = verts[f + 2]
        if (Math.min(az, bz, cz) > 18) continue
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if (Math.abs(det) < 0.001) continue
        const ux = (by - cy) / det,
          uy = (cx - bx) / det,
          vx = (cy - ay) / det,
          vy = (ax - cx) / det
        const sa = verts[a + 3],
          sb = verts[d + 3],
          sc = verts[f + 3]
        for (let y = y0; y <= y1; y++) {
          let u = ux * (x0 - cx) + uy * (y - cy),
            t = vx * (x0 - cx) + vy * (y - cy)
          for (let x = x0; x <= x1; x++, u += ux, t += vx) {
            if (u < -0.00001 || t < -0.00001 || u + t > 1.00001) continue
            const s = y * w + x,
              z = cz + u * (az - cz) + t * (bz - cz),
              j = s * 4
            if (depth[s] >= z) continue
            if (wire) {
              if (Math.min(u, t, 1 - u - t) < 0.055) {
                buf[j] = 13
                buf[j + 1] = 116
                buf[j + 2] = 152
                buf[j + 3] = 164
              }
              continue
            }
            const intensity = lit ? 1 : sc + u * (sa - sc) + t * (sb - sc)
            if (alpha >= 0.995) {
              depth[s] = z
              buf[j] = red * intensity
              buf[j + 1] = green * intensity
              buf[j + 2] = blue * intensity
              buf[j + 3] = 255
            } else {
              const k = (buf[j + 3] / 255) * (1 - alpha),
                weight = alpha + k
              buf[j] = (red * intensity * alpha + k * buf[j]) / weight
              buf[j + 1] = (green * intensity * alpha + k * buf[j + 1]) / weight
              buf[j + 2] = (blue * intensity * alpha + k * buf[j + 2]) / weight
              buf[j + 3] = weight * 255
            }
          }
        }
      }
    }
    scene.traverseVisible((m) => {
      if (m instanceof T.Mesh) {
        if (m.material.transparent) panes.push(m)
        else draw(m)
      }
    })
    panes.forEach(draw)
    this.ctx.putImageData(this.image, 0, 0)
  }
}
