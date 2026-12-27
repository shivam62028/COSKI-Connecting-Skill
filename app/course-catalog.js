let courseCatalog=[],courseCatalogLoading=false,courseCatalogError='',courseUploadBusy=false;

function coursesPage(){
 const listings=courseCatalog.map(course=>{
  const topic=skill(course.skill)||skill('other');
  const ownCourse=teaches()&&(state.courses||[]).some(own=>own.id===course.id);
  const lessons=(course.lessons||[]).map(lesson=>`<button type="button" data-course-video="${esc(lesson.id)}"><span class="play-ring small"></span><span>${esc(lesson.title)}</span><small>${clock(lesson.duration)}</small></button>`).join('');
  return `<article class="course" style="${tint(topic)}"><div class="course-top">${glyph(topic.glyph,30)}<strong>${Number(course.price)?rupees(course.price):'Free'}</strong></div><h2>${esc(course.title)}</h2><p>${esc(course.description)}</p><p class="by">${esc(course.tutorName)}</p>${lessons?`<div class="rows">${lessons}</div>`:'<p class="hint">No published lessons yet.</p>'}${ownCourse?`<button class="btn" type="button" data-add-course-video="${esc(course.id)}">${glyph('plus')}Add a lesson</button>`:''}</article>`;
 }).join('');
 const body=courseCatalogError?emptyState(courseCatalogError,'Check your connection and try again.','<button class="btn" id="retryCourses">Try again</button>')
  :listings?`<p class="lead">Published lessons are free to watch. Prices are for display only.</p><div class="courses">${listings}</div>`
  :courseCatalogLoading?'<div class="loading"><span class="ring"></span></div>':emptyState('No courses yet','Courses appear here once a tutor publishes one.');
 const publish=teaches()?`<details class="publish"><summary>${glyph('plus')}Publish a course</summary><form id="courseForm" class="form"><label for="courseSkill">Skill</label><select id="courseSkill" name="skill" required>${skills.map(item=>`<option value="${item.id}">${item.name}</option>`).join('')}</select><label for="courseTitle">Course title</label><input id="courseTitle" name="title" maxlength="100" required><label for="courseDescription">What will people learn?</label><textarea id="courseDescription" name="description" maxlength="500" required></textarea><label for="coursePrice">Price (₹)</label><input id="coursePrice" name="price" type="number" inputmode="numeric" min="0" max="100000" step="1" required><label for="courseVideoTitle">First lesson title (optional)</label><input id="courseVideoTitle" name="videoTitle" maxlength="100"><label for="courseVideoFile">First lesson video (optional)</label><input id="courseVideoFile" name="video" type="file" accept="video/mp4,.mp4"><p class="hint">MP4, up to 20 minutes and 200 MB. Lessons are public once checked.</p><label class="check"><input type="checkbox" name="rights" value="yes"><span>I own this video or have permission to share it.</span></label><progress max="100" value="0" hidden></progress><p id="courseStatus" class="status" role="status"></p><button class="btn primary" type="submit">Publish course</button></form></details>`:'';
 return `<div class="page-head"><h1>Learn</h1></div>${learnTabs()}${developmentStatus("Enrollment and checkout")}${body}${publish}`;
}

async function loadCourseCatalog(){
 if(courseCatalogLoading)return;
 courseCatalogLoading=true;courseCatalogError='';
 try{const response=await fetch('/api/courses');if(!response.ok)throw Error();courseCatalog=(await response.json()).courses||[]}
 catch{courseCatalogError='Could not load course listings.'}
 finally{courseCatalogLoading=false;if(page==='courses')render()}
}

function openCourseLessonForm(course){
 openModal(sheetHeader('Add a lesson')+`<p>${esc(course.title)}</p><form id="courseLessonForm" class="form"><label for="lessonTitle">Lesson title</label><input id="lessonTitle" name="title" maxlength="100" required><label for="lessonFile">Video</label><input id="lessonFile" name="video" type="file" accept="video/mp4,.mp4" required><p class="hint">MP4, up to 20 minutes and 200 MB. It is public once checked.</p><label class="check"><input type="checkbox" name="rights" value="yes" required><span>I own this video or have permission to share it.</span></label><progress max="100" value="0" hidden></progress><p class="status" role="status"></p><button class="btn primary wide" type="submit">Upload lesson</button></form>`);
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
  const data=await response.json();if(!response.ok)throw Error(response.status>=500?'Lesson playback is temporarily unavailable.':data.error||'Lesson unavailable.');
  openModal(sheetHeader(esc(data.video.title))+`<video class="lesson-video" controls playsinline autoplay src="${esc(data.video.url)}"></video>`);
  showPlaybackStatus(modalRoot.querySelector("video"));
 }catch(error){notify(error.message)}finally{play.disabled=false}
});

document.addEventListener('submit',async event=>{
 if(!['courseForm','courseLessonForm'].includes(event.target.id))return;
 event.preventDefault();if(courseUploadBusy)return;
 if(!teaches())return notify('Choose “I’m here to teach” in your profile first.');
 const form=event.target,data=new FormData(form),status=form.querySelector('[role=status]'),button=form.querySelector('button[type=submit]');
 courseUploadBusy=true;button.disabled=true;window.CoskiApp?.busy?.(true);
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
     await uploadVideoFile({file,title:String(data.get('videoTitle')||'').trim()||`${title} — lesson 1`,kind:'long',skill:course.skill,courseId:course.id,status});
     notify('Course published. We’re checking the lesson.');
    }catch(error){notify(`Course published, but the video did not upload: ${error.message}`);await loadCourseCatalog();return}
   }else notify('Course published');
   await loadCourseCatalog();
  }else{
   const course=(state.courses||[]).find(item=>item.id===form.dataset.courseId);
   if(!course)throw Error('Course unavailable. Reload and try again.');
   if(data.get('rights')!=='yes')throw Error('Confirm that you have permission to share this video.');
   await uploadVideoFile({file:data.get('video'),title:String(data.get('title')||'').trim(),kind:'long',skill:course.skill,courseId:course.id,status});
   status.textContent='Uploaded. The lesson appears in your course once checked.';
   notify('Lesson uploaded. We’re checking it now.');
  }
 }catch(error){status.textContent=error.message}finally{courseUploadBusy=false;window.CoskiApp?.busy?.(false);if(button.isConnected)button.disabled=false}
});
