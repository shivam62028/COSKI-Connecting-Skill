// The teaching part of a tutor's profile page: activity, courses and earnings.
function tutorDashboard(){
 const courses=(state.courses||[]).map(course=>{
  const topic=skill(course.skill)||skill('other');
  return `<article>${skillTile(topic)}<span><strong>${esc(course.title)}</strong><small>${Number(course.price)?rupees(course.price):'Free'}</small></span><button class="btn small" data-profile-lesson="${esc(course.id)}" aria-label="Add a lesson to ${esc(course.title)}">${glyph('plus',18)}Lesson</button><div data-tutor-course="${esc(course.id)}"></div></article>`;
 }).join('');
 return `<h2 class="section">Teaching activity</h2><div id="tutorMetrics" aria-live="polite"><p class="lead">Loading activity…</p></div>
 <div class="section-row"><h2 class="section">My courses</h2><button class="text-link" data-page="courses">Publish a course</button></div>${courses?`<div class="rows">${courses}</div>`:'<p class="lead">Publish your first course, then add lessons to it.</p>'}
 <h2 class="section">Earnings</h2>${developmentStatus('Payments and tutor payouts')}`;
}
async function loadTutorMetrics(){
 const panel=document.getElementById('tutorMetrics');
 if(!panel)return;
 try{
  const response=await fetch('/api/profile?view=insights',{cache:'no-store'});
  if(!response.ok)throw Error();
  const stats=await response.json();
  if (!panel.isConnected) return;
  for (const list of app.querySelectorAll('[data-tutor-course]')) {
   list.innerHTML = (stats.lessons || []).filter(lesson => lesson.courseId === list.dataset.tutorCourse).map(lesson =>
    `<button class="btn small" type="button" data-course-video="${esc(lesson.id)}">▶ ${esc(lesson.title)}</button>`
   ).join('') || '<p class="hint">No live lessons yet.</p>';
  }
  const labels={audience:'Members engaged',published:'Published videos',connections:'Connections',likes:'Likes',comments:'Comments',shares:'Shares in COSKI',members:'Total COSKI members'};
  panel.innerHTML='<dl class="numbers">'+Object.entries(labels).map(([key,label])=>`<div><dt>${label}</dt><dd>${Number(stats[key]).toLocaleString('en-IN')}</dd></div>`).join('')+'</dl><p class="hint">Members engaged are other members who liked, commented on or shared your videos.</p>';
 }catch{panel.innerHTML='<p class="lead">Teaching activity is temporarily unavailable. <button class="text-link" data-reload-insights>Try again</button></p>'}
}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-reload-insights]'))loadTutorMetrics();
 const add=event.target.closest('[data-profile-lesson]');
 if(add){const course=state.courses.find(item=>item.id===add.dataset.profileLesson);if(course)openCourseLessonForm(course)}
});
