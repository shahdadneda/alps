import * as T from 'three'

// One submission for a group of independently moving pieces. Keep the rigs
// and their children (e.g. steam attached to a mug) in the regular hierarchy.
// Three falls back to one draw per part without WEBGL_multi_draw.
export class PoseBatch extends T.BatchedMesh {
  private pose = new T.Matrix4()
  private pieces: { root: T.Group; joint: T.Mesh; id: number }[] = []
  constructor(parent: T.Group, rigs: T.Group[], material: T.Material, exclude?: T.Mesh) {
    const parts = rigs.flatMap((root) =>
      root.children
        .filter(
          (joint): joint is T.Mesh =>
            joint instanceof T.Mesh && joint.material === material && joint !== exclude,
        )
        .map((joint) => ({ root, joint })),
    )
    super(
      parts.length,
      parts.reduce((total, { joint }) => total + joint.geometry.getAttribute('position').count, 0),
      0,
      material,
    )
    this.frustumCulled = false
    this.sortObjects = false
    this.layers.enable(1)
    for (const { root, joint } of parts) {
      const id = this.addInstance(this.addGeometry(joint.geometry))
      this.pieces.push({ root, joint, id })
      joint.layers.disableAll()
      joint.matrixAutoUpdate = false
    }
    parent.add(this)
    this.sync()
  }
  sync() {
    let previous: T.Group | undefined
    for (const { root, joint, id } of this.pieces) {
      const visible = root.visible && joint.visible
      this.setVisibleAt(id, visible)
      if (!visible) continue
      joint.updateMatrix()
      if (root === this.parent) this.setMatrixAt(id, joint.matrix)
      else {
        if (root !== previous) root.updateMatrix()
        this.setMatrixAt(id, this.pose.multiplyMatrices(root.matrix, joint.matrix))
        previous = root
      }
    }
  }
}
