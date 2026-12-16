import { useEffect, useRef } from 'react'
import { useLiveQuery } from '../../components/useAsync'
import { translate as t } from '../../lib/i18n'
import { api, isDemoMode } from '../../services/api'
import { demoTools } from '../../services/api/demoBackend'
import { useMyStatus } from '../status/StatusProvider'
import { CAT_WIDTH, SCALE, SCENE_HEIGHT, SCENE_WIDTH, drawCat, drawFood, drawScene, eatingSpot, sceneLevel } from './pixelArt'

const MAX_GROWTH = 30 // 完成 30 筆代買後停在最大
const WALK_MARGIN = 8
const EATING_TICKS = 8 // 低頭、抬頭交替，約吃 4 口

export function PetStage({ compact = false }) {
  const { status } = useMyStatus()
  const { data: earned } = useLiveQuery(() => api.getHeartsEarned())
  const canvasRef = useRef(null)
  const catRef = useRef({ x: 62, direction: -1, tick: 0, hop: 0, eating: 0 })
  const drawRef = useRef(() => {})

  const wallet = status?.wallet
  const ready = Boolean(wallet) && earned !== undefined
  // 預扣中的愛心仍算持有，交易完成才讓佈景降級
  const level = ready ? sceneLevel(wallet.available + wallet.held) : 0
  // 只增不減：累計賺到的愛心（每顆代表 3 筆代買）加上目前進度
  const deliveries = ready ? earned * 3 + (wallet.helper_progress ?? 0) : 0

  useEffect(() => {
    if (!ready) return undefined
    const ctx = canvasRef.current.getContext('2d')
    const unit = SCALE * (1 + Math.min(deliveries, MAX_GROWTH) / MAX_GROWTH)
    const maxX = SCENE_WIDTH - WALK_MARGIN - (CAT_WIDTH * unit) / SCALE
    const eatX = eatingSpot(unit)
    const draw = () => {
      const cat = catRef.current
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
      drawScene(ctx, level)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      drawCat(ctx, { x: Math.min(cat.x, maxX) * SCALE, unit, flip: cat.direction < 0, step: !cat.eating && cat.tick % 2 === 1, hop: cat.hop, eating: cat.eating ? (cat.eating % 2 === 0 ? 'down' : 'up') : null })
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
      drawFood(ctx, level)
    }
    drawRef.current = draw
    draw()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = setInterval(() => {
      const cat = catRef.current
      cat.hop = Math.max(0, cat.hop - 4)
      if (cat.eating) {
        cat.eating -= 1
      } else {
        // 每 14 拍走 10 拍、停 4 拍
        if (cat.tick % 14 < 10) {
          const from = Math.min(cat.x, maxX)
          cat.x = from + cat.direction * 3
          // 走過食物時停下來吃幾口
          if ((from - eatX) * (cat.x - eatX) < 0 || cat.x === eatX) {
            cat.x = eatX
            cat.eating = EATING_TICKS
          }
          if (cat.x >= maxX) cat.direction = -1
          if (cat.x <= WALK_MARGIN) cat.direction = 1
        }
        cat.tick += 1
      }
      draw()
    }, 350)
    return () => clearInterval(timer)
  }, [ready, level, deliveries])

  function jump() {
    catRef.current.hop = 8
    drawRef.current()
    setTimeout(() => { catRef.current.hop = 0; drawRef.current() }, 300)
  }

  return (
    <div className={compact ? 'pet-stage pet-stage--compact' : 'pet-stage'}>
      <button type="button" className="pet-stage__screen" onClick={jump} aria-label={t('你的寵物貓，點一下會跳')}>
        <canvas ref={canvasRef} width={SCENE_WIDTH * SCALE} height={SCENE_HEIGHT * SCALE} />
      </button>
      {isDemoMode && ready && (
        <details className="demo-tools pet-stage__demo">
          <summary>{t('Demo：調整寵物')}</summary>
          <p className="small">{t('目前 {hearts} 顆愛心、完成 {count} 筆代買', { hearts: wallet.available + wallet.held, count: deliveries })}</p>
          <div className="button-row button-row--start">
            <button type="button" className="button button--secondary" onClick={() => demoTools.adjustHearts(-1)}>{t('愛心 −1')}</button>
            <button type="button" className="button button--secondary" onClick={() => demoTools.adjustHearts(1)}>{t('愛心 +1')}</button>
            <button type="button" className="button button--secondary" onClick={() => demoTools.addDeliveries(1)}>{t('代買 +1 筆')}</button>
            <button type="button" className="button button--secondary" onClick={() => demoTools.addDeliveries(10)}>{t('代買 +10 筆')}</button>
          </div>
        </details>
      )}
    </div>
  )
}
