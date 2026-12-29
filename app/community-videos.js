let communityVideos=[],videoFeedError='',videoBusy=false,videoLoading=false,videoPage=0,videoHasMore=false;
let fetchedAt=0, pendingFeed, feedKey=null, feedRequest=0, moreFailedAt=0;
let reelFeedCleanup=()=>{},reelPausedId=null;
// Filters and search run on the server so they cover every video, not only the loaded page.
function currentFeedKey(){
 const params=new URLSearchParams();
 if(skill(filter))params.set('skill',filter);
 if(['Shorts','Community'].includes(filter))params.set('kind','short');
 if(filter==='Tutor lessons')params.set('kind','long');
 if(query)params.set('q',query);
 return params.toString();
}
function ensureFeed(){
 if(feedKey!==currentFeedKey()||(!videoLoading&&!videoFeedError&&Date.now()-fetchedAt>300000))loadCommunityVideos();
}
function feedItems(){
 const list=communityVideos.filter(video=>!state.blockedCreators?.includes(video.creatorKey));
 const visible=list.filter(video=>filter==='All'||filter==='For you'||
  (filter==='Shorts'&&video.kind!=='long')||
  (filter==='Tutor lessons'&&video.kind==='long')||
  (filter==='Community'&&video.kind!=='long')||
  video.skill===filter);
 if(filter==='For you'&&state.goals?.length){
  return [...visible].sort((a,b)=>Number(state.goals.includes(b.skill))-Number(state.goals.includes(a.skill)));
 }
 return visible;
}
const reelTopics=()=>['For you','All','Shorts','Tutor lessons',...skills.map(item=>item.id)];
function reelCard(s,i){
 const topic=skill(s.skill)||skill('other');
 return `<article class="reel-item" data-reel="${i}" aria-label="${esc(s.title)}"><video class="reel-video" data-src="${esc(s.url)}" muted playsinline ${s.kind==='long'?'':'loop'} preload="none" aria-label="${esc(s.title)}"></video><button type="button" class="reel-tap" data-reel-play aria-label="Pause video"><span class="play-ring"></span></button><div class="reel-copy"><span class="reel-topic" style="${tint(topic)}">${glyph(topic.glyph,16)}${esc(topic.name)}${s.kind==='long'?' lesson':''}</span><h2>${esc(s.title)}</h2><button type="button" data-member-video="${esc(s.id)}" aria-label="View ${esc(s.creator)}’s profile">${esc(s.creator)}</button></div><div class="reel-tools"><button data-like="${esc(s.id)}" aria-label="Like video">${glyph('heart',28)}<small>Like</small></button><button data-comments="${esc(s.id)}" aria-label="Comments">${glyph('message-circle',28)}<small>Comment</small></button><button data-send="${esc(s.id)}" aria-label="Share video">${glyph('share-2',28)}<small>Share</small></button><button type="button" data-reel-mute aria-label="Turn sound on">${glyph('volume-x',28)}<small>Sound</small></button><button type="button" data-reel-full aria-label="Watch full screen" hidden>${glyph('maximize',26)}<small>Expand</small></button><button data-more="${esc(s.id)}" aria-label="More options">${glyph('ellipsis',28)}<small>More</small></button></div><input class="reel-seek" type="range" min="0" max="1000" value="0" aria-label="Video position"></article>`;
}
function shortsPage(){
 ensureFeed();
 const list=window.currentShortList=feedItems();
 shortIndex=Math.max(0,Math.min(shortIndex,Math.max(0,list.length-1)));
 const head=`<div class="reel-head"><h1>Videos</h1>${topicChips(reelTopics())}</div>`;
 if(!list.length)return head+`<div class="reel-empty">${videoLoading?'<div class="loading"><span class="ring"></span></div>':videoFeedError?emptyState('Videos are temporarily unavailable','Check your connection and try again.','<button class="btn primary" data-retry>Try again</button>'):emptyState(feedKey?'No videos here yet':'No videos yet',feedKey?'Be the first to teach this.':'Yours could be the first. A minute is enough.',`<button class="btn primary" data-create="${skill(filter)?filter:''}">Post a video</button>`)}</div>`;
 return head+`<div class="reel-feed" id="reelFeed" role="region" aria-label="Skill videos. Scroll down for the next video" tabindex="0">${list.map(reelCard).join('')}</div>`;
}
let reelSound=false,appendReels=()=>false,resumeReel=()=>{};
function showPlaybackStatus(video) {
 const notice=document.createElement('div');
 notice.className='playback-status';
 notice.setAttribute('role','status');
 notice.innerHTML='Video temporarily unavailable <button type="button" class="btn light">Retry</button>';
 const failed=()=>{
  if(video.getAttribute('src') && !notice.isConnected)video.after(notice);
 };
 video.addEventListener('error',failed);
 video.addEventListener('loadedmetadata',()=>notice.remove());
 notice.querySelector('button').onclick=()=>{
  notice.remove();
  reelPausedId=null;
  video.load();
  video.play().catch(()=>{}); // Playback can require a separate tap. Media errors restore the notice.
 };
 if(video.error)failed();
}
function bindReelFeed(){
 const feed=document.getElementById('reelFeed');if(!feed)return;
 const cards=[];
 let activeIndex=-1;
 const activeVideo=()=>cards[activeIndex]?.querySelector('video');
 const showSound=card=>{
  const button=card.querySelector('[data-reel-mute]');
  button.innerHTML=glyph(reelSound?'volume-2':'volume-x',28)+`<small>${reelSound?'Sound on':'Sound'}</small>`;
  button.setAttribute('aria-label',reelSound?'Turn sound off':'Turn sound on');
 };
 const setSound=on=>{reelSound=on;cards.forEach(showSound);const video=activeVideo();if(video)video.muted=!on};
 const playVideo=video=>{
  if(document.hidden||modalRoot.firstChild||!video||!video.paused||reelPausedId===window.currentShortList[activeIndex]?.id)return;
  video.muted=!reelSound;
  video.play().catch(error=>{
   // Browsers can refuse to autoplay with sound. Fall back to a silent start.
   if(error.name==='NotAllowedError'&&!video.muted){setSound(false);video.play().catch(()=>{})}
  });
 };
 const activate=index=>{
  if(index<0||index>=cards.length)return;
  if(index!==activeIndex){if(activeIndex>=0)reelPausedId=null;activeIndex=index}
  shortIndex=index;
  cards.forEach((card,i)=>{
   const video=card.querySelector('video');
   if(Math.abs(i-index)>1){card.classList.remove('active');if(video.getAttribute('src')){video.pause();video.removeAttribute('src');video.load()}return}
   if(!video.getAttribute('src')){video.preload=i===index?'auto':'metadata';video.src=video.dataset.src}
   if(i===index){card.classList.add('active');playVideo(video);loadReelStats(window.currentShortList[index].id,card)}
   else{video.pause();card.classList.remove('active')}
  });
  if(videoHasMore&&index>=cards.length-2&&!videoLoading&&Date.now()-moreFailedAt>10000)loadCommunityVideos(false);
 };
 const toggleVideo=card=>{
  const video=card.querySelector('video'),id=window.currentShortList[Number(card.dataset.reel)]?.id;
  if(video.paused){reelPausedId=null;playVideo(video)}else{reelPausedId=id;video.pause()}
 };
 const bindCard=card=>{
  const video=card.querySelector('video'),tap=card.querySelector('[data-reel-play]'),seek=card.querySelector('.reel-seek'),full=card.querySelector('[data-reel-full]');
  showPlaybackStatus(video);
  cards.push(card);showSound(card);
  tap.onclick=()=>toggleVideo(card);
  card.querySelector('[data-reel-mute]').onclick=()=>setSound(!reelSound);
  full.onclick=()=>(video.requestFullscreen||video.webkitEnterFullscreen)?.call(video);
  video.onplay=()=>{card.classList.remove('paused');tap.setAttribute('aria-label','Pause video')};
  video.onpause=()=>{card.classList.add('paused');tap.setAttribute('aria-label','Play video')};
  // Landscape lessons keep their full width instead of being cropped to a tall frame.
  video.onloadedmetadata=()=>{const wide=video.videoWidth>video.videoHeight*.8;card.classList.toggle('wide',wide);full.hidden=!wide};
  video.ontimeupdate=()=>{if(video.duration&&!seek.matches(':active')){seek.value=video.currentTime/video.duration*1000;seek.style.setProperty('--at',seek.value/10+'%')}};
  seek.oninput=()=>{seek.style.setProperty('--at',seek.value/10+'%');if(video.duration)video.currentTime=seek.value/1000*video.duration};
 };
 feed.querySelectorAll('.reel-item').forEach(bindCard);
 // New pages are added below the current video so it keeps playing.
 appendReels=list=>{
  const old=window.currentShortList;
  if(!feed.isConnected||list.length<old.length||old.some((video,i)=>video.id!==list[i].id))return false;
  const count=cards.length;window.currentShortList=list;
  feed.insertAdjacentHTML('beforeend',list.slice(count).map((video,i)=>reelCard(video,count+i)).join(''));
  [...feed.children].slice(count).forEach(bindCard);activate(activeIndex);return true;
 };
 resumeReel=()=>playVideo(activeVideo());
 feed.addEventListener('scroll',()=>activate(Math.round(feed.scrollTop/feed.clientHeight)),{passive:true});
 feed.addEventListener('keydown',e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key)||e.target.matches('.reel-seek'))return;
  e.preventDefault();feed.scrollTo({top:Math.max(0,Math.min(cards.length-1,shortIndex+(e.key==='ArrowDown'?1:-1)))*feed.clientHeight,behavior:'smooth'});
 });
 const onVisibility=()=>{if(document.hidden)cards.forEach(card=>card.querySelector('video').pause());else playVideo(activeVideo())};
 document.addEventListener('visibilitychange',onVisibility);
 window.addEventListener('pageshow',onVisibility);
 reelFeedCleanup=()=>{
  document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pageshow',onVisibility);
  cards.forEach(card=>card.querySelector('video').pause());
  reelFeedCleanup=()=>{};appendReels=()=>false;resumeReel=()=>{};
 };
 feed.scrollTop=shortIndex*feed.clientHeight;activate(shortIndex);
}
function updateFeed(){
 if(page==='home'){render();return}
 if(page!=='shorts')return;
 const list=feedItems();
 if(list.length&&appendReels(list))return;
 shortIndex=Math.max(0,list.findIndex(v=>v.id===window.currentShortList?.[shortIndex]?.id));
 render();
}
const pauseReel=()=>app.querySelector('.reel-item.active video')?.pause();
function openReelMenu(id){
 const video=window.currentShortList.find(item=>item.id===id);if(!video)return;
 pauseReel();
 openModal(sheetHeader(esc(video.title))+`<div class="rows"><button data-block="${esc(video.creatorKey)}">${glyph('eye-off')}<span>Hide videos by ${esc(video.creator)}</span></button><button data-report="${esc(id)}">${glyph('flag')}<span>Report this video</span></button></div>`);
}
document.addEventListener('click',event=>{
 const el=event.target.closest('button');
 if(!el)return;
 if(el.dataset.block){
  state.blockedCreators=[...new Set([...(state.blockedCreators||[]),el.dataset.block])].slice(-250);
  save();closeModal(true);shortIndex=0;render();notify('Hidden. You can undo this in Profile.');return;
 }
 if(el.dataset.more)openReelMenu(el.dataset.more);
 if(el.hasAttribute('data-create')){pauseReel();openComposer(el.dataset.create)}
 if(el.id==='loadMoreVideos'||el.hasAttribute('data-retry'))loadCommunityVideos(!videoHasMore);
 if(el.id==='myVideos')showMyVideos();
});
async function showMyVideos(){
 try{
  const videos=await getMyVideos();
  openModal(sheetHeader('My videos')+`<p>New videos stay private until they are checked.</p><div class="upload-list" id="myUploadList"></div><button class="btn primary wide" data-create>Post a video</button>`);
  const list=document.querySelector('#myUploadList');
  renderMyVideoList(list,videos);
  refreshMyVideoList(list);
 }catch(error){notify(error.message)}
}
function renderMyVideoList(list,videos){
 const labels={pending:'Upload didn’t finish',review:'Waiting for a reviewer',published:'Live',rejected:'Not approved'};
 list.innerHTML=videos.map(v=>`<article data-status="${esc(v.status)}"><strong>${esc(v.title)}</strong><span>${v.status==='scanning'?(v.scanStartedAt?'Checking now':'Waiting to be checked'):(labels[v.status]||'Processing')}</span>${v.reason&&v.reason!=='Clear'?'<small>'+esc(v.reason)+'</small>':''}</article>`).join('')||'<p>You haven’t posted a video yet.</p>';
}
async function refreshMyVideoList(list){
 await new Promise(resolve=>setTimeout(resolve,5000));
 if(!list.isConnected)return;
 try{renderMyVideoList(list,await getMyVideos())}catch{list.insertAdjacentHTML('beforeend','<p>Could not refresh. Close and open this list again.</p>');return}
 if(list.isConnected)refreshMyVideoList(list);
}
async function getMyVideos(){
 const response=await fetch('/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'my-videos'})});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Could not load uploads.');
 return data.videos;
}
async function watchUpload(id,status){
 for(let attempt=0;attempt<33&&status.isConnected;attempt++){
  await new Promise(resolve=>setTimeout(resolve,attempt<15?2000:5000));
  if(!status.isConnected)break;
  if(document.hidden)continue;
  try{
   const video=(await getMyVideos()).find(item=>item.id===id);
   if(!video)continue;
   if(video.status==='scanning'||video.status==='pending')continue;
   if(video.status==='published'){
    status.textContent='Your video is live. Other members can watch it now.';
    loadCommunityVideos();
   }else if(video.status==='review'){
    status.textContent=`A reviewer needs to check your video${video.reason?` (${video.reason.toLowerCase()})`:''}. It stays private until then.`;
   }else if(video.status==='rejected'){
    status.textContent='This video was not approved.';
   }
   return;
  }catch{status.textContent='Could not refresh. Check My videos in your profile.';return;}
 }
 if(status.isConnected)status.textContent='Still checking. You can leave and look at My videos later.';
}
const videoLimits={short:{seconds:90,megabytes:30,text:'Up to 90 seconds and 30 MB.'},long:{seconds:1200,megabytes:200,text:'Up to 20 minutes and 200 MB.'}};
// Reads the length on the phone, so a video that is too long is caught before it uploads.
function readVideo(file){
 return new Promise(resolve=>{
  const video=document.createElement('video'),url=URL.createObjectURL(file);video.preload='metadata';video.muted=true;
  const finish=info=>{clearTimeout(timer);URL.revokeObjectURL(url);resolve(info)},timer=setTimeout(()=>finish(null),6000);
  video.onloadedmetadata=()=>finish({seconds:video.duration});video.onerror=()=>finish(null);video.src=url;
 });
}
async function videoProblem(file,kind){
 const limit=videoLimits[kind];
 if(!file?.size)return 'Choose a video first.';
 if(file.size>limit.megabytes*1024*1024)return `This video is ${Math.ceil(file.size/1048576)} MB. The limit is ${limit.megabytes} MB, so record a shorter one or lower your camera’s video quality.`;
 const info=await readVideo(file);
 if(info&&Number.isFinite(info.seconds)&&info.seconds>limit.seconds+.5)return `This video is ${clock(info.seconds)} long. The limit is ${clock(limit.seconds)}.`;
 return '';
}
function openComposer(topic=''){
 if(!storageKey)return joinSheet('You need an account to post a video.');
 const kinds=teaches()?`<fieldset><legend>Type</legend><div class="segments">${[['short','Short video'],['long','Long lesson']].map(([id,name],i)=>`<label><input type="radio" name="kind" value="${id}" ${i?'':'checked'}><span>${name}</span></label>`).join('')}</div></fieldset>`:'<input type="hidden" name="kind" value="short">';
 openModal(sheetHeader('Post a video')+`<form id="videoPostForm" class="form">
 <div class="source-pick"><button type="button" id="recordVideo">${glyph('video',28)}<strong>Record</strong></button><button type="button" id="galleryVideo">${glyph('images',28)}<strong>Choose from gallery</strong></button></div>
 <p id="fileChoice" class="picked" hidden></p>
 <input id="videoFile" name="video" type="file" accept="video/mp4,.mp4" class="visually-hidden" tabindex="-1" aria-label="MP4 video">
 <label for="videoTitle">Title</label><input id="videoTitle" name="title" required maxlength="100" placeholder="${esc(skill(topic)?.idea||'What will people learn?')}">
 ${kinds}
 <fieldset><legend>Skill</legend><div class="chips wrap">${skills.map((item,i)=>`<label class="chip"><input type="radio" name="skill" value="${item.id}" ${(topic?item.id===topic:!i)?'checked':''}>${glyph(item.glyph,18)}${item.name}</label>`).join('')}</div></fieldset>
 <label class="check"><input type="checkbox" required><span>This is my video, or I have permission to post it. It follows the <a href="/privacy.html#rules">community rules</a>.</span></label>
 <progress id="uploadBar" max="100" value="0" hidden></progress><p id="videoPostStatus" class="status" role="status"></p>
 <button class="btn primary wide" type="submit">Post video</button><p class="hint" id="videoLimitHint">${videoLimits.short.text} We check every video before it goes live.</p></form>`);
 const form=document.getElementById('videoPostForm'),file=document.getElementById('videoFile'),choice=document.getElementById('fileChoice');
 const kind=()=>new FormData(form).get('kind');
 const choose=camera=>{
  if(camera)file.setAttribute('capture','environment');else file.removeAttribute('capture');
  window.CoskiApp?.limit?.(videoLimits[kind()].seconds,videoLimits[kind()].megabytes);file.click();
 };
 const check=async()=>{
  const picked=file.files[0];choice.hidden=!picked;if(!picked)return;
  form.dataset.draft='';choice.className='picked';choice.textContent=picked.name;
  const problem=await videoProblem(picked,kind());
  if(file.files[0]===picked){choice.textContent=problem||picked.name;choice.classList.toggle('bad',Boolean(problem))}
 };
 document.getElementById('recordVideo').onclick=()=>choose(true);
 document.getElementById('galleryVideo').onclick=()=>choose(false);
 file.onchange=check;
 form.addEventListener('change',event=>{if(event.target.name==='kind'){document.getElementById('videoLimitHint').textContent=videoLimits[kind()].text+' We check every video before it goes live.';check()}});
 document.getElementById('videoTitle').oninput=()=>{form.dataset.draft=''};
}
addEventListener('beforeunload',event=>{if(videoBusy||courseUploadBusy)event.preventDefault()});
function loadCommunityVideos(reset=true){
 if(videoLoading&&feedKey===currentFeedKey())return pendingFeed;
 pendingFeed=fetchVideoPage(reset);
 return pendingFeed;
}
async function fetchVideoPage(reset){
 const key=currentFeedKey(),request=++feedRequest;
 if(key!==feedKey){feedKey=key;reset=true;communityVideos=[];videoHasMore=false;}
 if(reset)videoFeedError='';
 videoLoading=true;const nextPage=reset?1:videoPage+1;
 try{
  const r=await fetch(`/api/videos?page=${nextPage}${key?'&'+key:''}`);if(!r.ok)throw Error();const data=await r.json();
  if(request!==feedRequest)return pendingFeed;
  const known=new Set(reset?[]:communityVideos.map(video=>video.id));
  communityVideos=[...(reset?[]:communityVideos),...data.videos.filter(video=>!known.has(video.id))];
  fetchedAt=Date.now();videoPage=nextPage;videoHasMore=Boolean(data.hasMore);videoFeedError='';moreFailedAt=0;
 }catch{
  if(request!==feedRequest)return pendingFeed;
  // Keep the current list on screen. Rendering here would restart playback and request the page again.
  if(!reset){videoLoading=false;moreFailedAt=Date.now();notify('More videos could not load. Try again shortly.');return}
  videoFeedError='Videos are temporarily unavailable. Please refresh to try again.';
 }
 videoLoading=false;updateFeed();
}
async function uploadVideoFile({file,title,kind,skill:videoSkill,courseId='',status}){
 const problem=await videoProblem(file,kind);if(problem)throw Error(problem);
 const bar=status.closest('form')?.querySelector('progress');
 status.textContent='Preparing upload…';
 const r=await fetch('/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'prepare',title,kind,skill:videoSkill,courseId,size:file.size})});
 const prepared=await r.json();if(!r.ok)throw Error(prepared.error);
 status.textContent='Uploading. Keep COSKI open.';if(bar)bar.hidden=false;
 await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('PUT',prepared.uploadUrl);xhr.setRequestHeader('Content-Type','video/mp4');xhr.upload.onprogress=e=>{if(!e.lengthComputable)return;const done=Math.round(e.loaded/e.total*100);status.textContent=`Uploading ${done}%`;if(bar)bar.value=done;};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error('Upload failed. Please try again.'));xhr.onerror=()=>reject(Error('Connection interrupted. Please try again.'));xhr.send(file);});
 status.textContent='Almost done…';
 const done=await fetch('/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'publish',id:prepared.id})});
 const result=await done.json();if(!done.ok)throw Error(result.error);
 return prepared.id;
}
document.addEventListener('submit',async event=>{
 if(event.target.id!=='videoPostForm')return;
 event.preventDefault();if(videoBusy)return;
 const form=event.target,status=form.querySelector('[role=status]'),button=form.querySelector('button[type=submit]');
 const data=new FormData(form);
 videoBusy=true;button.disabled=true;window.CoskiApp?.busy?.(true);
 try{
  const id=await uploadVideoFile({file:data.get('video'),title:data.get('title'),kind:data.get('kind'),skill:data.get('skill'),status});
  form.reset();delete form.dataset.draft;document.getElementById('fileChoice').hidden=true;
  status.textContent='Posted. We’re checking it now, and this will update by itself.';notify('Posted. We’re checking it now.');watchUpload(id,status);
 }catch(error){status.textContent=error.message}finally{videoBusy=false;button.disabled=false;form.querySelector('progress').hidden=true;window.CoskiApp?.busy?.(false)}
});
