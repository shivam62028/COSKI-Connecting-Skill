let courseCatalog=[],courseCatalogLoading=false,courseCatalogError='',courseUploadBusy=false;

function coursesPage(){
 const canTeach=['tutor','both'].includes(state.role);
 const listings=courseCatalog.map(course=>{
  const category=skill(course.skill)||skill('other');
  const ownCourse=canTeach&&(state.courses||[]).some(own=>own.id===course.id);
  const lessons=(course.lessons||[]).map((lesson,index)=>`<button class="btn light" type="button" data-course-video="${esc(lesson.id)}">▶ Lesson ${index+1}: ${esc(lesson.title)} · ${Math.ceil(Number(lesson.duration)||0)}s</button>`).join(' ');
  return `<article class="card course-card"><div class="skill-icon" style="background:${category.color}">${category.icon}</div><span class="eyebrow">${esc(category.name)}</span><h3>${esc(course.title)}</h3><p>${esc(course.description)}</p><div class="course-footer"><span>By ${esc(course.tutorName)}</span><strong>₹${Number(course.price).toLocaleString('en-IN')}</strong></div>${lessons?`<div class="course-lessons"><strong>Video lessons</strong><p>${lessons}</p></div>`:'<p class="mini-note">No video lessons published yet.</p>'}${ownCourse?`<button class="btn outline" type="button" data-add-course-video="${esc(course.id)}">+ Add long video</button>`:''}<p class="mini-note">Video lessons are public after screening. Checkout and enrollment are not available yet.</p></article>`;
 }).join('');
 return `<div class="page-head"><div><div class="eyebrow">MADE BY TUTORS</div><h1>Courses</h1><p>Courses and video lessons created by COSKI tutors.</p></div></div>${courseCatalogError?`<div class="empty">${courseCatalogError}<p><button class="btn light" id="retryCourses">Retry</button></p></div>`:`<div class="grid course-grid">${listings||`<div class="empty"><strong>${courseCatalogLoading?'Loading courses…':'No tutor courses yet'}</strong>When a tutor publishes a course, it will appear here.</div>`}</div>`}${canTeach?`<div class="section-title"><div><h2>Publish your course</h2><p>Add a long video lesson now, or add lessons later.</p></div></div>${courseFormMarkup()}`:''}`;
}

function courseFormMarkup() {
  return `<form id="courseForm" class="card profile-panel">
    <label for="courseSkill">Skill</label>
    <select id="courseSkill" name="skill" required>${skills.map(item=>`<option value="${item.id}" ${item.id===state.tutorProfile?.skill?'selected':''}>${item.name}</option>`).join('')}</select>
    <label for="courseTitle">Course title</label>
    <input id="courseTitle" name="title" maxlength="100" required>
    <label for="courseDescription">What does your course cover?</label>
    <textarea id="courseDescription" name="description" maxlength="500" required></textarea>
    <label for="coursePrice">Price in INR (enter 0 for a free course)</label>
    <input id="coursePrice" name="price" type="number" min="0" max="100000" step="1" required>
    <details class="first-lesson">
    <summary>Add a video lesson (optional)</summary>
    <label for="courseVideoTitle">Lesson title</label>
    <input id="courseVideoTitle" name="videoTitle" maxlength="100" placeholder="Introduction to your course">
    <label for="courseVideoFile">MP4 file, up to 20 minutes and 200 MB</label>
    <input id="courseVideoFile" name="video" type="file" accept="video/mp4,.mp4">
    <label><input type="checkbox" name="rights" value="yes"> I own this video or have permission to share it.</label>
    </details>
    <button class="btn orange" type="submit">Publish course</button>
    <p id="courseStatus" role="status"></p>
    <p class="mini-note">Uploaded lessons are public after screening. Payments and enrollment are not available yet.</p></form>`;
}

function openCourseCreator() {
  openModal(`<div class="modal-header">
    <h2>New course</h2>
    <button class="close" data-action="close-modal" aria-label="Close">&times;</button>
  </div>${courseFormMarkup()}`);
  document.getElementById('courseTitle').focus();
}

async function loadCourseCatalog(){
 if(courseCatalogLoading)return;
 courseCatalogLoading=true;courseCatalogError='';
 try{const response=await fetch('/api/courses');if(!response.ok)throw Error();courseCatalog=(await response.json()).courses||[]}
 catch{courseCatalogError='Could not load course listings.'}
 finally{courseCatalogLoading=false;if(page==='courses')render()}
}

function openCourseLessonForm(course){
 openModal(`<div class="modal-header"><h2>Add a video to ${esc(course.title)}</h2><button class="close" data-action="close-modal" aria-label="Close">&times;</button></div><form id="courseLessonForm" class="profile-panel"><label for="lessonTitle">Lesson title</label><input id="lessonTitle" name="title" maxlength="100" required><label for="lessonFile">Long MP4 video, up to 20 minutes and 200 MB</label><input id="lessonFile" name="video" type="file" accept="video/mp4,.mp4" required><label><input type="checkbox" name="rights" value="yes" required> I own this video or have permission to share it.</label><button class="btn orange" type="submit">Upload lesson</button><p role="status"></p><p class="mini-note">The lesson will appear in this course after screening. It will be public; paid enrollment is not available yet.</p></form>`);
 document.getElementById('courseLessonForm').dataset.courseId=course.id;
}

document.addEventListener('click',async event=>{
 if(event.target.closest('#retryCourses'))return loadCourseCatalog();
 const add=event.target.closest('[data-add-course-video]');
 if(add){const course=courseCatalog.find(item=>item.id===add.dataset.addCourseVideo&&(state.courses||[]).some(own=>own.id===item.id));if(course)openCourseLessonForm(course);return}
 const play=event.target.closest('[data-course-video]');
 if(!play)return;
 play.disabled=true;
 try{
  const response=await fetch(`/api/videos?video=${encodeURIComponent(play.dataset.courseVideo)}`);
  const data=await response.json();if(!response.ok)throw Error(data.error||'Lesson unavailable.');
  openModal(`<div class="modal-header"><h2>${esc(data.video.title)}</h2><button class="close" data-action="close-modal" aria-label="Close">&times;</button></div><video controls playsinline autoplay style="width:100%;max-height:70vh" src="${esc(data.video.url)}"></video>`);
 }catch(error){notify(error.message)}finally{play.disabled=false}
});

document.addEventListener('submit',async event=>{
 if(!['courseForm','courseLessonForm'].includes(event.target.id))return;
 event.preventDefault();if(courseUploadBusy)return;
 if(!['tutor','both'].includes(state.role))return notify('Choose Tutor in your profile first.');
 const form=event.target,data=new FormData(form),status=form.querySelector('[role=status]'),button=form.querySelector('button[type=submit]');
 courseUploadBusy=true;button.disabled=true;
 try{
  if(form.id==='courseForm'){
   const title=String(data.get('title')||'').trim(),description=String(data.get('description')||'').trim(),file=data.get('video');
   if(!title||!description)throw Error('Enter a title and description.');
   if((state.courses||[]).length>=10)throw Error('You can publish up to ten courses.');
   if(file?.size&&data.get('rights')!=='yes')throw Error('Confirm that you have permission to share this video.');
   const course={id:crypto.randomUUID(),skill:String(data.get('skill')),title,description,price:Number(data.get('price'))};
   const previous=state.courses;
   state.courses=[...(state.courses||[]),course];
   status.textContent='Saving course…';
   try{await saveNow()}catch(error){state.courses=previous;throw error}
   if(file?.size){
    try{
     await uploadVideoFile({file,title:String(data.get('videoTitle')||'').trim()||title,kind:'long',skill:course.skill,courseId:course.id,status});
     notify('Course created. Video lesson is screening.');
    } catch (error) {
      notify(`Course saved. Video upload failed. ${error.message}`);
    }
   }else notify('Course created. Add a video lesson whenever you are ready.');
   if (form.isConnected && modalRoot.contains(form)) closeModal();
   if (page === 'profile') render();
   else if (page === 'courses') await loadCourseCatalog();
  }else{
   const course=(state.courses||[]).find(item=>item.id===form.dataset.courseId);
   if(!course)throw Error('Course unavailable. Reload and try again.');
   if(data.get('rights')!=='yes')throw Error('Confirm that you have permission to share this video.');
   await uploadVideoFile({file:data.get('video'),title:String(data.get('title')||'').trim(),kind:'long',skill:course.skill,courseId:course.id,status});
   status.textContent='Uploaded. This lesson will appear in your course after screening.';
   form.reset();
   notify('Lesson uploaded. Screening in progress.');
  }
 }catch(error){status.textContent=error.message}finally{courseUploadBusy=false;if(button.isConnected)button.disabled=false}
});
