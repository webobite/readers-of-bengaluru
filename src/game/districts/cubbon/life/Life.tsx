'use client'

import { CubbonSigns } from './Signs'
import { CubbonTraffic } from './Traffic'

/** Road-name signs, place boards and moving traffic for Cubbon Park (drawn outside StaticMerge: they sit on the sloping ground themselves). */
export function CubbonLife() {
  return (
    <>
      <CubbonSigns />
      <CubbonTraffic />
    </>
  )
}
