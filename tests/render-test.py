from playwright.sync_api import sync_playwright
import threading,http.server,os,tempfile
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H)
threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':960,'height':540},device_scale_factor=.5,service_workers='block')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url else r.abort())
 p.add_init_script("window.requestAnimationFrame=fn=>1")
 p.goto('http://127.0.0.1:'+str(s.server_port),wait_until='domcontentloaded')
 p.set_default_timeout(90000)
 print(p.evaluate("""()=>{
 Save.d.gfx='high';Save.d.weather='dusk';R.resize();drawLobby(.25);
 startRace('race');race.count=0;keys.KeyW=true;
 for(let j=0;j<180;j++)step(1/90);
 const car=race.player,i=TRACK.pts.findIndex(t=>t.z>-29),q=TRACK.pts[i];
 Object.assign(car,{x:q.x,z:q.z,h:q.h,idx:i,lat:0});camMode=1;
 race.cam=null;clock=4;race.shake=0;Visual.shake=0;Visual.interval=1;
 const names=['pbr','shadow','ibl','water','fog','particles','grade'];
 const measure=()=>{
   drawRace(0);const px=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,px);
   if(gl.getError())throw Error('WebGL');
   return px;
 };
 const stats={};
 for(const key of names)Visual[key]=0;
 Visual.headlights=0;
 const blank=measure();
 for(const key of [...names,'all']){
   if(key==='all'){for(const k of names)Visual[k]=1;Visual.headlights=1;}
   else Visual[key]=1;
   const px=measure();let changed=0;
   for(let j=0;j<px.length;j+=4)if(Math.abs(px[j]-blank[j])+Math.abs(px[j+1]-blank[j+1])+Math.abs(px[j+2]-blank[j+2])>3)changed++;
   stats[key]=changed;
   if(!changed) throw Error(key+' produced no output');
   if(key!=='all')Visual[key]=0;
 }
 return {...stats,hdr:post.format===gl.RGBA16F}
 }"""))
 p.screenshot(path=os.path.join(tempfile.gettempdir(),'av-all.png'))
 print(p.evaluate("""async ()=>{
 const status=[];
 for(const name of ['city','snow','desert']){
   if(name!=='city'){leaveRace();changeMap(name);startRace('race');race.count=0;}
   camMode=0;const car=race.player;
   for(const [y,vf,vl,hit] of [[0,83,12,0],[3,44,0,0],[0,30,0,.6]]){
     Object.assign(car,{y,vf,vl});race.shake=hit;nextCam();drawRace(.016);drawRace(.016);hud();
     if(!race.vp.every(Number.isFinite)||gl.getError())throw Error('camera '+name);
   }
   status.push([name,camMode]);
 }
 Save.d.gfx='low';drawRace(.016);
 if(gl.getError())throw Error('Low');
 return status;
 }"""))
 p.evaluate("""()=>{
 openSettings();
 const input=document.querySelector('#visualOptions input[data-option=height]');
 input.value='3.1';input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));
 }""")
 p.reload(wait_until='domcontentloaded')
 assert p.evaluate("Visual.height===3.1")
 assert not errors,errors
 print('Saved settings restored')
 b.close()
s.shutdown()
