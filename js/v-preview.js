"use strict";
/* ---------- 場所の見どころ（番付発表から初日までの読み物） ----------
   すべて番付と通算成績から自動で作る。手書きの文章はない。
   ・新番付：/basho/{場所}/banzuke/Makuuchi・Juryo
   ・前の場所の地位と成績：/basho/{前の場所}/banzuke/Makuuchi・Juryo・Makushita
   ・新入幕・新三役などの判定：/rikishi/{id}?ranks=true（番付の履歴）と /rikishi/{id}/stats（通算成績）
   通算成績は前の場所の終了時点（Sumo API。幕下以下を含む）。 */
const PV_SAN={Yokozuna:-4,Ozeki:-3,Sekiwake:-2,Komusubi:-1};
const PV_JP={Yokozuna:"横綱",Ozeki:"大関",Sekiwake:"関脇",Komusubi:"小結",Maegashira:"前頭",Juryo:"十両",Makushita:"幕下",Sandanme:"三段目",Jonidan:"序二段",Jonokuchi:"序ノ口"};
const pvT=r=>{const t=(r||"").split(" ");return{d:t[0],n:+t[1]||1,w:t[2]==="West"}};
const pvSan=d=>d in PV_SAN;
/* 地位を「枚」の数値にする（半枚＝東西）。十両・幕下は、その場所の前頭の枚数につなげて数える */
function pvVal(rank,mae){const t=pvT(rank);let v;
  if(pvSan(t.d))v=PV_SAN[t.d];else if(t.d==="Maegashira")v=t.n;else if(t.d==="Juryo")v=mae+t.n;else if(t.d==="Makushita")v=mae+14+t.n;else return null;
  return v+(t.w?0.5:0)}
const pvLabel=rank=>{const t=pvT(rank);if(!PV_JP[t.d])return rank||"";return(t.w?"西":"東")+PV_JP[t.d]+(pvSan(t.d)?"":t.n+"枚目")};
const pvRec=r=>r?`${r.w}勝${r.l}敗${r.a?r.a+"休":""}`:"";
const pvMai=v=>{const a=Math.abs(v);return(a%1?a.toFixed(1):String(a))+"枚"};
const PV={sort:"banzuke"};

async function viewPreview(basho,my){
  const cur=await currentBasho();basho=basho||cur;
  const prev=prevBasho(basho,1),prev2=prevBasho(basho,2);
  const [mk,jr,pm,pj,ps,pm2]=await Promise.all([
    api(`/basho/${basho}/banzuke/Makuuchi`,bashoTTL(basho)),api(`/basho/${basho}/banzuke/Juryo`,bashoTTL(basho)),
    api(`/basho/${prev}/banzuke/Makuuchi`,86400),api(`/basho/${prev}/banzuke/Juryo`,86400),
    api(`/basho/${prev}/banzuke/Makushita`,86400).catch(()=>null),api(`/basho/${prev2}/banzuke/Makuuchi`,86400).catch(()=>null)]);
  if(!live(my))return;
  const all=z=>z?[...(z.east||[]),...(z.west||[])]:[];
  const maeOf=z=>Math.max(0,...all(z).filter(r=>/^Maegashira/.test(r.rank)).map(r=>pvT(r.rank).n));
  const maeN=maeOf(mk),maeP=maeOf(pm);
  const P=new Map();for(const z of [pm,pj,ps])for(const r of all(z))P.set(r.rikishiID,{rank:r.rank,w:r.wins||0,l:r.losses||0,a:r.absences||0,name:hasJp(r.shikonaJp)?cleanJp(r.shikonaJp,r.shikonaEn):""});
  const P2=new Map();for(const r of all(pm2))P2.set(r.rikishiID,{rank:r.rank,w:r.wins||0});
  const L=[...all(mk).map(r=>({...r,div:"Makuuchi"})),...all(jr).map(r=>({...r,div:"Juryo"}))];
  addNames(L);
  const ids=L.map(r=>r.rikishiID);
  const [H,S]=await Promise.all([pool(ids,id=>api(`/rikishi/${id}?ranks=true`,86400)),pool(ids,id=>api(`/rikishi/${id}/stats`,86400))]);
  if(!live(my))return;
  const R=L.map((r,i)=>{const h=H[i]||{},s=S[i]||null;const p=P.get(r.rikishiID)||null;
    const hist=(h.rankHistory||[]).filter(x=>String(x.bashoId)<basho);
    const pr=p?p.rank:((hist.find(x=>String(x.bashoId)===prev)||{}).rank||"");
    const nv=pvVal(r.rank,maeN),ov=pr?pvVal(pr,maeP):null;
    return{id:r.rikishiID,en:r.shikonaEn,name:cleanJp(r.shikonaJp,r.shikonaEn),rank:r.rank,t:pvT(r.rank),div:r.div,p,pr,pt:pvT(pr),
      nv,ov,mv:ov==null||nv==null?null:ov-nv,hist,s,birth:h.birthDate,heya:h.heya||r.heya,shusshin:h.shusshin,full:s&&hist.length>=s.basho-1}});
  const lk=r=>link(r.id,r.en);
  const item=(r,txt)=>`<li>${lk(r)} <span class="muted">${esc(txt)}</span></li>`;
  const had=(r,re)=>r.hist.some(x=>re.test(x.rank));
  /* stats の場所数は、番付発表後は今場所の分も含む。前の場所までの数にするため今場所の段の1を引く */
  const sb=(r,d)=>r.s&&r.s.bashoByDivision?Math.max(0,(r.s.bashoByDivision[d]||0)-(r.div===d?1:0)):null;

  /* 1. 見どころ */
  const cards=[];const add=(h,list,note)=>{if(list.length)cards.push(`<div class="card"><h3>${h}</h3><ul class="pvlist">${list.join("")}</ul>${note?`<p class="muted pvnote">${note}</p>`:""}</div>`)};
  const was=r=>`${pvLabel(r.pr)} ${pvRec(r.p)}`.trim();
  add("新横綱・新大関",R.filter(r=>(r.t.d==="Yokozuna"&&r.pt.d!=="Yokozuna"&&r.pr)||(r.t.d==="Ozeki"&&r.pt.d!=="Ozeki"&&r.pr&&!had(r,/^Ozeki/))).map(r=>item(r,`${PV_JP[r.t.d]}に昇進（${was(r)}）`)));
  add("綱とり",R.filter(r=>r.t.d==="Ozeki"&&r.p&&r.p.w>=13).map(r=>item(r,`${was(r)}。続けて優勝かそれに近い成績なら横綱昇進が議論されます`)));
  add("大関とり",R.filter(r=>/Sekiwake|Komusubi/.test(r.t.d)&&r.p&&r.p.w>=10&&/Sekiwake|Komusubi/.test(r.pt.d)&&P2.has(r.id)&&/Sekiwake|Komusubi/.test(P2.get(r.id).rank)).map(r=>{const sum=r.p.w+P2.get(r.id).w,need=33-sum;return need<=15?item(r,`直前2場所で${sum}勝（${pvLabel(P2.get(r.id).rank)}${P2.get(r.id).w}勝・${pvLabel(r.pr)}${r.p.w}勝）。目安の三役3場所33勝まで、あと${need}勝`):""}).filter(Boolean),"33勝は目安で、内容や優勝争いも見て決まります。");
  add("大関復帰をかける",R.filter(r=>r.t.d==="Sekiwake"&&r.pt.d==="Ozeki").map(r=>item(r,`前の場所は大関で${pvRec(r.p)}。関脇で10勝すれば大関に戻れます`)));
  add("カド番の大関",R.filter(r=>r.t.d==="Ozeki"&&r.pt.d==="Ozeki"&&r.p&&r.p.w<8).map(r=>item(r,`前の場所 ${pvRec(r.p)}。負け越すと関脇に下がります`)));
  add("新三役",R.filter(r=>/Sekiwake|Komusubi/.test(r.t.d)&&!pvSan(r.pt.d)&&r.full&&!had(r,/^(Yokozuna|Ozeki|Sekiwake|Komusubi)/)).map(r=>item(r,`${PV_JP[r.t.d]}に（${was(r)}）`)));
  add("三役に戻る",R.filter(r=>/Sekiwake|Komusubi/.test(r.t.d)&&!pvSan(r.pt.d)&&had(r,/^(Yokozuna|Ozeki|Sekiwake|Komusubi)/)).map(r=>item(r,`${PV_JP[r.t.d]}に（${was(r)}）`)));
  add("新入幕",R.filter(r=>r.div==="Makuuchi"&&sb(r,"Makuuchi")===0).map(r=>item(r,`${pvLabel(r.rank)}（${was(r)}）`)));
  add("再入幕",R.filter(r=>r.div==="Makuuchi"&&sb(r,"Makuuchi")>0&&/^(Juryo|Makushita)/.test(r.pt.d)).map(r=>item(r,`${pvLabel(r.rank)}（${was(r)}）`)));
  add("新十両",R.filter(r=>r.div==="Juryo"&&sb(r,"Juryo")===0&&sb(r,"Makuuchi")===0).map(r=>item(r,`${pvLabel(r.rank)}（${was(r)}）`)));
  add("再十両",R.filter(r=>r.div==="Juryo"&&(sb(r,"Juryo")>0||sb(r,"Makuuchi")>0)&&!/^(Juryo|Maegashira|Komusubi|Sekiwake|Ozeki|Yokozuna)/.test(r.pt.d)&&r.pr).map(r=>item(r,`${pvLabel(r.rank)}（${was(r)}）`)));
  add("これまでの最高位",R.filter(r=>r.div==="Makuuchi"&&r.full&&r.hist.length&&r.hist.every(x=>pvRank(x.rank)>pvRank(r.rank))&&sb(r,"Makuuchi")>0&&!/Yokozuna|Ozeki/.test(r.t.d)).map(r=>item(r,`${pvLabel(r.rank)}は自己最高（${was(r)}）`)),"番付の履歴をすべてさかのぼれる力士だけを調べています。");
  add("しこ名が変わった",R.filter(r=>r.p&&r.p.name&&r.p.name!==r.name).map(r=>item(r,`旧・${r.p.name}`)));

  /* 数字で見る新番付 */
  const ages=R.filter(r=>r.birth).map(r=>({r,a:pvAge(r.birth,basho)}));
  const avg=d=>{const x=ages.filter(o=>o.r.div===d);return x.length?(x.reduce((s,o)=>s+o.a,0)/x.length).toFixed(1):"—"};
  const byAge=ages.slice().sort((a,b)=>b.a-a.a);
  const cnt=f=>{const o={};for(const r of R){const k=f(r);if(k)o[k]=(o[k]||0)+1}return Object.entries(o).sort((a,b)=>b[1]-a[1])};
  const topList=(arr,n)=>{if(!arr.length)return"";const cut=arr[Math.min(n,arr.length)-1][1];return arr.filter(x=>x[1]>=cut).map(([k,v])=>`<li>${esc(k)} <b>${v}人</b></li>`).join("")};
  const facts=`<div class="smcols">
   <div class="card"><h3>年齢</h3><p class="pvbig"><span>幕内平均</span><b>${avg("Makuuchi")}</b>歳 <span>十両平均</span><b>${avg("Juryo")}</b>歳</p>
     <ul class="pvlist"><li>最年長 ${byAge.slice(0,3).map(o=>`${lk(o.r)} <span class="muted">${o.a}歳</span>`).join("、")}</li><li>最年少 ${byAge.slice(-3).reverse().map(o=>`${lk(o.r)} <span class="muted">${o.a}歳</span>`).join("、")}</li></ul>
     <p class="muted pvnote">初日の時点の年齢です。</p></div>
   <div class="card"><h3>関取の多い部屋</h3><ul class="pvlist">${topList(cnt(r=>r.heya?heya(r.heya)+"部屋":""),5)}</ul></div>
   <div class="card"><h3>関取の多い出身地</h3><ul class="pvlist">${topList(cnt(r=>pref(r.shusshin)),5)}</ul></div>
  </div>`;

  /* 3. 届きそうな記録 */
  const rec=[];
  const near=(v,step,lim=15)=>{const nx=Math.floor(v/step)*step+step;return nx-v<=lim?nx:null};
  for(const r of R){const s=r.s;if(!s)continue;
    let x;
    if((x=near(s.totalWins,100)))rec.push({r,k:`通算${x}勝`,need:x-s.totalWins,unit:"勝",now:`${s.totalWins}勝`});
    const mw=(s.winsByDivision||{}).Makuuchi||0;
    if(r.div==="Makuuchi"&&mw&&(x=near(mw,100)))rec.push({r,k:`幕内${x}勝`,need:x-mw,unit:"勝",now:`${mw}勝`});
    if((x=near(s.totalMatches,500,15))&&x>=500)rec.push({r,k:`通算${x}番`,need:x-s.totalMatches,unit:"番",now:`${s.totalMatches}番`});
    const mb=sb(r,"Makuuchi"),jb=sb(r,"Juryo");
    if(r.div==="Makuuchi"&&mb!==null&&(mb+1)%10===0)rec.push({r,k:`幕内在位${mb+1}場所`,need:0,unit:"",now:`これまで${mb}場所`});
    if(mb!==null&&(mb+jb+1)%50===0)rec.push({r,k:`関取在位${mb+jb+1}場所`,need:0,unit:"",now:`これまで${mb+jb}場所`});
  }
  rec.sort((a,b)=>a.need-b.need||pvRank(a.r.rank)-pvRank(b.r.rank));
  const recHtml=rec.length?`<div class="scroll"><table class="smtbl"><thead><tr><th>力士</th><th>地位</th><th>記録</th><th>あと</th><th>九州場所まで</th></tr></thead><tbody>${rec.map(o=>`<tr><td>${lk(o.r)}</td><td>${esc(pvLabel(o.r.rank))}</td><td><b>${esc(o.k)}</b></td><td>${o.need?`<b>${o.need}</b>${o.unit}`:'<span class="w">初日で到達</span>'}</td><td class="muted">${esc(o.now)}</td></tr>`).join("")}</tbody></table></div>`:'<div class="card muted">今場所中に届きそうな節目はありません。</div>';

  /* 4. 番付の上がり下がり */
  const mvBlock=div=>{
    let rows=R.filter(r=>r.div===div);
    if(PV.sort==="move")rows=rows.slice().sort((a,b)=>(b.mv??-99)-(a.mv??-99));
    else rows=rows.slice().sort((a,b)=>pvRank(a.rank)-pvRank(b.rank));
    const mx=Math.max(4,...rows.map(r=>Math.abs(r.mv||0)));
    return`<div class="card pvmv"><div class="pvmvhead"><span>力士</span><span>新しい地位</span><span class="pvaxis"><i>↓ 下がった</i><i>上がった ↑</i></span><span>差</span><span class="pvfromh">前の場所</span></div>
    ${rows.map(r=>{const v=r.mv;const w=v==null?0:Math.abs(v)/mx*50;const cls=v>0?"up":v<0?"down":"same";
      const tip=`${r.name}：${pvLabel(r.pr)||"—"} → ${pvLabel(r.rank)}${v==null?"":v?`（${pvMai(v)}${v>0?"上":"下"}）`:"（同じ）"}`;
      return`<div class="pvrow" title="${esc(tip)}"><span class="pvname">${lk(r)}</span><span class="pvrank">${esc(pvLabel(r.rank))}</span>
        <span class="pvbar"><i class="${cls}" style="${v>0?"left:50%":"right:50%"};width:${w}%"></i></span>
        <span class="pvd ${cls}">${v==null?"—":v?(v>0?"↑":"↓")+pvMai(v):"→"}</span>
        <span class="pvfrom"><span class="pvnew">${esc(pvLabel(r.rank))} ← </span>${esc(pvLabel(r.pr))} ${esc(pvRec(r.p))}</span></div>`}).join("")}</div>`};

  const start=trStart(basho),sd=new Date(start);
  const days=Math.ceil((start-trNow())/864e5);
  render(`<h1>${esc(bashoName(basho))}の見どころ</h1>
  <p class="smlead">新しい番付から、今場所の注目点を自動でまとめました。初日は${sd.getUTCMonth()+1}月${sd.getUTCDate()}日${days>0?`（あと${days}日）`:""}。</p>
  <h2>注目の力士</h2><div class="smcols">${cards.join("")||'<div class="card muted">該当する力士はいません。</div>'}</div>
  <h2>数字で見る新番付</h2>${facts}
  <h2>今場所届きそうな記録</h2>
  <p class="muted">あと15勝（15番）以内で届く節目と、今場所がちょうど節目の場所になる力士です。通算は幕下以下を含みます。</p>
  ${recHtml}
  <h2>番付の上がり下がり</h2>
  <div class="ctrl"><div class="seg" id="pvsort"><button data-s="banzuke" class="${PV.sort==="banzuke"?"on":""}">番付順</button><button data-s="move" class="${PV.sort==="move"?"on":""}">上がった順</button></div></div>
  <p class="muted">前の場所（${esc(bashoName(prev))}）の地位から何枚動いたか（半枚＝東西の差）。十両は前頭の下に、幕下は十両の下に続けて数えています。</p>
  <h3 class="pvh3">幕内</h3>${mvBlock("Makuuchi")}
  <h3 class="pvh3">十両</h3>${mvBlock("Juryo")}
  <p class="muted">データ：Sumo API（番付・番付の履歴・通算成績）。通算成績は${esc(bashoName(prev))}の終了時点です。</p>`);
  $$("#pvsort button").forEach(b=>b.onclick=()=>{PV.sort=b.dataset.s;viewPreview(basho,my).then(()=>{const h=[...$$("#app h2")].find(x=>x.textContent==="番付の上がり下がり");if(h)h.scrollIntoView()})});
}
/* 地位の並び順（小さいほど上） */
function pvRank(rank){const t=pvT(rank);const o={Yokozuna:1,Ozeki:2,Sekiwake:3,Komusubi:4,Maegashira:5,Juryo:6,Makushita:7,Sandanme:8,Jonidan:9,Jonokuchi:10}[t.d]||99;return o*1000+t.n*2+(t.w?1:0)}
function pvAge(birth,basho){const b=new Date(birth),s=new Date(trStart(basho));let a=s.getUTCFullYear()-b.getUTCFullYear();if(s.getUTCMonth()<b.getUTCMonth()||(s.getUTCMonth()===b.getUTCMonth()&&s.getUTCDate()<b.getUTCDate()))a--;return a}

/* ルーティング：#preview / #preview-YYYYMM */
{const _vb=viewBanzuke;viewBanzuke=async function(b,d,my){const h=decodeURIComponent(location.hash.slice(1));const m=h.match(/^preview(?:-(\d{6}))?$/);if(m){setNav("preview");return viewPreview(m[1],my)}return _vb(b,d,my)}}
