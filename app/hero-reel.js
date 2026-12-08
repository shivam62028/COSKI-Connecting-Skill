(() => {
  const reel = document.getElementById('skillReel');
  if (!reel) return;

  const skills = [
    { name: 'CHESS', icon: '♞', title: 'Think two moves ahead.', detail: 'One small idea. A stronger next game.', background: '#503e8d', foreground: '#efe6ff' },
    { name: 'UI DESIGN', icon: '◈', title: 'Make every pixel count.', detail: 'Use spacing to make busy screens breathe.', background: '#245c74', foreground: '#c6f1ef' },
    { name: 'CODING', icon: '{ }', title: 'Understand loops fast.', detail: 'A tiny pattern you can use in every project.', background: '#315b4f', foreground: '#d4f5c9' },
    { name: 'PUBLIC SPEAKING', icon: '◖', title: 'Pause. Then make your point.', detail: 'Give your best idea room to land.', background: '#9d493f', foreground: '#ffe3ce' },
    { name: 'PERSONAL FINANCE', icon: '₹', title: 'Start a simple budget.', detail: 'See where your money goes each week.', background: '#705029', foreground: '#ffecb8' },
    { name: 'PHOTOGRAPHY', icon: '◎', title: 'Find better light anywhere.', detail: 'A fresh way to frame your next shot.', background: '#375b88', foreground: '#d9e9ff' }
  ];

  const first = reel.querySelector('.preview-slide');
  const addSlide = (skill) => {
    const slide = first.cloneNode(true);
    slide.style.setProperty('--slide-bg', skill.background);
    slide.style.setProperty('--slide-fg', skill.foreground);
    slide.querySelector('.preview-skill').textContent = `SKILL SHORT · ${skill.name}`;
    slide.querySelector('.piece').textContent = skill.icon;
    slide.querySelector('.preview-copy strong').textContent = skill.title;
    slide.querySelector('.preview-copy small').textContent = skill.detail;
    reel.appendChild(slide);
  };

  skills.slice(1).forEach(addSlide);
  addSlide(skills[0]); // Duplicate the first card so the last upward scroll stays seamless.

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let timer;

  const move = () => {
    reel.style.transition = 'transform 700ms cubic-bezier(.25,.8,.25,1)';
    index += 1;
    reel.style.transform = `translateY(-${index * 100}%)`;
  };

  const stop = () => {
    window.clearInterval(timer);
    timer = undefined;
  };

  const start = () => {
    stop();
    if (!motionPreference.matches && !document.hidden) timer = window.setInterval(move, 3200);
  };

  reel.addEventListener('transitionend', (event) => {
    if (event.propertyName !== 'transform' || index !== skills.length) return;
    reel.style.transition = 'none';
    index = 0;
    reel.style.transform = 'translateY(0)';
    // Commit the reset before the next timed transition.
    void reel.offsetHeight;
  });

  document.addEventListener('visibilitychange', start);
  motionPreference.addEventListener('change', start);
  reel.closest('.lesson-preview').addEventListener('mouseenter', stop);
  reel.closest('.lesson-preview').addEventListener('mouseleave', start);
  start();
})();
