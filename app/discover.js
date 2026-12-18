const glyph = key => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${portalIcons[key]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=glyph(i.dataset.icon));
document.querySelector('.search-wrap span').innerHTML=glyph('search');
document.querySelector('#openGoal').innerHTML=glyph('target');
document.querySelector('#menuToggle').innerHTML=glyph('menu');
document.querySelector('.brand').insertAdjacentHTML('afterend',`<button class="dismiss" aria-label="Close menu">${glyph('x')}</button>`);
document.querySelector('.dismiss').onclick=()=>document.querySelector('.sidebar').classList.remove('open');

const challenges={
 'chess-open':'Write your first three moves as White. Which central squares do they control?',
 'design-space':'Pick a crowded screen. Which two elements would you group together, and where would you add space?',
 'code-loop':'Write a loop that prints the numbers 1 through 5 in your favourite language.',
 'speak-pause':'Write the first two lines of a talk. Mark a two-second pause with // and rehearse it aloud.',
 'money-rule':'Split an imaginary ₹1,000 between needs, wants and savings. Explain one trade-off.',
 'photo-light':'Take a photo near a window, then turn 90 degrees. How did the shadows change?',
 'chess-fun':'Place a white knight on e5. Which two pieces on c6 and f7 could it attack at once?'
};
let featureIndex=0, drillId='', libraryTab='Saved';
const journal=()=>state.journal||[];
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const byId=id=>shorts.find(s=>s.id===id);
const ranked=()=>[...shorts].sort((a,b)=>score(b)-score(a));
function score(s){return Number(state.goals.includes(s.skill))+2*Number(!state.completed.includes(s.id))}
function art(s){return `<img alt="" src="./${s.id==='chess-fun'?'fork':s.skill}.webp">`}
function bookmark(s){
 const saved=state.saved.includes(s.id);
 return `<button class="pin" data-pin="${s.id}" aria-label="${saved?'Unsave':'Save'} ${esc(s.title)}" aria-pressed="${saved}">${glyph('bookmark')}</button>`
}
function shelf(list){
 return `<div class="shelf">${list.map(s=>`<article>
 <button data-short="${s.id}"><span class="cover" style="--shade:${s.colors[0]};--tint:${s.colors[1]}">${art(s)}<b>${glyph('play')}</b></span>
 <small>${skill(s.skill).name}${state.completed.includes(s.id)?' · Completed':''}</small><strong>${esc(s.title)}</strong></button>${bookmark(s)}</article>`).join('')}</div>`
}
function progressPanel(){
 const days=new Set(journal().map(e=>e.day));
 const week=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return d});
 const count=week.filter(d=>days.has(dayKey(d))).length;
 return `<aside class="weekly"><h3>${glyph('flame')} Practice goal</h3>
 <div class="meter"><b style="--progress:${Math.min(100,count*100/3)}%">${count}/3</b><div><strong>${count>=3?'Goal reached!':'Practise 3 days'}</strong><small>Last 7 days</small></div></div>
 <div class="week">${week.map(d=>`<span title="${dayKey(d)}">${d.toLocaleDateString('en',{weekday:'narrow'})}<i>${days.has(dayKey(d))?glyph('check'):d.getDate()}</i></span>`).join('')}</div>
 <button data-page="practice">${days.has(dayKey(new Date()))?'View journal':'Start practice'} ${glyph('arrow-right')}</button></aside>`
}
function homePage(){
 const list=ranked().filter(s=>(filter==='All'||s.skill===filter)&&[s.title,s.creator,s.detail,skill(s.skill).name,skill(s.skill).tag].join(' ').toLowerCase().includes(query));
 const chips=`<div class="topics">${[{id:'All',name:'For you'},...skills].map(t=>`<button class="chip ${filter===t.id?'active':''}" data-filter="${t.id}">${t.name}</button>`).join('')}</div>`;
 const s=list[featureIndex%list.length];
 if(query||filter!=='All')return `<h1>${query?'Search results':skill(filter)?.name||'Lessons'}</h1>${chips}${list.length?shelf(list):'<div class="empty">No lessons found. <button class="text-link" data-page="home">Show all</button></div>'}`;
 return `<div class="greet"><h1>Welcome back, ${esc(state.name.trim().split(/\s+/)[0]||'learner')}!</h1><button data-action="goal-modal">${glyph('target')} Edit goals</button></div>
 ${chips}<div class="feature-row"><article class="spotlight" style="--shade:${s.colors[0]}">
 ${art(s)}<div class="feature-copy"><small>${glyph('clapperboard')} SKILL SHORT &nbsp; / &nbsp; ${skill(s.skill).name.toUpperCase()}</small>
 <h2>${esc(s.title)}</h2><p>${esc(s.hook)}</p>
 <div><button class="watch" data-short="${s.id}">${glyph('play')} Watch now</button>${bookmark(s)}</div></div>
 <div class="pager"><button data-step="-1" aria-label="Previous feature">${glyph('chevron-left')}</button><button data-step="1" aria-label="Next feature">${glyph('chevron-right')}</button></div></article>
 ${progressPanel()}</div>
 <div class="greet"><h2>More to explore</h2><button data-page="shorts">All videos ${glyph('arrow-right')}</button></div>
 ${shelf(list.filter(x=>x!==s))}`
}
function libraryPage(){
 const list=(libraryTab==='Saved'?state.saved:state.completed).map(byId).filter(Boolean).reverse();
 return `<h1>My library</h1><div class="topics">${['Saved','Completed'].map(t=>`<button class="chip ${libraryTab===t?'active':''}" data-library="${t}">${t}</button>`).join('')}</div>${list.length?shelf(list):'<div class="empty">Nothing here yet. <button class="text-link" data-page="home">Discover lessons</button></div>'}`
}
function practicePage(){
 const list=ranked(), s=byId(drillId)||list.find(x=>!journal().some(e=>e.lesson===x.id))||list[0];
 return `<h1>Practice lab</h1><div class="feature-row lab"><form id="drill" class="card">
 <label>Choose a challenge<select name="lesson">${list.map(x=>`<option value="${x.id}" ${x===s?'selected':''}>${skill(x.skill).name} · ${esc(x.hook)}</option>`).join('')}</select></label>
 <h2>${challenges[s.id]}</h2><textarea required maxlength="240" name="note" aria-label="Practice notes" placeholder="Write your answer or reflection…"></textarea>
 <div><button class="create">Save practice</button><button type="button" class="text-link" data-short="${s.id}">Watch lesson</button></div></form>${progressPanel()}</div>
 <h2>My journal</h2><p>Only you can see your last 28 entries.</p>
 ${journal().map((e,i)=>`<article class="card entry"><button aria-label="Delete entry" data-remove="${i}">${glyph('trash-2')}</button><small>${esc(e.day)} · ${esc(byId(e.lesson)?.title)}</small><p>${esc(e.note)}</p><button class="text-link" data-drill="${esc(e.lesson)}">Try again</button></article>`).reverse().join('')}`
}
async function openSharedLesson(){
 const params=new URLSearchParams(location.search),id=params.get('video')||params.get('lesson');
 if(!id)return;
 if(params.has('video'))await loadCommunityVideos();
 const index=feedItems().findIndex(item=>item.id===id);
 if(index>=0){page='shorts';shortIndex=index;render()}
}
function bindDiscovery(){
 document.querySelectorAll('.own').forEach(el=>el.textContent=state.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'ME');
 const form=app.querySelector('#drill');
 if(form){const btn=app.querySelector('.weekly button');btn.textContent='Write an entry';btn.removeAttribute('data-page');btn.onclick=()=>form.elements.note.focus()}
 if(form){
  form.elements.lesson.onchange=()=>{drillId=form.elements.lesson.value;render()};
  form.onsubmit=e=>{
   e.preventDefault();
   const note=form.elements.note.value.trim();
   if(!note)return notify('Write an answer first');
   state.journal=[...journal(),{lesson:form.elements.lesson.value,note,day:dayKey(new Date())}].slice(-28);
   drillId='';save();render();notify('Practice added to your journal');
  }
 }
 if(page==='shorts'){bindReelFeed();return}
 const video=app.querySelector('video.short-video');
 if(!video)return;
 const id=window.currentShortList[shortIndex].id;
 video.onended=()=>{
  if(!byId(id))return;
  if(!state.completed.includes(id)){state.completed.push(id);save();notify('Lesson completed')}
  app.querySelector('[data-action="complete-short"]').textContent='Completed ✓';
 };
 let start;
 video.ontouchstart=e=>start=e.touches[0].clientY;
 video.ontouchend=e=>{
  const dy=e.changedTouches[0].clientY-start;
  if(Math.abs(dy)>80)app.querySelector(dy<0?'[data-action="next-short"]':'[data-action="prev-short"]').click();
 };
}
appClickSetup();
function appClickSetup(){
 document.getElementById('app').addEventListener('click',async e=>{
  const button=e.target.closest('button');if(!button)return;
  const d=button.dataset;
  if(d.step){featureIndex=(featureIndex+Number(d.step)+shorts.length)%shorts.length;render()}
  if(d.library){libraryTab=d.library;render()}
  if(d.pin){
   state.saved=state.saved.includes(d.pin)?state.saved.filter(x=>x!==d.pin):[...state.saved,d.pin];
   save();render();notify(state.saved.includes(d.pin)?'Saved to your library':'Removed from library')
  }
  if(d.drill){drillId=d.drill;go('practice')}
  if(d.remove!==undefined&&confirm('Delete this journal entry?')){state.journal.splice(Number(d.remove),1);save();render()}
  if(d.share){
   const url=new URL('portal.html',location.href);url.searchParams.set('demo','1');url.searchParams.set('lesson',d.share);
   try{await navigator.clipboard.writeText(url.href);notify('Public lesson link copied')}catch{prompt('Copy lesson link',url.href)}
  }
 });
}
