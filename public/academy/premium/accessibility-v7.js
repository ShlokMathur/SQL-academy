/* Accessibility enhancement for the existing Academy, without replacing its routes or data. */
(function(){
 'use strict';
 if(window.__academyAccessibilityV7)return;
 const screen=document.getElementById('screen'), nav=document.getElementById('nav'), sidebar=document.getElementById('sidebar'), toggle=document.getElementById('menuToggle'), badge=document.getElementById('saveBadge');
 if(!screen||!nav||!sidebar||!toggle)return;
 window.__academyAccessibilityV7=true;
 const mobile=window.matchMedia('(max-width: 760px)');
 nav.setAttribute('aria-label','Academy learning navigation');
 toggle.setAttribute('aria-controls','sidebar');
 toggle.setAttribute('type','button');
 screen.tabIndex=-1;
 function focusScreen(){try{screen.focus({preventScroll:true})}catch{screen.focus()}}
 // #screen is a DOM target, not an Academy route. Preserve the current lesson/hash.
 document.querySelector('.premium-skip')?.addEventListener('click',e=>{e.preventDefault();if(sidebar.classList.contains('open'))sidebar.classList.remove('open');focusScreen();screen.scrollIntoView({block:'start'});});
 function syncMenu(){const hidden=mobile.matches&&!sidebar.classList.contains('open');toggle.setAttribute('aria-expanded',String(!hidden));if(hidden)sidebar.setAttribute('aria-hidden','true');else sidebar.removeAttribute('aria-hidden');}
 sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobile.matches&&sidebar.classList.contains('open')){e.preventDefault();sidebar.classList.remove('open');toggle.focus();}});
 toggle.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobile.matches&&sidebar.classList.contains('open')){e.preventDefault();sidebar.classList.remove('open');toggle.focus();}});
 toggle.addEventListener('click',()=>{syncMenu();if(mobile.matches&&sidebar.classList.contains('open'))sidebar.querySelector('a[href]')?.focus();});
 nav.addEventListener('click',e=>{if(e.target.closest('a')&&mobile.matches){syncMenu();focusScreen();}});
 new MutationObserver(syncMenu).observe(sidebar,{attributes:true,attributeFilter:['class']});
 mobile.addEventListener?.('change',()=>{sidebar.classList.remove('open');syncMenu();});syncMenu();
 // Focus the new screen after hash-based navigation, without stealing the editor's focus
 // on transient edits, result updates or autosaves. The core route listener is registered first.
 window.addEventListener('hashchange',()=>{if(location.hash!=='#screen'){sidebar.classList.remove('open');syncMenu();focusScreen();}});
 function assignLabel(el,txt){if(!el.hasAttribute('aria-label')&&!el.hasAttribute('aria-labelledby'))el.setAttribute('aria-label',txt);}
 function textOf(el,max=100){return String(el?.textContent||'').trim().replace(/\s+/g,' ').slice(0,max);}
 function annotate(){
  for(const link of nav.querySelectorAll('a.nav-link')){if(link.classList.contains('active'))link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
  for(const icon of nav.querySelectorAll('.nav-icon'))icon.setAttribute('aria-hidden','true');
  const heading=screen.querySelector('h1');if(heading){if(!heading.id)heading.id='academy-screen-title';screen.setAttribute('aria-labelledby',heading.id);}else{screen.removeAttribute('aria-labelledby');assignLabel(screen,'Learning content');}
  // The original textarea may be hidden by CodeMirror. Label the actual input, not only the source textarea.
  for(const panel of screen.querySelectorAll('.code-panel')){
   const title=textOf(panel.querySelector('.code-head span'))||'SQL editor';
   const context=textOf(panel.closest('.panel,.card')?.querySelector('h2,h3'));
   const label=title+(context?' · '+context:'');
   for(const input of panel.querySelectorAll('textarea')){if(input.matches('.editor,.CodeMirror textarea')) input.setAttribute('aria-label',label);}
  }
  for(const result of screen.querySelectorAll('.result')){result.setAttribute('role','region');assignLabel(result,'SQL query results');if(result.querySelector('table'))result.tabIndex=0;else result.removeAttribute('tabindex');}
  for(const table of screen.querySelectorAll('table')){if(!table.querySelector('caption'))assignLabel(table,table.closest('.result')?'SQL output table':'Database preview');for(const th of table.querySelectorAll('thead th'))if(!th.hasAttribute('scope'))th.setAttribute('scope','col');}
  for(const wrap of screen.querySelectorAll('.table-wrap')){if(wrap.querySelector('table')){wrap.tabIndex=0;wrap.setAttribute('role','region');assignLabel(wrap,'Scrollable data table');}}
  const heat=screen.querySelector('.heatmap');if(heat){heat.setAttribute('role','list');assignLabel(heat,'Study minutes by day, oldest to newest');for(const cell of heat.querySelectorAll('[data-level]'))cell.setAttribute('role','listitem');}
  for(const option of screen.querySelectorAll('button.option')){if(option.hasAttribute('aria-pressed')||option.classList.contains('picked'))option.setAttribute('aria-pressed',String(option.classList.contains('picked')));if(option.classList.contains('right')||option.classList.contains('wrong'))option.setAttribute('aria-label',textOf(option,300)+(option.classList.contains('right')?' (correct answer)':' (incorrect answer)'));}
  for(const progress of screen.querySelectorAll('[role="progressbar"]')){if(progress.getAttribute('aria-label')==='Progress'){let label=textOf(progress.closest('.card,.panel')?.querySelector('h2,h3'));if(label)progress.setAttribute('aria-label',label+' progress');}}
  const categories=screen.querySelector('#feedbackCategory');if(categories){for(const [value,label] of [['grading','Incorrect grading or expected result'],['video','Video or caption issue']]){if(!Array.from(categories.options).some(o=>o.value===value)){const opt=document.createElement('option');opt.value=value;opt.textContent=label;categories.append(opt)}}}
  const feedback=screen.querySelector('#feedbackMessage');if(feedback&&!screen.querySelector('.support-details-v7')){const details=document.createElement('p');details.className='small support-details-v7';details.textContent='Please include reproduction steps, expected versus actual result, and the lesson or video ID. Never include private data or credentials. ';const link=document.createElement('a');link.href='/support/';link.textContent='Reporting guide';details.append(link);feedback.closest('.field')?.after(details);}
  for(const video of screen.querySelectorAll('video')){video.setAttribute('playsinline','');if(!video.getAttribute('aria-label'))assignLabel(video,textOf(video.closest('.video-card')?.querySelector('h3'))||'Lesson video');}
 }
 let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;annotate()});}
 new MutationObserver(schedule).observe(screen,{childList:true,subtree:true});new MutationObserver(schedule).observe(nav,{childList:true,subtree:true});annotate();
 if(badge){badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');const mobileBadge=document.createElement('div');mobileBadge.className='mobile-sync-v7';mobileBadge.setAttribute('aria-hidden','true');document.querySelector('.top')?.after(mobileBadge);const refreshBadge=()=>{mobileBadge.textContent=badge.textContent};new MutationObserver(refreshBadge).observe(badge,{childList:true,characterData:true,subtree:true});refreshBadge();}
 // Static product policies and support remain accessible from every course screen.
 const footer=document.querySelector('.footer');if(footer){const links=document.createElement('nav');links.className='trust-footer-v7';links.setAttribute('aria-label','Product information');for(const [label,path] of [['About','/about/'],['Support','/support/'],['Privacy','/privacy/'],['Beta terms','/terms/'],['Refund policy','/refunds/'],['Changelog','/changelog/']]){const a=document.createElement('a');a.href=path;a.textContent=label;links.append(a)}footer.append(links);}
})();
