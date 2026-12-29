async function openMemberOverview(kind, id) {
 const params=new URLSearchParams({view:'member',[kind]:id});
 openModal(sheetHeader('Profile overview')+'<p id="memberOverview" role="status">Loading profile…</p>');
 const target=modalRoot.querySelector('#memberOverview');
 try {
  const {member,relationship={status:'guest'}}=await featureRequest('Profile overview','/api/profile?'+params);
  if(!target.isConnected)return;
  const role={learner:'Learner',tutor:'Tutor',both:'Learner and tutor'}[member.role]||'COSKI member';
  const interests=member.interests.map(id=>skill(id)).filter(Boolean);
  const teaching=member.teaching;
  const topic=skill(teaching?.skill);
  target.outerHTML=`<section class="member-overview">
   <div class="member-identity">${avatar(member.name)}<div><h3>${esc(member.name)}</h3><p>${role}</p></div></div>
   <div id="profileConnectionActions"></div>
   <p class="member-bio">${esc(member.bio||'This member hasn’t added a bio yet.')}</p>
   ${interests.length?`<h3>Learning interests</h3><div class="chips wrap">${interests.map(item=>`<span class="chip">${esc(item.name)}</span>`).join('')}</div>`:''}
   ${teaching?.headline?`<h3>Teaching</h3><p><strong>${esc(teaching.headline)}</strong></p>${topic?`<p>${esc(topic.name)}</p>`:''}<p>${esc(teaching.about)}</p>${teaching.price?`<p>Listed session rate · ${rupees(teaching.price)}</p>`:''}`:''}
   ${member.courses.length?`<h3>Course listings</h3><div class="member-course-list">${member.courses.map(course=>`<article><strong>${esc(course.title)}</strong><p>${esc(course.description)}</p><small>${Number(course.price)?rupees(course.price):'Free'}</small></article>`).join('')}</div>`:''}
   ${kind==='connection'?'<button class="btn" type="button" id="backToConversation">Back to Inbox</button>':''}
  </section>`;
  renderProfileConnection(relationship,kind,id);
  modalRoot.querySelector('#backToConversation')?.addEventListener('click',()=>{closeModal();go('network')});
 }catch(error){
  if(target.isConnected)target.textContent=error.message;
 }
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-member-connection],[data-member-video],[data-member-tutor]');
 if(!button)return;
 event.stopPropagation();
 const kind=button.dataset.memberConnection?'connection':button.dataset.memberVideo?'video':'tutor';
 const id=button.dataset.memberConnection||button.dataset.memberVideo||button.dataset.memberTutor;
 openMemberOverview(kind,id);
});
function renderProfileConnection(relationship,kind,id) {
 const area=modalRoot.querySelector('#profileConnectionActions');
 if(!area)return;
 const status=relationship.status;
 if(status==='self') {
  area.innerHTML='<p class="lead">This is your profile.</p>';
  return;
 }
 if(status==='guest') {
  area.innerHTML='<a class="btn primary" href="./signin.html">Sign in to connect</a>';
  return;
 }
 if(status==='outgoing') {
  area.innerHTML='<button type="button" class="btn" disabled>Request sent</button><p class="hint">You can chat and call after they accept.</p>';
  return;
 }
 if(status==='accepted') {
  area.innerHTML='<p class="hint">Connected</p><div class="call-chat-controls"><button type="button" class="btn primary" id="profileMessage">Message</button><button type="button" class="btn" id="profileVoice">Voice call</button><button type="button" class="btn" id="profileVideo">Video call</button></div><p id="profileActionStatus" role="status"></p>';
  for(const [buttonId,mode] of [['profileMessage','chat'],['profileVoice','voice'],['profileVideo','video']]) {
   area.querySelector('#'+buttonId).onclick=async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try {
     await refreshInbox();
     const connection=inbox?.connections.find(item=>item.id===relationship.id&&item.status==='accepted');
     if(!area.isConnected)return;
     if(!connection)throw Error('Could not load the connection. Please try again.');
     if(mode==='chat')openChat(connection);
     else dialCall(connection,mode,button);
    }catch(error){if(area.isConnected)area.querySelector('#profileActionStatus').textContent=error.message}
    finally{button.disabled=false}
   };
  }
  return;
 }
 area.innerHTML='<button type="button" class="btn primary" id="profileConnect">'+(status==='incoming'?'Accept request':'Connect')+'</button><p id="profileActionStatus" role="status"></p>';
 area.querySelector('#profileConnect').onclick=async event=>{
  const button=event.currentTarget;
  button.disabled=true;
  try {
   if(status==='incoming') {
    await socialRequest('accept',{id:relationship.id});
    if(area.isConnected)renderProfileConnection({id:relationship.id,status:'accepted'},kind,id);
   }else{
    const data=await socialRequest('connect',{profile:{kind,id}});
    if(area.isConnected)renderProfileConnection(data.relationship,kind,id);
   }
   await refreshInbox();
  }catch(error){
   if(area.isConnected)area.querySelector('#profileActionStatus').textContent=error.message;
   button.disabled=false;
  }
 };
}
