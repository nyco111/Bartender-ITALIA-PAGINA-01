(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reader = document.querySelector('.guide-reader');
  const photo = reader.querySelector('img');
  const [close, prev, next] = reader.querySelectorAll('button');
  let page = 0, images = [], touchX;

  function read(index) {
    if (index < 0 || index >= images.length) return;
    page = index;
    photo.src = images[page];
    photo.alt = reader.querySelector('h2').textContent + ', pagina ' + (page + 1);
    reader.querySelector('footer span').textContent = (page + 1) + ' / ' + images.length;
    prev.disabled = page === 0;
    next.disabled = page === images.length - 1;
  }
  close.onclick = () => reader.close();
  prev.onclick = () => read(page - 1);
  next.onclick = () => read(page + 1);
  reader.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') read(page - 1);
    if (e.key === 'ArrowRight') read(page + 1);
  });
  photo.addEventListener('touchstart', e => {
    touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
  }, { passive: true });
  photo.addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 40) read(page + (dx < 0 ? 1 : -1));
    touchX = null;
  });

  const turns = [[0,790],[860,405],[1180,455],[1580,515],[2100,620],[2830,825]];
  function progress(t, start, duration) {
    const x = Math.max(0, Math.min(1, (t - start) / duration));
    return x * x * (3 - 2 * x);
  }

  function init(book, index) {
    const id = Number(book.dataset.book);
    const guide = book.closest('.guide');
    const hero = book.classList.contains('flipbook--hero');
    const count = guide ? 3 : 6;
    const offset = guide ? 0 : index * 4;
    const sources = Array.from({length: 2 * count}, (_, i) =>
      'assets/sfoglia/' + id + '-' + ((i + offset) % (2 * count) + 1) + '.webp');
    const cover = guide ? book.querySelector('img') : book.parentElement.querySelector('picture img');
    const binding = document.createElement('span');
    binding.className = 'binding';
    binding.hidden = true;
    binding.setAttribute('aria-hidden', 'true');
    book.prepend(binding);
    const leaves = [];
    let frame, timer, loading, visible = false, step = 0, run = 0;

    // The back of one leaf and the front of the next form a spread.
    async function prepare() {
      await cover.decode();
      const pictures = [cover.currentSrc, ...sources].map(src => {
        const img = new Image();
        img.alt = '';
        img.fetchPriority = 'low';
        img.src = src;
        return img;
      });
      await Promise.all(pictures.map(img => img.decode()));
      for (let i = 0; i <= count; i++) {
        const leaf = document.createElement('span');
        leaf.className = 'leaf';
        for (const j of [2 * i, 2 * i + 1]) {
          if (!pictures[j]) break;
          const face = document.createElement('span');
          face.className = j === 0 ? 'face cover' : j % 2 ? 'face back' : 'face';
          face.append(pictures[j]);
          leaf.append(face);
        }
        leaves.push(leaf);
        binding.append(leaf);
      }
      const wire = document.createElement('span');
      wire.className = 'wire';
      for (let i = 0; i < (guide ? 16 : 21); i++) wire.append(document.createElement('i'));
      binding.append(wire);
    }

    const closeAt = guide ? 2570 : 4510;
    function pose(t, spread = 0) {
      const closing = progress(t, closeAt, 900);
      // Keep the original printed book concealed until the cover passes vertical.
      const open = guide ? progress(t, 0, 790) * (1 - closing)
        : progress(t, 395, 395) * (1 - progress(t, closeAt + 165, 350));
      const x = guide ? 50 : hero ? 73 : 45;
      const scale = guide ? 1 - .18 * open : 1;
      const height = guide ? scale : 1 + (hero ? .07 : .15) * open;
      binding.style.transform = 'translate(' + (x * open) + '%, ' + (-1.8 * open) + '%) scale(' + scale + ', ' + height + ')';
      for (let i = 0; i < count; i++) {
        const turn = spread ? Number(i < spread) : progress(t, ...turns[i]) * (1 - progress(t, closeAt + i * 21, 900));
        const angle = turn * (177.8 - i * .64);
        const leaf = leaves[i];
        if (leaf.angle === angle) continue;
        leaf.angle = angle;
        leaf.classList.toggle('turned', angle >= 90);
        leaf.style.zIndex = angle < 90 ? 20 - i : i + 1;
        leaf.style.transform = 'perspective(218cqw) rotateY(' + -angle + 'deg)';
        leaf.style.setProperty('--gloss', Math.sin(turn * Math.PI) * .92);
      }
    }
    function stop() {
      run++;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      binding.hidden = true;
      step = 0;
    }
    async function flip() {
      if (document.hidden || reader.open || (!binding.hidden && !motion.matches)) return;
      clearTimeout(timer);
      const token = ++run;
      try {
        loading ||= prepare();
        await loading;
      } catch {
        loading = null; // Leave the static artwork intact and allow a retry.
        return;
      }
      if (run !== token || reader.open) return;
      if (motion.matches) {
        step = (step + 1) % (count + 1);
        binding.hidden = !step;
        if (step) pose(805, step);
        return;
      }
      const start = performance.now();
      binding.hidden = false;
      function tick(now) {
        const t = now - start;
        if (t >= closeAt + 1030) return stop();
        pose(t);
        frame = requestAnimationFrame(tick);
      }
      tick(start);
    }
    function cue() {
      stop();
      if (!visible || motion.matches || document.hidden || reader.open) return;
      timer = setTimeout(flip, guide ? 260 + (index - 2) * 420 : index ? 280 : 720);
    }
    book.disabled = false;
    book.addEventListener('click', flip);
    book.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && !motion.matches) flip();
    });
    book.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
    document.addEventListener('visibilitychange', cue);
    motion.addEventListener('change', cue);
    if (guide && reader.showModal) {
      const zoom = guide.querySelector('.guide-zoom');
      zoom.hidden = false;
      zoom.onclick = () => {
        reader.querySelector('h2').textContent = guide.querySelector('h3').textContent;
        images = sources;
        read(0);
        reader.showModal();
      };
    }
    new IntersectionObserver(([entry]) => {
      if (!visible && entry.intersectionRatio >= .51) {
        visible = true;
        cue();
      } else if (visible && entry.intersectionRatio < .06) {
        visible = false;
        stop();
      }
    }, { threshold: [.06, .51] }).observe(book);
  }
  document.querySelectorAll('.flipbook').forEach(init);
})();
