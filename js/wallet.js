'use strict';
// Gift credit is server-owned and excluded from legacy player saves.
const Gifts=(()=>{
  const el=id=>document.getElementById(id), form=el('giftForm'), note=el('giftNote');
  let uid=null,channel=null,credit=0,revision=-1,busy=false,pending=null;
  const total=()=>Save.d.coins+credit;
  function update(row){
    if(!row||row.revision<=revision)return;
    const diff=row.balance-credit;
    if(revision>=0&&diff>0)showToastMsg('Gift received! +'+diff.toLocaleString()+' coins');
    revision=row.revision;credit=row.balance;
    el('giftBalance').textContent=credit?'Includes '+credit.toLocaleString()+' gift coins':'';
    if(state==='lobby')renderLobby();
  }
  async function call(action,args={}){
    const {data,error}=await withTimeout(sb.rpc('av_wallet',{action,...args}));
    if(error)throw error;
    return data;
  }
  async function sync(){
    const owner=uid;
    if(!owner||currentUser?.id!==owner)return;
    try{
      const data=await call('status');
      if(owner!==uid||currentUser?.id!==owner)return;
      form.hidden=!data.vip;
      update(data);
    }catch(err){console.warn('Gift refresh failed',err.message);}
  }
  function bind(){
    const id=currentUser?.id;
    const owner=id&&id===currentPlayer?.user_id?id:null;
    if(owner===uid)return;
    if(channel)sb.removeChannel(channel);
    uid=owner;channel=null;credit=0;revision=-1;form.hidden=true;pending=null;
    el('giftBalance').textContent='';note.textContent='';form.reset();
    if(state==='lobby')renderLobby();
    if(!uid)return;
    sync();
    channel=sb.channel('wallet-'+owner).on('postgres_changes',{
      event:'*',schema:'public',table:'av_gift_wallet',filter:'uid=eq.'+owner
    },({new:row})=>{if(uid===owner&&row?.uid===owner)update(row);})
      .subscribe(status=>{if(status==='SUBSCRIBED')sync();});
  }
  async function spend(cost){
    if(busy||cost>total())return false;
    const base=Math.min(Save.d.coins,cost),owner=uid;
    if(base<cost){
      busy=true;
      try{
        const data=await call('spend',{qty:cost-base,request_id:crypto.randomUUID()});
        if(owner!==uid)return false;
        update(data);
      }catch(e){showToastMsg('Could not confirm purchase. Check your connection.');sync();return false;}
      finally{busy=false;}
    }
    Save.d.coins-=base;return true;
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    const owner=uid,target=el('giftTarget').value.trim(),qty=Number(el('giftAmount').value);
    if(!owner||form.hidden||el('giftSend').disabled)return;
    if(!target||!Number.isSafeInteger(qty)||qty<1||qty>9e15){note.textContent='Enter a username and a positive whole number.';return;}
    if(!confirm('Gift '+qty.toLocaleString()+' coins to '+target+'? Your balance stays the same.'))return;
    const key='apex.pendingGift.'+owner;
    try{pending=JSON.parse(localStorage.getItem(key));}catch{}
    if(!pending||pending.target!==target||pending.qty!==qty)pending={target,qty,request_id:crypto.randomUUID()};
    el('giftSend').disabled=true;note.textContent='Sending…';
    try{
      localStorage.setItem(key,JSON.stringify(pending));
      await call('gift',pending);
      localStorage.removeItem(key);
      if(owner!==uid)return;
      pending=null;form.reset();note.textContent='Sent '+qty.toLocaleString()+' coins to '+target+'.';
    }catch(err){
      if(owner===uid)note.textContent=/Player not found|Choose another|Wallet limit|VIP required/.test(err.message)?err.message:'Delivery unconfirmed. Retry the same gift to check it.';
    }finally{el('giftSend').disabled=false;}
  };
  setInterval(()=>{if(uid&&!document.hidden)sync();},30000);
  window.addEventListener('online',sync);
  window.addEventListener('focus',sync);
  return {bind,sync,total,spend};
})();
