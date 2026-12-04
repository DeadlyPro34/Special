import * as THREE from 'three';

/**
 * Accumulates world-space mesh triangles, points, and line segments
 * for synchronized 3-layer rendering (velvet botanical mesh + stipple points + fuzzy hair-lines).
 */
export class PointLineCollector {
  constructor() {
    // Mesh buffers (indexed triangles)
    this.mPos = [];
    this.mNorm = [];
    this.mCol = [];
    this.mSway = [];
    this.mIdx = [];

    // Point buffers
    this.pPos = [];
    this.pCol = [];
    this.pSize = [];
    this.pAlpha = [];
    this.pSway = [];

    // Line segment buffers
    this.lPos = [];
    this.lCol = [];
    this.lAlpha = [];
    this.lSway = [];
  }

  addMeshVertex(x, y, z, nx, ny, nz, r, g, b, sway = 0.0) {
    const idx = this.mPos.length / 3;
    this.mPos.push(x, y, z);
    this.mNorm.push(nx, ny, nz);
    this.mCol.push(r, g, b);
    this.mSway.push(sway);
    return idx;
  }

  addTriangle(a, b, c) {
    this.mIdx.push(a, b, c);
  }

  addQuad(a, b, c, d) {
    this.mIdx.push(a, b, c, a, c, d);
  }

  addPoint(x, y, z, r, g, b, size = 1.4, alpha = 0.95, sway = 0.0) {
    this.pPos.push(x, y, z);
    this.pCol.push(r, g, b);
    this.pSize.push(size);
    this.pAlpha.push(alpha);
    this.pSway.push(sway);
  }

  addLine(
    x1,
    y1,
    z1,
    x2,
    y2,
    z2,
    r1,
    g1,
    b1,
    a1,
    s1,
    r2 = r1,
    g2 = g1,
    b2 = b1,
    a2 = a1,
    s2 = s1
  ) {
    this.lPos.push(x1, y1, z1, x2, y2, z2);
    this.lCol.push(r1, g1, b1, r2, g2, b2);
    this.lAlpha.push(a1, a2);
    this.lSway.push(s1, s2);
  }

  buildMeshGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.mPos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.mNorm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.mCol, 3));
    geom.setAttribute('aSway', new THREE.Float32BufferAttribute(this.mSway, 1));
    geom.setIndex(this.mIdx);
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    return geom;
  }

  buildPointGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.pCol, 3));
    geom.setAttribute('aSize', new THREE.Float32BufferAttribute(this.pSize, 1));
    geom.setAttribute('aAlpha', new THREE.Float32BufferAttribute(this.pAlpha, 1));
    geom.setAttribute('aSway', new THREE.Float32BufferAttribute(this.pSway, 1));
    geom.computeBoundingSphere();
    return geom;
  }

  buildLineGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.lPos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.lCol, 3));
    geom.setAttribute('aAlpha', new THREE.Float32BufferAttribute(this.lAlpha, 1));
    geom.setAttribute('aSway', new THREE.Float32BufferAttribute(this.lSway, 1));
    geom.computeBoundingSphere();
    return geom;
  }
}
