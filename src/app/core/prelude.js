const T = THREE;
const $ = (s, r = document) => r.querySelector(s);
const TAU = Math.PI * 2;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lin = hex => new T.Color(hex).convertSRGBToLinear();

// Body region labels
const TORSO = 0, ARM = 1, LEG = 2, HEAD = 3, HAND = 4, FOOT = 5, NECK = 6;

