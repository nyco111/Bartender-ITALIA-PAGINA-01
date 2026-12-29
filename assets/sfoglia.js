(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reader = document.querySelector('.guide-reader');
  const lite = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4 ||
    navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType);
  const compact = lite || (matchMedia('(max-width: 500px)').matches && devicePixelRatio <= 2);
  const turns = lite ? [[0,790],[950,610],[1840,780]] : [[0,790],[860,405],[1180,455],[1580,515],[2100,620],[2830,825]];

  function init(book, index) {
    const id = Number(book.dataset.book);
    const hero = book.classList.contains('flipbook--hero');
    const count = turns.length;
    const offset = lite ? 0 : index * 4;
    const sources = Array.from({length: 2 * count}, (_, i) =>
      'assets/sfoglia/' + (compact ? 'compact/' : '') + id + '-' + ((i + offset) % (2 * count) + 1) + '.webp');
    const cover = book.parentElement.querySelector('picture img');
    const binding = document.createElement('span');
    binding.className = 'binding';
    binding.hidden = true;
    binding.setAttribute('aria-hidden', 'true');
    book.prepend(binding);
    const leaves = [];
    let timer, loading, visible = false, step = 0, run = 0;
    const animations = [];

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
      // Keep network requests concurrent but limit simultaneous image decodes.
      const batch = lite ? 2 : 4;
      for (let i = 0; i < pictures.length; i += batch) {
        await Promise.all(pictures.slice(i, i + batch).map(img => img.decode()));
      }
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
        if (!lite && i < count) {
          const sheen = document.createElement('span');
          sheen.className = 'sheen';
          leaf.append(sheen);
        }
        leaves.push(leaf);
        binding.append(leaf);
      }
      const wire = document.createElement('span');
      wire.className = 'wire';
      for (let i = 0; i < 21; i++) wire.append(document.createElement('i'));
      binding.append(wire);
    }

    // Drive the page turns on the browser's animation timeline. Stack order
    // and the visible face only change when a leaf passes the spine.
    function play(spread = 0) {
      const closeAt = lite ? 3300 : 4510;
      const duration = closeAt + 1030;
      const easing = 'cubic-bezier(.33333,0,.66667,1)';
      const animate = (el, frames) => {
        const animation = el.animate(frames, {duration, fill: 'both'});
        animations.push(animation);
        return animation;
      };
      const open = 'translate(' + (hero ? 73 : 45) + '%, -1.8%) scaleY(' + (hero ? 1.07 : 1.15) + ')';
      binding.hidden = false;
      if (spread) {
        binding.style.transform = open;
      } else {
        const move = animate(binding, [
          {offset: 395 / duration, transform: 'none', easing},
          {offset: 790 / duration, transform: open},
          {offset: (closeAt + 165) / duration, transform: open, easing},
          {offset: (closeAt + 515) / duration, transform: 'none'}
        ]);
        move.onfinish = stop;
      }
      turns.forEach(([start, length], i) => {
        const leaf = leaves[i];
        const end = closeAt + i * 21;
        const front = 'perspective(218cqw) rotateY(0deg)';
        const back = 'perspective(218cqw) rotateY(' + (-177.8 + i * .64) + 'deg)';
        if (spread) {
          const turned = i < spread;
          leaf.classList.toggle('turned', turned);
          leaf.style.zIndex = turned ? i + 1 : 20 - i;
          leaf.style.transform = turned ? back : front;
          return;
        }
        animate(leaf, [
          {offset: 0, transform: front},
          {offset: start / duration, transform: front, easing},
          {offset: (start + length) / duration, transform: back},
          {offset: end / duration, transform: back, easing},
          {offset: (end + 900) / duration, transform: front},
          {offset: 1, transform: front}
        ]);
        const switchAt = (key, a, b) => [
          {offset: 0, [key]: a, easing: 'step-end'},
          {offset: (start + length / 2) / duration, [key]: b, easing: 'step-end'},
          {offset: (end + 450) / duration, [key]: a},
          {offset: 1, [key]: a}
        ];
        animate(leaf, switchAt('zIndex', 20 - i, i + 1));
        animate(leaf.firstElementChild, switchAt('visibility', 'visible', 'hidden'));
        animate(leaf.children[1], switchAt('visibility', 'hidden', 'visible'));
        if (!lite) {
          const sheen = leaf.querySelector('.sheen');
          animate(sheen, [
            {offset: start / duration, opacity: 0},
            {offset: (start + length / 2) / duration, opacity: .9},
            {offset: (start + length) / duration, opacity: 0},
            {offset: end / duration, opacity: 0},
            {offset: (end + 450) / duration, opacity: .9},
            {offset: (end + 900) / duration, opacity: 0}
          ]);
        }
      });
    }
    function clearSpread() {
      binding.style.transform = '';
      leaves.forEach(leaf => {
        leaf.classList.remove('turned');
        leaf.style.cssText = '';
      });
    }
    function stop() {
      run++;
      clearTimeout(timer);
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
      animations.length = 0;
      if (step) clearSpread();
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
        if (step) play(step);
        else {
          binding.hidden = true;
          clearSpread();
        }
        return;
      }
      play();
    }
    function cue() {
      stop();
      if (!visible || motion.matches || document.hidden || reader.open) return;
      timer = setTimeout(flip, index ? 280 : 720);
    }
    book.disabled = false;
    book.addEventListener('click', flip);
    book.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && !motion.matches) flip();
    });
    book.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
    document.addEventListener('visibilitychange', cue);
    motion.addEventListener('change', cue);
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
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('near');
    near.disconnect();
  }, {rootMargin: '600px 0px'});
  near.observe(document.querySelector('#bonus'));

})();

// Bonus notebooks and full-screen sample reader.
(() => {
const $ = selector => document.querySelector(selector)
const all = selector => Array.from(document.querySelectorAll(selector))
const dialog = $('.guide-reader')
const shelfGuides = all('#bonus .guide')
const gentleMotion = matchMedia('(prefers-reduced-motion: reduce)')
{
 const viewer=dialog.querySelector('.viewer'), label=$('.reader-head span'), forward=$('.forward')
 const lite=/Android/i.test(navigator.userAgent) || navigator.deviceMemory<=4 || navigator.hardwareConcurrency<=4 || !!navigator.connection?.saveData ||
   (!navigator.deviceMemory&&!navigator.hardwareConcurrency) || !CSS.supports('width','1cqw')
 dialog.classList.toggle('lite',lite)
 let index=0,book=null,sources=[],name='',drag,closing=false,launch
 const prompts = {
   1: 'Scegli il bicchiere giusto per ogni cocktail',
   2: 'Consiglia un cocktail con sicurezza',
   3: 'Organizza il turno e controlla i costi',
   4: 'Impara a preparare 20 cocktail classici'
 }
 const pages=new Map()
 const checkout=$('.offer__checkout')
 // Mirror the live URL, including any campaign parameters added after page load.
 function syncCheckout(){
   const link=viewer.querySelector('.sample-checkout')
   if(link && index===sources.length && link.href!==checkout.href)link.href=checkout.href
 }
 new MutationObserver(syncCheckout).observe(checkout,{attributes:true,attributeFilter:['href']})
 // Use only thumbnails already loaded by the shelf or mockup.
 // The visible book takes one pass, with no timer, per-frame JS or video.
 function openSampleBook(page){
   if(gentleMotion.matches||document.hidden)return
   const bookEl=page.querySelector('.sample-cover')
   if(!bookEl.firstChild){
     const loaded=img=>img.complete&&img.naturalWidth>0
     const thumbs=all('#bonus .book-page').filter(loaded)
     if(thumbs.length<2)return
     if(!lite){
       const extras=all('.flipbook--hero .face:not(.cover) img').filter(loaded)
       if(extras.length>=2)thumbs.unshift(extras[0],extras[1])
     }
     const limit=navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2?2:lite?4:6
     const count=Math.min(limit,thumbs.length-thumbs.length%2)
     const art=i=>'url("'+thumbs[i].currentSrc+'")'
     bookEl.style.setProperty('--last-page',art(count-1))
     for(let i=0;i<count;i+=2){
       const leaf=document.createElement('span')
       leaf.className='sample-turn'
       if(i)leaf.style.setProperty('--front',art(i-1))
       leaf.style.setProperty('--reverse',art(i))
       bookEl.append(leaf)
     }
     const wire=document.createElement('span')
     wire.className='spiral'
     wire.innerHTML='<i></i>'.repeat(12)
     bookEl.append(wire)
     bookEl.addEventListener('animationend',e=>{
       if(e.target===bookEl)bookEl.classList.remove('flipping')
     })
   }
   bookEl.classList.add('flipping')
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)viewer.querySelector('.flipping')?.classList.remove('flipping')
 })
 function pageAt(i){
   // "Inizio" is a small side preview here. Reuse the first page from the shelf.
   const thumb=index===sources.length&&i===0
   const existing=pages.get(i)
   if(existing){
     if(!existing.dataset.thumb||thumb)return existing
     existing.remove()
   }
   const end=i===sources.length
   const page=document.createElement(end?'div':'img')
   page.className='reader-page'
   if(end){
     page.classList.add('sample-end')
     page.innerHTML='<div class="sample-summary"><div class="sample-cover"></div><strong>'+prompts[book]+'</strong><p>Il kit include 312 schede in PDF, l’app e le 4 guide complete.</p><a class="sample-checkout">Voglio il kit completo <span aria-hidden="true">→</span></a><small>Pagamento unico · Nessun abbonamento</small></div>'

   }else{
     page.draggable=false
     page.decoding='async'
     page.fetchPriority=i===index?'high':'low'
     page.alt=name+' · '+'pagina '+(i+1)
     if(thumb){
       page.dataset.thumb='1'
       page.src=$('#bonus .guide--'+book+' .book-page').src
     }else page.src=sources[i]
   }
   pages.set(i,page)
   viewer.append(page)
   return page
 }
 function show(){
   const n=sources.length,end=index===n
   const prev=index?index-1:n-1
   const next=end?0:index+1
   const slots=[index,prev,next]
   for(const [i,p] of pages)if(!slots.includes(i)){p.remove();pages.delete(i)}
   slots.forEach((i,k)=>{
     const page=pageAt(i)
     page.dataset.side=['0','-1','1'][k]
     page.setAttribute('aria-hidden',String(k!==0))
     if(i===n){
       const link=page.querySelector('.sample-checkout')
       if(k===0)syncCheckout()
       else link.removeAttribute('href')
     }
   })
   if(end)openSampleBook(pages.get(n))
   label.textContent=end?'Fine dell’anteprima':(index+1)+' / '+n+' · '+name
   forward.firstChild.nodeValue=end?'Inizio':index===n-1?'Vedi il kit':'Avanti'
 }
 function step(dir){
   if(closing||!dialog.open)return
   drag=null
   if(document.activeElement.closest('.sample-end'))forward.focus({preventScroll:true})
   const n=sources.length
   index+=dir
   if(index<0)index=n-1
   if(index>=n+1)index=0
   show()
 }
 function openReader(trigger){
   if(dialog.open)return
   book=Number(trigger.dataset.guide)
   name=trigger.querySelector('strong').textContent.trim()
   const compact=navigator.deviceMemory<=4 || navigator.hardwareConcurrency<=4 || navigator.connection?.saveData
   const folder=compact?'assets/sfoglia/compact/':'assets/sfoglia/'
   sources=Array.from({length:6},(_,i)=>folder+book+'-'+(i+1)+'.webp')
   index=0
   dialog.dataset.mode='guide'
   dialog.setAttribute('aria-label',name)
   show()
   dialog.showModal()
   if(!gentleMotion.matches&&!lite){
     const a=(trigger.querySelector('.notebook,img')||trigger).getBoundingClientRect(),b=viewer.getBoundingClientRect()
     const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2
     launch=viewer.animate([{transform:'translate('+dx+'px,'+dy+'px) scale(.32) perspective(900px) rotateY(-22deg)'},{transform:'none'}],{duration:390,easing:'cubic-bezier(.2,.78,.21,1)'})
   }
   requestAnimationFrame(()=>{if(dialog.open&&!closing)dialog.classList.add('present')})
 }
 function dismiss(){
   if(!dialog.open||closing)return
   closing=true
   drag=null
   launch?.cancel()
   dialog.classList.add('leaving')
   dialog.classList.remove('present')
   function finish(){
     dialog.close()
     viewer.replaceChildren()
     pages.clear()
     dialog.classList.remove('leaving')
     closing=false
   }
   if(gentleMotion.matches)return finish()
   setTimeout(finish,lite?130:230)
 }
 document.addEventListener('click',e=>{
   const trigger=e.target.closest('#bonus .guide[data-guide]')
   if(trigger)openReader(trigger)
 })
 dialog.querySelector('.close').onclick=()=>dismiss()
 dialog.querySelector('.back').onclick=()=>step(-1)
 forward.onclick=()=>step(1)
 // Chrome can discard a tap's synthetic click immediately after a fast swipe.
 // Handle single taps on the two navigation buttons once, at touchend.
 const tools=$('.reader-tools')
 let tap
 tools.addEventListener('touchstart',e=>{
   tap=e.touches.length===1?e.touches[0]:null
 },{passive:true})
 tools.addEventListener('touchend',e=>{
   const start=tap,stop=e.changedTouches[0],button=e.target.closest('button')
   tap=null
   if(!start||!button||!e.cancelable||e.touches.length||start.identifier!==stop.identifier)return
   if(Math.abs(start.clientX-stop.clientX)>9||Math.abs(start.clientY-stop.clientY)>9)return
   e.preventDefault()
   button.click()
 })
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
 dialog.onclick=e=>{if(e.target===dialog)dismiss()}
 dialog.onkeydown=e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
   e.preventDefault()
   step(e.key==='ArrowLeft'?-1:1)
 }
 viewer.addEventListener('pointerdown',e=>{
   drag=null
   if(closing||!e.isPrimary||e.button||window.visualViewport?.scale>1.01||e.target.closest('button, a'))return
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,side:Number(e.target.closest('.reader-page')?.dataset.side)}
   viewer.setPointerCapture(e.pointerId)
 })
 viewer.addEventListener('pointerup',e=>{
   if(!drag||e.pointerId!==drag.id)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y,side=drag.side
   drag=null
   if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy)*1.2)step(dx<0?1:-1)
   else if(side&&Math.abs(dx)<9&&Math.abs(dy)<9)step(side)
 })
 viewer.addEventListener('pointercancel',()=>{drag=null})
}
// Give a single notebook a gentle opening cue as it reaches the reading position.
const bonusSection=$('.bonus-guides')
let shelfFrame=0, onShelf=false, selectedGuide=null, hoveredGuide=null
function updateShelf(){
  shelfFrame=0
  const center=innerHeight/2
  let next=null, gap=innerHeight*.18
  if(onShelf&&!gentleMotion.matches && !hoveredGuide){
    for(const guide of shelfGuides){
      const bounds=guide.getBoundingClientRect()
      const distance=Math.abs(bounds.top+bounds.height/2-center)
      if(distance<gap){next=guide;gap=distance}
    }
  }
  if(selectedGuide!==next){
    selectedGuide?.classList.remove('selected')
    next?.classList.add('selected')
    selectedGuide=next
  }
}
function queueShelf(){
  if(!shelfFrame)shelfFrame=requestAnimationFrame(updateShelf)
}
function onShelfScroll(){
  hoveredGuide?.classList.remove('pointed')
  hoveredGuide=null
  queueShelf()
}
new IntersectionObserver(([entry])=>{
  onShelf=entry.isIntersecting
  if(onShelf) window.addEventListener('scroll',onShelfScroll,{passive:true})
  else window.removeEventListener('scroll',onShelfScroll)
  queueShelf()
}).observe(bonusSection)
shelfGuides.forEach(g=>{
  g.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse' && hoveredGuide!==g){hoveredGuide?.classList.remove('pointed');hoveredGuide=g;g.classList.add('pointed');queueShelf()}
  })
  g.addEventListener('pointerleave',()=>{
    g.classList.remove('pointed')
    if(hoveredGuide===g)hoveredGuide=null
    queueShelf()
  })
})
window.addEventListener('resize',queueShelf)
gentleMotion.addEventListener('change',queueShelf)
})()
