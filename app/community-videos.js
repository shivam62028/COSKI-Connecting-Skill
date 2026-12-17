let communityVideos=[],videoFeedError='',videoBusy=false,videoLoading=false,videoPage=0,videoHasMore=false;
let fetchedAt=0, pendingFeed;
function feedItems(){
 const mixed=[];
 for(let i=0;i<Math.max(shorts.length,communityVideos.length);i++){
  if(shorts[i])mixed.push(shorts[i]);
  if(communityVideos[i]&&!state.blockedCreators?.includes(communityVideos[i].creatorKey))mixed.push(communityVideos[i]);
 }
 return mixed.filter(v=>filter==='All'||(filter==='Shorts'&&v.kind!=='long')||
  (filter==='Tutor lessons'&&v.kind==='long')||(filter==='Community'&&v.url)||
  (!v.url&&skill(v.skill).name===filter));
}
function queueMarkup(){
 const list=window.currentShortList;
 const next=list.slice(shortIndex+1).concat(list.slice(0,shortIndex));
 return (next.length?'<h3>Up next</h3>':'')+next.slice(0,5).map(v=>
  `<button class="next-item" data-feed-id="${esc(v.id)}"><span>${v.url?glyph('video'):v.icon}</span><span>${esc(v.title)}<br><small>${v.url?esc(v.creator):skill(v.skill).name}</small></span></button>`).join('')+
  (videoLoading?'<p role="status">Loading community videos...</p>':videoFeedError?'<button class="text-link" data-retry>Community videos unavailable. Retry</button>':videoHasMore?'<button class="btn" id="loadMoreVideos">Load more videos</button>':'');
}
function shortsPage(){
 if(!videoLoading&&!videoFeedError&&Date.now()-fetchedAt>300000)loadCommunityVideos();
 const list=window.currentShortList=feedItems();
 shortIndex=Math.max(0,Math.min(shortIndex,list.length-1));
 const s=list[shortIndex];
 const head=`<div class="page-head"><h1>Skill Videos</h1><div class="create-actions"><button class="create" data-create aria-label="Record a video">+ Record</button><button class="more-create" data-gallery aria-label="Choose a video from gallery" title="Choose from gallery">⋯</button></div></div>
 <button id="reviewVideos" class="text-link" ${videoPermissions?.reviewer?"":"hidden"}>Review uploads</button><div class="topics">${['All','Shorts','Community','Tutor lessons',...skills.map(x=>x.name)].map(t=>`<button class="chip ${filter===t?'active':''}" data-filter="${t}">${t}</button>`).join('')}</div>`;
 if(!s)return head+`<div class="empty">${videoLoading?'':videoHasMore?'No matches in the videos loaded so far.':'No videos in this category yet.'}${queueMarkup()}</div>`;
 return head+`<div class="shorts-layout"><div class="player-card"><div class="short-stage">
 <video class="short-video" src="${esc(s.url||'./media/'+s.skill+'.mp4')}" autoplay muted playsinline controls preload="metadata" aria-label="${esc(s.title)} video"></video></div>
 <div class="player-actions"><button data-action="prev-short">Previous</button>
 ${s.url?`<button data-report="${esc(s.id)}">Report</button>`:`<button class="primary"  data-share="${s.id}">Share</button>`}
 <button data-action="next-short">Next</button></div></div>
 <div class="lesson-panel"><div class="card"><span class="eyebrow">${s.url?s.kind==='long'?'TUTOR LESSON':'COMMUNITY SHORT':skill(s.skill).name}</span>
 <h2>${esc(s.title)}</h2><p>By ${esc(s.creator)}</p>
 ${s.creatorKey?`<button class="text-link" data-block="${esc(s.creatorKey)}">Block creator</button>`:''}
 ${s.url?'':`<button class="create" data-drill="${s.id}">Try it yourself</button><h3>Remember this</h3><div class="takeaway">${esc(s.takeaway)}</div><div class="modal-actions" style="margin-top:20px"><button class="btn ${state.saved.includes(s.id)?'light':'outline'}" data-action="save-short" data-id="${s.id}">${state.saved.includes(s.id)?'Saved ✓':'Save lesson'}</button><button class="btn orange" data-action="complete-short" data-id="${s.id}">${state.completed.includes(s.id)?'Completed ✓':'Mark complete'}</button></div>`}</div>
 <div class="next-list" id="feedQueue">${queueMarkup()}</div></div></div>`;
}
function updateFeed(){
 if(page!=='shorts')return;
 const active=window.currentShortList?.[shortIndex];
 const list=feedItems();
 const index=list.findIndex(v=>v.id===active?.id);
 if(index<0){shortIndex=0;render();return}
 window.currentShortList=list;
 shortIndex=index;
 document.getElementById('feedQueue').innerHTML=queueMarkup();
}
document.addEventListener('click',event=>{
 const el=event.target.closest('button');
 if(!el)return;
 if(el.dataset.block&&confirm('Hide all videos by this creator?')){
  state.blockedCreators=[...new Set([...(state.blockedCreators||[]),el.dataset.block])].slice(-250);
  save();shortIndex=0;render();notify('Creator blocked');return;
 }
 if(el.id==='unblockCreators'&&confirm('Unblock all creators?')){
  state.blockedCreators=[];save();render();return;
 }
 if(el.hasAttribute('data-create')||el.hasAttribute('data-gallery')){
  app.querySelector('video')?.pause();
  openComposer(el.hasAttribute('data-gallery')?'gallery':'camera');
 }
 if(el.dataset.feedId){
  shortIndex=window.currentShortList.findIndex(v=>v.id===el.dataset.feedId);
  render();
 }
 if(el.id==='loadMoreVideos'||el.hasAttribute('data-retry'))loadCommunityVideos(!videoHasMore);
});
function openComposer(source='camera'){
 openModal(`<button class="close" aria-label="Close" data-action="close-modal">&times;</button><form id="videoPostForm" class="card profile-panel"><h2>Create a skill video</h2><div class="create-actions"><button type="button" class="create" id="recordVideo">● Record video</button><button type="button" class="more-create" id="galleryVideo" aria-label="Choose a video from gallery" title="Choose from gallery">⋯</button></div><p id="fileChoice">Record a video or use ⋯ to choose one from your gallery.</p><p>Shorts: up to 90 seconds / 30 MB. Tutor lessons: up to 20 minutes / 200 MB. Five uploads per day. Videos stay private while screened.</p><label for="videoTitle">Title</label><input id="videoTitle" name="title" required maxlength="100"><label for="videoKind">Format</label><select id="videoKind" name="kind"><option value="short">Short video — everyone</option>${['tutor','both'].includes(state.role)?'<option value="long">Long lesson — tutors</option>':''}</select><input id="videoFile" name="video" type="file" accept="video/mp4,.mp4" required class="video-file-picker" aria-label="MP4 video"><label><input type="checkbox" required style="width:auto"> I have permission to post this video and agree to the <a href="/privacy.html#rules">community rules</a>.</label><button class="btn orange" type="submit">Submit for screening</button><p id="videoPostStatus" role="status"></p></form>`);
 const file=document.getElementById('videoFile');
 const choose=kind=>{if(kind==='camera')file.setAttribute('capture','environment');else file.removeAttribute('capture');file.click()};
 document.getElementById('recordVideo').onclick=()=>choose('camera');
 document.getElementById('galleryVideo').onclick=()=>choose('gallery');
 file.onchange=()=>{document.getElementById('fileChoice').textContent=file.files[0]?.name||'No video selected';};
 choose(source);
}
function loadCommunityVideos(reset=true){
 if(videoLoading)return pendingFeed;
 pendingFeed=fetchVideoPage(reset);
 return pendingFeed;
}
async function fetchVideoPage(reset){
 videoLoading=true;const nextPage=reset?1:videoPage+1;try{const r=await fetch(`/api/videos?page=${nextPage}`);if(!r.ok)throw Error();const data=await r.json();communityVideos=reset?data.videos:[...communityVideos,...data.videos];fetchedAt=Date.now();videoPage=nextPage;videoHasMore=Boolean(data.hasMore);videoFeedError='';}catch{videoFeedError='Videos could not load. Please refresh to try again.';}finally{videoLoading=false;}updateFeed();}
document.addEventListener('submit',async event=>{if(event.target.id!=='videoPostForm')return;event.preventDefault();if(videoBusy)return;const form=event.target,status=form.querySelector('[role=status]'),button=form.querySelector('button');if(new URLSearchParams(location.search).get('demo')==='1'){status.textContent='Sign in to upload your video.';return;}const data=new FormData(form),file=data.get('video'),kind=data.get('kind');if(!file?.size||file.size>(kind==='short'?30:200)*1024*1024){status.textContent='Choose a video within the size limit.';return;}videoBusy=true;button.disabled=true;try{status.textContent='Preparing upload…';const r=await fetch('/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'prepare',title:data.get('title'),kind,size:file.size})});const prepared=await r.json();if(!r.ok)throw Error(prepared.error);status.textContent='Uploading video. Keep this page open…';await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('PUT',prepared.uploadUrl);xhr.setRequestHeader('Content-Type','video/mp4');xhr.upload.onprogress=e=>{if(e.lengthComputable)status.textContent=`Uploading ${Math.round(e.loaded/e.total*100)}%…`;};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error('Upload failed. Please try again.'));xhr.onerror=()=>reject(Error('Connection interrupted. Please try again.'));xhr.send(file);});status.textContent='Submitting for review…';const done=await fetch('/api/videos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'publish',id:prepared.id})});const result=await done.json();if(!done.ok)throw Error(result.error);form.reset();status.textContent='Queued for AI screening. Your video stays private until cleared.';
 notify('Queued for screening');
 }catch(error){status.textContent=error.message;}finally{videoBusy=false;button.disabled=false;} });
