/**
 * The launch screen (#intro in index.html, written by scripts/make-intro.py) stays up while the app
 * loads. Once the first frame of the app is ready, the brackets lock onto the point and the screen
 * fades away; then it is removed.
 */
export function playIntro() {
  const el = document.getElementById('intro');
  if (!el) return;
  const done = () => el.remove();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      document.documentElement.classList.add('intro-go');
      el.addEventListener('animationend', (e) => e.target === el && done());
      setTimeout(done, 1800); // in case the animation never runs (reduced motion off-screen, background tab)
    }),
  );
}
