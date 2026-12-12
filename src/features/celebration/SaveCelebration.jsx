import { useEffect } from 'react'
import { LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'

export default function SaveCelebration({ kind, onComplete }) {
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    if (reducedMotion) { onComplete(); return }
    const timer = setTimeout(onComplete, 1400)
    return () => clearTimeout(timer)
  }, [reducedMotion, onComplete])

  if (reducedMotion) return null
  const emoji = kind === 'FEED' ? '🍼' : '💩'
  const burst = [[-125,-110],[-75,-145],[-25,-130],[30,-145],[85,-125],[135,-95],[150,-35],[135,35],[115,100],[65,125],[15,115],[-45,130],[-100,110],[-145,65],[-150,5],[-145,-60]]
  return <LazyMotion features={domAnimation}>
    <m.div className={`save-wipe ${kind === 'DIAPER' ? 'save-wipe-diaper' : 'save-wipe-feed'}`} aria-hidden="true"
      initial={{ x: '-101%' }} animate={{ x: ['-101%', '0%', '0%', '101%'] }}
      transition={{ duration: 1.4, times: [0, 0.35, 0.7, 1], ease: 'easeInOut' }}>
      <strong>{kind === 'FEED' ? 'Baby fed!' : 'Fresh diaper!'}</strong>
      {[emoji, emoji, emoji, emoji, '😊', '😊'].map ( (item, i) =>
        <m.span key={i} className={`save-wipe-emoji emoji-${i + 1}`}
          initial={{ opacity: 0, scale: 0.3, y: 18 }}
          animate={{ opacity: [0, 0, 1, 1, 0], scale: [0.3, 0.3, 1, 1, 0.85], y: [18, 18, 0, 0, -10] }}
          transition={{ duration: 1.4, times: [0, 0.2, 0.4, 0.72, 1] }}>{item}</m.span>)}
      <div className="save-confetti">
        {burst.map(([x, y], i) => <m.span key={i}
          className={`confetti-piece confetti-${i + 1}`}
          initial={{ opacity: 0, scale: 0.2 }}
          animate={{ opacity: [0, 0, 1, 1, 0], scale: [0.2, 0.2, 1, 1, 1], x: [0, 0, x, x, x], y: [0, 0, y, y, y], rotate: [0, 0, 180, 180, 220] }}
          transition={{ duration: 1.4, times: [0, 0.2, 0.5, 0.72, 1], ease: 'easeOut' }}>{kind === 'DIAPER' ? '💩' : '🍼'}</m.span>)}
      </div>
    </m.div>
  </LazyMotion>
}
