const glyph=key=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${portalIcons[key]||''}</svg>`;
document.querySelectorAll('[data-icon]').forEach(icon=>icon.outerHTML=glyph(icon.dataset.icon));
document.querySelector('.search-wrap span').innerHTML=glyph('search');
document.querySelector('#openGoal').innerHTML=glyph('target');
document.querySelector('#menuToggle').innerHTML=glyph('menu');
document.querySelector('.brand').insertAdjacentHTML('afterend',`<button class="dismiss" aria-label="Close menu">${glyph('x')}</button>`);
document.querySelector('.dismiss').onclick=()=>document.querySelector('.sidebar').classList.remove('open');

function videoCard(video){
 const category=skill(video.skill)||skill('other');
 return `<article class="member-video"><button type="button" data-short="${esc(video.id)}" aria-label="Watch ${esc(video.title)}"><span class="member-video-cover" style="--cover:${category.color}"><span>${category.icon}</span>${glyph('play')}</span><strong>${esc(video.title)}</strong><small>${esc(category.name)} · ${esc(video.creator)}</small></button></article>`;
}
function homePage(){
 if(!videoLoading&&!videoFeedError&&Date.now()-fetchedAt>300000)loadCommunityVideos();
 const first=state.name.trim().split(/\s+/)[0]||'there';
 const list=feedItems().filter(v=>!query||`${v.title} ${v.creator} ${skill(v.skill)?.name||''}`.toLowerCase().includes(query));
 const topics=['For you','All',...skills.map(s=>s.id)];
 return `<div class="greet"><h1>Welcome, ${esc(first)}</h1><button data-action="goal-modal">${glyph('target')} My interests</button></div>
 <section class="member-hero"><span class="eyebrow">LEARN FROM PEOPLE</span><h2>Discover a skill. Share yours.</h2><p>Watch videos posted by COSKI members, follow the skills you care about, and connect with people who teach them.</p><div><button class="btn orange" data-page="shorts">Watch videos</button><button class="btn light" data-create>Post a short</button></div></section>
 <div class="section-title"><div><h2>${query?'Search results':'Member videos'}</h2><p>${state.goals.length?'Your interests appear first.':'Choose interests to shape your feed.'}</p></div><button class="text-link" data-page="shorts">Open feed →</button></div>
 <div class="topics">${topics.map(id=>`<button class="chip ${filter===id?'active':''}" data-filter="${id}">${esc(skill(id)?.name||id)}</button>`).join('')}</div>
 ${list.length?`<div class="member-video-grid">${list.slice(0,12).map(videoCard).join('')}</div>`:`<div class="empty"><strong>${videoLoading?'Loading member videos…':videoFeedError?'Could not load videos':'No member videos yet'}</strong>${videoFeedError?'Please retry in Skill Videos.':'Be the first to share something you know.'}<p><button class="btn orange" data-create>Post a short video</button></p></div>`}`;
}
function explorePage(){
 return `<div class="page-head"><div><div class="eyebrow">YOUR INTERESTS</div><h1>Explore skills</h1><p>Pick a topic to find videos made by members.</p></div><button class="btn dark" data-action="goal-modal">Edit my interests</button></div><div class="grid skill-grid">${skills.map(s=>`<article class="card skill-card"><div class="skill-icon" style="background:${s.color}">${s.icon}</div><h3>${s.name}</h3><p>${communityVideos.filter(v=>v.skill===s.id).length} published videos loaded</p><div class="bottom"><button class="small-link" data-skill="${s.id}">Browse videos →</button></div></article>`).join('')}</div>`;
}
async function openSharedLesson(){
 const id=new URLSearchParams(location.search).get('video');
 if(!id)return;
 await loadCommunityVideos();
 if(!communityVideos.some(video=>video.id===id)){
  try{const response=await fetch('/api/videos?video='+encodeURIComponent(id));if(response.ok)communityVideos.push((await response.json()).video)}catch{}
 }
 const index=communityVideos.findIndex(video=>video.id===id);
 if(index>=0){page='shorts';filter='All';shortIndex=index;render()}
}
function bindDiscovery(){
 document.querySelectorAll('.own').forEach(el=>el.textContent=state.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()||'ME');
 if(page==='shorts')bindReelFeed();
}
