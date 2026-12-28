'use strict';
(() => {
  const $=id=>document.getElementById(id), choices=(window.ACADEMY_PRACTICE||[]).filter(x=>x.lesson==='1-1'||x.lesson==='1-2');
  const select=$('challenge'), status=$('status'), query=new URLSearchParams(location.search);
  let last=null, selected=choices.some(x=>x.id===query.get('lab'))?query.get('lab'):choices[0]?.id;
  for (const item of choices) {const option=document.createElement('option');option.value=item.id;option.textContent=item.title;select.append(option);}
  if(selected)select.value=selected;
  function link(){last=null;selected=select.value;const url=new URL(location.href);url.searchParams.set('lab',selected);history.replaceState(null,'',url);$('openLab').href='../#practice/'+encodeURIComponent(selected);status.textContent='Complete and bookmark this lab, then check cloud progress.';}
  select.addEventListener('change',link);link();
  async function verify(){const button=$('verify');button.disabled=true;status.textContent='Checking the signed-in account…';last=null;const chosen=select.value;
    try{const res=await fetch('/api/me',{credentials:'same-origin',cache:'no-store'});if(res.status===401)throw Error('Sign in to your SQL Academy account, then try again.');if(!res.ok)throw Error('Cloud service returned '+res.status+'. Check your connection and retry.');const payload=await res.json();
      if(!payload?.user?.id)throw Error('No verified signed-in account was returned.');
      if(payload.entitlement?.isAdmin!==true)throw Error('This check is intended for the owner. Owner access is not confirmed.');
      const key='practice-'+chosen, p=payload.state||{}, passed=p.labs?.[key]?.passed===true, bookmarked=p.bookmarks?.[key]===true;
      if(chosen!==select.value)return;
      last={challenge:chosen,checkedAt:new Date().toISOString(),signedIn:true,owner:true,cloudRevision:payload.revision,cloudPassed:passed,cloudBookmarked:bookmarked};
      status.textContent='Signed-in owner: confirmed. Cloud revision '+String(payload.revision)+'. Passed: '+(passed?'yes':'not yet')+'. Bookmarked: '+(bookmarked?'yes':'not yet')+'. '+(passed&&bookmarked?'Both values are present on the server. Repeat on a fresh browser/device.':'Return to the lab and wait for cloud sync.');
    }catch(e){status.textContent=e.message||'Unable to verify the cloud account.';}finally{button.disabled=false;}
  }
  $('verify').addEventListener('click',verify);
  $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);status.textContent='Challenge link copied.';}catch{status.textContent='Copy the page URL from your browser address bar.';}});
  $('export').addEventListener('click',()=>{if(!last||last.challenge!==select.value){status.textContent='Run the cloud progress check before exporting.';return;}const report={...last,ownerAudioConfirmation:$('narration').checked,ownerFreshBrowserConfirmation:$('fresh').checked,scope:'Owner QA only; not a learner outcome or payment validation.'};const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='sql-academy-owner-qa.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
})();
