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
  return <LazyMotion features={domAnimation}>
    <m.div className="save-wipe" aria-hidden="true"
      initial={{ x: '-101%' }} animate={{ x: ['-101%', '0%', '0%', '101%'] }}
      transition={{ duration: 1.4, times: [0, 0.35, 0.7, 1], ease: 'easeInOut' }}>
      <strong>{kind === 'FEED' ? 'Baby fed!' : 'Fresh diaper!'}</strong>
      {[emoji, emoji, emoji, emoji, '😊', '😊'].map ( (item, i) =>
        <m.span key={i} className={`save-wipe-emoji emoji-${i + 1}`}
          initial={{ opacity: 0, scale: 0.3, y: 18 }}
          animate={{ opacity: [0, 0, 1, 1, 0], scale: [0.3, 0.3, 1, 1, 0.85], y: [18, 18, 0, 0, -10] }}
          transition={{ duration: 1.4, times: [0, 0.2, 0.4, 0.72, 1] }}>{item}</m.span>)}
    </m.div>
  </LazyMotion>
}
