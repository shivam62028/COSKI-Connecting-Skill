function tutorDashboard(){
 const courses=state.courses||[];
 const initials=state.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('');
 const offer=state.tutorProfile||{};
 const cards=courses.map(course=>`<article class="card tutor-course"><small>${esc(skill(course.skill)?.name||'Course')}</small><h3>${esc(course.title)}</h3><p>${esc(course.description)}</p><strong>${Number(course.price)?'₹'+Number(course.price).toLocaleString('en-IN'):'Free'}</strong><button class="btn light" data-profile-lesson="${esc(course.id)}">Add video lesson</button></article>`).join('');
 return `<section class="tutor-dashboard"><header class="tutor-cover"><div class="tutor-initials">${esc(initials||'T')}</div><div><small>${esc(skill(offer.skill)?.name||'COSKI')} tutor</small><h1>${esc(state.name)}</h1>${offer.headline?`<strong>${esc(offer.headline)}</strong>`:''}<p>${esc(state.bio||offer.about||'')}</p></div></header>
 <div class="tutor-actions"><button class="btn orange" data-page="courses">Create course</button><button class="btn light" id="myVideos">My uploads</button><button class="btn light" data-page="studio">Tutor Studio</button></div>
 <details><summary>Edit profile and account settings</summary>${editProfilePage()}</details>
 <h2>Teaching activity</h2><div id="tutorMetrics" aria-live="polite">Loading activity…</div>
 <h2>My courses <small>(${courses.length})</small></h2><div class="grid course-grid">${cards||'<p>Create your first course to start adding lessons.</p>'}</div>
 <h2>Earnings</h2><div class="card"><strong>No payouts recorded</strong><p>COSKI does not yet process course payments or track paid enrollments.</p></div></section>`;
}
async function loadTutorMetrics(){
 const panel=document.getElementById('tutorMetrics');
 if(!panel)return;
 try{
  const response=await fetch('/api/profile?view=insights',{cache:'no-store'});
  if(!response.ok)throw Error();
  const stats=await response.json();
  const labels={audience:'Members engaged',published:'Published videos',connections:'Connections',likes:'Likes',comments:'Comments',shares:'In-app shares',members:'Total COSKI members'};
  panel.innerHTML='<dl class="tutor-numbers">'+Object.entries(labels).map(([key,label])=>`<div><dt>${label}</dt><dd>${Number(stats[key]).toLocaleString('en-IN')}</dd></div>`).join('')+'</dl><p class="mini-note">Members engaged counts distinct other members who liked, commented on, or shared your videos.</p>';
 }catch{panel.innerHTML='Activity could not load. <button class="text-link" data-reload-insights>Retry</button>'}
}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-reload-insights]'))loadTutorMetrics();
 const add=event.target.closest('[data-profile-lesson]');
 if(add){const course=state.courses.find(item=>item.id===add.dataset.profileLesson);if(course)openCourseLessonForm(course)}
});
