"use strict";
/* ---------- ナビゲーション ----------
   上段（スマホでは画面下のタブ）＝「どの場所の話か」で分けたグループ。
     今場所（番付が出ている最新の場所）／過去の場所／次の場所（番付予想があるときだけ）／力士・部屋
   下段＝そのグループのページ。場所前・場所中・場所後で並び順を変え、いま見るべきページを先頭に置く。
   各ページの setNav() はこのファイルの setNav に置き換わり、URL から現在地を判断する。 */
const NV={cur:null,sm:[],ys:[],ready:null};
const nvShort=b=>BASHO_NAME[String(b).slice(4,6)]||bashoName(b);
const nvYear=b=>String(b).slice(0,4)+"年";
function nvPhase(b){const s=trStart(b),n=trNow();if(n<s)return{k:"pre",txt:`場所前・初日まであと${Math.ceil((s-n)/864e5)}日`};
  const d=Math.floor((n-s)/864e5)+1;if(d<=15)return{k:"on",txt:d===15?"千秋楽":d===8?"中日":`${d}日目`};return{k:"post",txt:"千秋楽まで終了"}}
function nvLoad(){if(NV.ready)return NV.ready;
  NV.ready=Promise.all([currentBasho(),smIndex().catch(()=>({list:[]})),fetch("data/yoso/index.json?t="+Math.floor(Date.now()/600000)).then(r=>r.ok?r.json():{list:[]}).catch(()=>({list:[]}))])
    .then(([c,s,y])=>{NV.cur=c;NV.sm=s.list||[];NV.ys=y.list||[]});return NV.ready}

/* URL → {g:グループ, k:ページ, b:場所} */
function nvWhere(){
  const h=decodeURIComponent(location.hash.slice(1))||"";
  let m=h.match(/^(banzuke|day|yusho|summary|yoso|preview)(?:-(\d{6}))?/);
  if(m){let k=m[1],b=m[2];
    if(!b)b=k==="summary"?(NV.sm.slice().sort().reverse()[0]||NV.cur):k==="yoso"?(NV.ys.slice().sort().reverse()[0]||NV.cur):NV.cur;
    const g=b>NV.cur?"next":b===NV.cur?"now":"past";return{g,k,b}}
  if(/^r-/.test(h)||h.startsWith("rikishi"))return{g:"db",k:"rikishi"};
  if(h.startsWith("heya"))return{g:"db",k:"heya"};
  if(h.startsWith("origin"))return{g:"db",k:"origin"};
  if(h.startsWith("map"))return{g:"db",k:"map"};
  return{g:"now",k:"banzuke",b:NV.cur};
}
/* グループごとのページ一覧 */
function nvGroups(w){
  const cur=NV.cur,ph=nvPhase(cur),past=w.g==="past"?w.b:prevBasho(cur,1),nxt=NV.ys.filter(b=>b>cur).sort()[0];
  const it=(k,label,b,tag)=>({k,label,hash:`${k}-${b}`,tag});
  const later=ph.k==="pre"?"初日から":"";
  let now=[it("preview","見どころ",cur),it("banzuke","番付",cur),it("day","取組結果",cur,later),it("yusho","優勝争い",cur,later)];
  if(ph.k!=="pre")now=[it("yusho","優勝争い",cur),it("day","取組結果",cur),it("banzuke","番付",cur),it("preview","見どころ",cur)];
  if(NV.sm.includes(cur))now.unshift(it("summary","場所総括",cur));
  if(NV.ys.includes(cur))now.push(it("yoso","番付予想の答え合わせ",cur));
  const pastItems=[...(NV.sm.includes(past)?[it("summary","場所総括",past)]:[]),it("yusho","優勝争い",past),it("day","取組結果",past),it("banzuke","番付",past),...(NV.ys.includes(past)?[it("yoso","番付予想の答え合わせ",past)]:[])];
  const G=[
    {g:"now",label:nvShort(cur),sub:"今場所",note:`${nvYear(cur)}${nvShort(cur)}・${ph.txt}`,items:now},
    {g:"past",label:"過去の場所",sub:w.g==="past"?nvShort(past):`${nvShort(prevBasho(cur,1))}まで`,pick:past,items:pastItems}];
  if(nxt)G.push({g:"next",label:nvShort(nxt),sub:"次の場所",note:`${nvYear(nxt)}${nvShort(nxt)}・番付発表前`,items:[it("yoso","番付予想",nxt)]});
  G.push({g:"db",label:"力士・部屋",sub:"調べる",note:"",items:[{k:"rikishi",label:"力士一覧",hash:"rikishi"},{k:"heya",label:"部屋・一門",hash:"heya"},{k:"origin",label:"出身・部屋別",hash:"origin"},{k:"map",label:"部屋マップ",hash:"map"}]});
  return G;
}
function nvDraw(){
  if(!NV.cur)return;
  const w=nvWhere(),G=nvGroups(w),A=G.find(x=>x.g===w.g)||G[0];
  $("#gnav").innerHTML=G.map(x=>`<a href="#${x.items[0].hash}" class="${x===A?"on":""}" ${x===A?'aria-current="true"':""}><b>${esc(x.label)}</b><small>${esc(x.sub)}</small></a>`).join("");
  /* 過去の場所：場所を選ぶプルダウンを先頭に置く */
  const pick=A.pick?`<label class="spick"><span>場所</span><select id="nvpick" aria-label="過去の場所を選ぶ">${bashoCandidates(48).filter(b=>b<NV.cur).map(b=>`<option value="${b}"${b===A.pick?" selected":""}>${bashoName(b)}${b===prevBasho(NV.cur,1)?"（前の場所）":""}</option>`).join("")}</select></label>`:"";
  $("#nav").innerHTML=pick+(A.note?`<span class="snote">${esc(A.note)}</span>`:"")+A.items.map(i=>{const on=i.k===w.k&&(!i.hash.includes("-")||i.hash.endsWith("-"+w.b));
    return`<a href="#${i.hash}" class="${on?"on":""}${i.tag?" later":""}"${on?' aria-current="page"':""}>${esc(i.label)}${i.tag?`<small>${esc(i.tag)}</small>`:""}</a>`}).join("");
  const on=$("#nav a.on"),sn=$("#nav");if(A.pick)sn.scrollLeft=0;else if(on)sn.scrollLeft=Math.max(0,on.offsetLeft-sn.clientWidth/2+on.offsetWidth/2);
  $(".logo").href="#"+G[0].items[0].hash;
  const sel=$("#nvpick");if(sel)sel.onchange=()=>{const b=sel.value,k=w.g==="past"?w.k:"yusho";
    location.hash=k==="summary"&&!NV.sm.includes(b)?`yusho-${b}`:k==="yoso"&&!NV.ys.includes(b)?`yusho-${b}`:`${k}-${b}`};
}
setNav=function(){nvLoad().then(nvDraw)};
/* URL が空のとき（トップ）は、今場所のいちばん上のページを開く */
{const _r=route;route=async function(){if(!location.hash){await nvLoad();history.replaceState(null,"","#"+nvGroups(nvWhere())[0].items[0].hash)}return _r()}}
window.addEventListener("hashchange",()=>{if(NV.cur)nvDraw()});
