'use client';

import { useScroll, useSpring, m as motion, LazyMotion, domAnimation } from 'framer-motion';

export default function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });

  return (
    <LazyMotion features={domAnimation}>
      <motion.div
        className="scroll-progress"
        style={{ scaleX, width: '100%' }}
      />
    </LazyMotion>
  );
}
