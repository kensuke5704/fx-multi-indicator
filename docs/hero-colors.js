(()=>{
  const tone=value=>/^[+↑]/.test(value)?'up':/^[-↓]/.test(value)?'down':'neutral';
  const paint=()=>{const tiles=[...document.querySelectorAll('.hero-tile')],score=tiles.find(tile=>tile.dataset.key==='TREND SCORE')?.dataset.value||'';tiles.forEach(tile=>{if(tile.dataset.key==='USD / JPY · SPOT FX'){tile.classList.remove('up','down','neutral');return}let value=tile.dataset.value||'';if(tile.dataset.key==='CURRENT REGIME')value=value==='RANGE'?'':score;tile.classList.remove('up','down','neutral');tile.classList.add(tone(value))})};
  const app=document.getElementById('app');if(app)new MutationObserver(paint).observe(app,{childList:true});paint();
})();
