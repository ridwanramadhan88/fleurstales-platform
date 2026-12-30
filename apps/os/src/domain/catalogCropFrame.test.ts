import { describe, expect, it } from 'vitest'
import { cropFromFrame, getCropFrame, resizeCropFromCorner, zoomCrop } from './catalogCropFrame'

const source = { width: 1600, height: 900 }
const aspect = 4 / 5
const start = { zoom: 1, offsetX: 0, offsetY: 0 }

describe('catalog crop frame', () => {
  it('starts as the largest centred 4:5 frame', () => {
    expect(getCropFrame(source, aspect, start)).toEqual({ x: 440, y: 0, width: 720, height: 900 })
  })

  it('keeps a dragged frame inside the photo', () => {
    const frame = getCropFrame(source, aspect, cropFromFrame(source, aspect, { x: -500, y: 80, width: 720 }))
    expect(frame.x).toBeCloseTo(0)
    expect(frame.y).toBeCloseTo(0)
  })

  it('limits zoom to 3x', () => {
    expect(zoomCrop(source, aspect, start, 100).zoom).toBeCloseTo(3)
  })

  it('resizes from a corner with the opposite corner fixed', () => {
    const before = getCropFrame(source, aspect, start)
    const after = getCropFrame(source, aspect, resizeCropFromCorner(source, aspect, before, { x: 1, y: 1 }, { x: 800, y: 450 }))
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
    expect(after.width / after.height).toBeCloseTo(aspect)
    expect(after.width).toBeCloseTo(360)
  })
})
