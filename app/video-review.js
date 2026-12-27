let videoPermissions;
async function moderation(action, fields={}) {
 return featureRequest(action==='report'?'Reporting':'Video review','/api/videos',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})
 });
}
function showReviewAccess(){
 const button=document.querySelector('#reviewVideos');
 if(button)button.hidden=!videoPermissions?.reviewer;
}
async function loadReviewAccess(){
 try{
  videoPermissions=await moderation('permissions');
  showReviewAccess();
 }catch{notify('Video reporting is temporarily unavailable. Please reload.')}
}
function reasonMenu(){
 return `<select name="reason" required aria-label="Reason"><option value="">Choose a reason</option>${videoPermissions.reasons.map(r=>`<option>${esc(r)}</option>`).join('')}</select>`;
}
async function showQueue(){
 const {videos}=await moderation('queue');
 openModal(sheetHeader('Video review')+`<div id="reviewList">${videos.map((v,i)=>`
 <article data-index="${i}"><strong>${esc(v.title)}</strong>
 <p>${esc(v.creator)} · ${Math.ceil(v.duration)}s · ${v.status==='scanning'?'Screening in progress':'Needs review'}</p>
 ${v.scan&&v.scan!=='Clear'?`<p>Scanner: ${esc(v.scan)}</p>`:''}
 ${v.report?`<p>Reported for ${esc(v.report)}</p>`:''}
 <button class="btn" data-preview>Watch and review</button>
 <form>${reasonMenu()}<button class="btn" type="submit">Reject</button></form></article>`).join('')||'<p>No videos are waiting for review.</p>'}</div>`);
 const list=document.querySelector('#reviewList');
 for(const row of list.querySelectorAll('article')){
  const {id,version}=videos[row.dataset.index];
  row.querySelector('form').onsubmit=async e=>{
   e.preventDefault();
   await applyDecision('reject',{id,reason:e.target.elements.reason.value});
  };
  row.querySelector('[data-preview]').onclick=async e=>{
   const button=e.currentTarget;
   button.disabled=true;
   try{
    const {url}=await moderation('preview',{id});
    button.outerHTML=`<video controls playsinline preload="metadata" src="${esc(url)}"></video>
    <p>Review the full video, speech, captions, title and creator. Reject sexual content, exploitation, harassment, illegal promotions, fraud and unrelated material. Escalate suspected child abuse without downloading or forwarding it.</p>
    <label><input type="checkbox"> I reviewed this lesson and approve it for COSKI.</label>
    <button disabled class="btn primary" data-approve>Approve</button>`;
    const approve=row.querySelector('[data-approve]');
    row.querySelector('input').onchange=e=>approve.disabled=!e.target.checked;
    approve.onclick=()=>applyDecision('approve',{id,checked:true,version});
   }catch(error){button.disabled=false;notify(error.message)}
  };
 }
}
async function applyDecision(action,fields){
 try{
  await moderation(action,fields);
  closeModal(true);
  if(videoLoading)await pendingFeed;
  await loadCommunityVideos();
  if(action!=='report')await showQueue();
  notify(action==='report'?'Video sent for review':action==='approve'?'Approved':'Rejected');
 }catch(error){notify(error.message)}
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('#reviewVideos,[data-report]');
 if(!button)return;
 try{
  if(button.id==='reviewVideos')return await showQueue();
  if(!storageKey)return joinSheet('You need an account to report a video.');
  if(!videoPermissions)await loadReviewAccess();
  if(!videoPermissions)return;
  openModal(sheetHeader('Report video')+`<p>A reviewer will look at it.</p><form id="reportVideo" class="form"><label>Reason${reasonMenu()}</label><button class="btn primary wide">Send report</button></form>`);
  document.querySelector('#reportVideo').onsubmit=event=>{
   event.preventDefault();
   applyDecision('report',{id:button.dataset.report,reason:event.target.elements.reason.value});
  };
 }catch(error){notify(error.message)}
});
