'use strict';
(()=>{
  const version='1.5.0',button=document.getElementById('checkUpdate'),note=document.getElementById('updateNote');
  document.getElementById('buildLabel').textContent='Apex Velocity · '+version;
  async function check(automatic=false){
    if(button.disabled)return;
    button.disabled=true;
    if(!automatic)note.textContent='Checking for updates…';
    try{
      const desktop=window.electronAPI?.checkUpdates;
      const latest=desktop?await desktop():(await (await fetch('/version.json',{cache:'no-store'})).json()).version;
      if(!latest)throw Error('Offline');
      if(latest===version)note.textContent='You’re up to date.';
      else{
        note.textContent=desktop?'Version '+latest+' downloaded. Reopen the game to apply it.':'Version '+latest+' is ready. Reload to play.';
        if(!desktop){button.textContent='Reload game';button.onclick=()=>location.reload();}
      }
    }catch{note.textContent='Can’t check right now. Connect to the internet and retry.';}
    finally{button.disabled=false;}
  }
  button.onclick=()=>check(false);
  if(window.electronAPI?.checkUpdates)setTimeout(()=>check(true),1800);
})();
