let courseCatalog=[],courseCatalogLoading=false,courseCatalogError='';
function coursesPage(){
 const canTeach=['tutor','both'].includes(state.role);
 const listings=courseCatalog.map(course=>{
  const category=skill(course.skill)||skill('other');
  return `<article class="card course-card"><div class="skill-icon" style="background:${category.color}">${category.icon}</div><span class="eyebrow">${esc(category.name)}</span><h3>${esc(course.title)}</h3><p>${esc(course.description)}</p><div class="course-footer"><span>By ${esc(course.tutorName)}</span><strong>₹${Number(course.price).toLocaleString('en-IN')}</strong></div><p class="mini-note">Contact and checkout are being built.</p></article>`;
 }).join('');
 return `<div class="page-head"><div><div class="eyebrow">MADE BY TUTORS</div><h1>Courses</h1><p>Listings written by COSKI tutors.</p></div></div>${courseCatalogError?`<div class="empty">${courseCatalogError}<p><button class="btn light" id="retryCourses">Retry</button></p></div>`:`<div class="grid course-grid">${listings||`<div class="empty"><strong>${courseCatalogLoading?'Loading courses…':'No tutor courses yet'}</strong>When a tutor publishes a course listing, it will appear here.</div>`}</div>`}${canTeach?`<div class="section-title"><div><h2>Publish your course</h2><p>Tell learners what you will teach.</p></div></div><form id="courseForm" class="card profile-panel"><label for="courseSkill">Skill</label><select id="courseSkill" name="skill" required>${skills.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select><label for="courseTitle">Course title</label><input id="courseTitle" name="title" maxlength="100" required><label for="courseDescription">What does your course cover?</label><textarea id="courseDescription" name="description" maxlength="500" required></textarea><label for="coursePrice">Price in INR</label><input id="coursePrice" name="price" type="number" min="0" max="100000" step="1" required><button class="btn orange" type="submit">Publish listing</button><p class="mini-note">Listings are visible to members. Checkout and enrollment are not available yet.</p></form>`:''}`;
}
async function loadCourseCatalog(){
 if(courseCatalogLoading)return;
 courseCatalogLoading=true;courseCatalogError='';
 try{const response=await fetch('/api/courses');if(!response.ok)throw Error();courseCatalog=(await response.json()).courses||[]}
 catch{courseCatalogError='Could not load course listings.'}
 finally{courseCatalogLoading=false;if(page==='courses')render()}
}
document.addEventListener('click',event=>{if(event.target.closest('#retryCourses'))loadCourseCatalog()});
document.addEventListener('submit',async event=>{
 if(event.target.id!=='courseForm')return;
 event.preventDefault();
 if(!['tutor','both'].includes(state.role))return notify('Choose Tutor in your profile first.');
 const data=new FormData(event.target),title=String(data.get('title')||'').trim(),description=String(data.get('description')||'').trim();
 if(!title||!description)return;
 const course={id:crypto.randomUUID(),skill:String(data.get('skill')),title,description,price:Number(data.get('price'))};
 const previous=state.courses;
 state.courses=[...(state.courses||[]),course].slice(-10);
 try{await saveNow();courseCatalog=[{...course,tutorName:state.name},...courseCatalog];render();notify('Course listing published')}
 catch(error){state.courses=previous;notify(error.message)}
});
