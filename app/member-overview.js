async function openMemberOverview(kind, id) {
 const params=new URLSearchParams({view:'member',[kind]:id});
 openModal(sheetHeader('Profile overview')+'<p id="memberOverview" role="status">Loading profile…</p>');
 const target=modalRoot.querySelector('#memberOverview');
 try {
  const {member}=await featureRequest('Profile overview','/api/profile?'+params);
  if(!target.isConnected)return;
  const role={learner:'Learner',tutor:'Tutor',both:'Learner and tutor'}[member.role]||'COSKI member';
  const interests=member.interests.map(id=>skill(id)).filter(Boolean);
  const teaching=member.teaching;
  const topic=skill(teaching?.skill);
  target.outerHTML=`<section class="member-overview">
   <div class="member-identity">${avatar(member.name)}<div><h3>${esc(member.name)}</h3><p>${role}</p></div></div>
   <p class="member-bio">${esc(member.bio||'This member hasn’t added a bio yet.')}</p>
   ${interests.length?`<h3>Learning interests</h3><div class="chips wrap">${interests.map(item=>`<span class="chip">${esc(item.name)}</span>`).join('')}</div>`:''}
   ${teaching?.headline?`<h3>Teaching</h3><p><strong>${esc(teaching.headline)}</strong></p>${topic?`<p>${esc(topic.name)}</p>`:''}<p>${esc(teaching.about)}</p>${teaching.price?`<p>Listed session rate · ${rupees(teaching.price)}</p>`:''}`:''}
   ${member.courses.length?`<h3>Course listings</h3><div class="member-course-list">${member.courses.map(course=>`<article><strong>${esc(course.title)}</strong><p>${esc(course.description)}</p><small>${Number(course.price)?rupees(course.price):'Free'}</small></article>`).join('')}</div>`:''}
   ${kind==='connection'?'<button class="btn" type="button" id="backToConversation">Back to Inbox</button>':''}
  </section>`;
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
