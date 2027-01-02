import"./modulepreload-polyfill-BnyTyFZV.js";import{n as e}from"./build-version-CDCY8Jmo.js";import{T as t,o as n}from"./loadouts-BM-KNeD4.js";import{C,T,_,b,f,g,h,m,v,x,y}from"./weapons-BmTJc7tL.js";import{t as u}from"./gun-pictures-CgIpbXGN.js";import{a,i,n as l}from"./mortar-stats-B6tuqV6a.js";import{t as d}from"./public-assets-Lvv4t9iF.js";var p=document.getElementById(`armory-cards`);e();var o=e=>e.replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]),s=e=>e===0?`instant`:`${e.toFixed(2).replace(/\.?0+$/,``)} s`,S={rifle:`Rifleman, Medic and Engineer`,semiAuto:`Assault`,carbine:`Rifleman, inside Fort Vaux`,scoped:`Sniper`,periscope:`Sniper`,pistol:`Sniper, Gunner, Medic, Spy and the anti-tank Engineer`,machineGun:`Gunner`,emplaced:`Gunner, set up before it fires`,antiTank:`Engineer, where there are tanks`,shotgun:`Found near the flags. Assault can earn it`,submachineGun:`Found near the flags`},r=e=>e.role===`rifle`?0:e.role===`shotgun`||e.role===`submachineGun`?2:1;function w(e){let n=u(e.name),T=g.map(t=>{let n=b(e,t.id);return`<tr><th scope="row">${t.label}</th><td>${e.damage[t.id]}</td><td>${n===1?`<span class="kill">1 · kill</span>`:n}</td><td>${s(C(e,t.id))}</td></tr>`}).join(``),[_,f]=e.historical.rate??[],a=e.historical.rate?`historical`:`reference`;return`<article class="card">
    <header><div class="eyebrow">${y[e.role].toUpperCase()}</div><h2>${o(e.name)}</h2><div class="carried-by">${S[e.role]}</div><div class="round">${o(e.round)}</div></header>
    ${n?`<img class="gun" src="${d(n)}" width="896" height="304" alt="" loading="lazy">`:``}
    <div class="body">
      ${function(e){let t=(t,n,C)=>{let T=function(e){if(e>=100)return{fill:`#efd07b`,text:`#1c302e`};let t=Math.max(0,Math.min(1,e/100)),n=(e,n)=>Math.round(e+(n-e)*t);return{fill:`rgb(${n(52,243)},${n(73,142)},${n(71,123)})`,text:t>.55?`#1c302e`:`#edf0e7`}}(e.damage[t]);return`<g class="zone" data-zone="${t}">${n.replace(`/>`,` fill="${T.fill}"/>`)}${C?`<text x="${C[0]}" y="${C[1]}" fill="${T.text}">${e.damage[t]}</text>`:``}</g>`};return`<svg class="figure" viewBox="0 0 120 250" role="img" aria-label="Damage by body part for the ${o(e.name)}">
    ${t(`legs`,`<rect x="37" y="146" width="21" height="98" rx="6"/>`,[47.5,200])}
    ${t(`legs`,`<rect x="62" y="146" width="21" height="98" rx="6"/>`)}
    ${t(`arms`,`<rect x="11" y="56" width="20" height="88" rx="8"/>`,[21,104])}
    ${t(`arms`,`<rect x="89" y="56" width="20" height="88" rx="8"/>`)}
    ${t(`stomach`,`<rect x="35" y="104" width="50" height="42" rx="4"/>`,[60,130])}
    ${t(`chest`,`<rect x="33" y="54" width="54" height="50" rx="8"/>`,[60,84])}
    ${t(`head`,`<circle cx="60" cy="28" r="21"/>`,[60,34])}
  </svg>`}(e)}
      <table class="zones"><thead><tr><th></th><th>Damage</th><th>Hits to kill</th><th>Time to kill</th></tr></thead><tbody>${T}</tbody></table>
    </div>
    <dl class="stats">
      <div><dt>Rounds per reload</dt><dd>${e.magazine}<small> + ${e.reserve} spare</small></dd></div>
      <div><dt>Reload</dt><dd>${s(v(e)/30)}</dd></div>
      <div><dt>Rate of fire</dt><dd>${Math.round(h(e))}<small> rounds/min in game${_===void 0?``:` · ${_===f?_:`${_}–${f}`} historical`}</small></dd></div>
      <div><dt>Muzzle velocity</dt><dd>${m(e)} m/s<small> in game · ${e.historical.muzzleVelocity} m/s ${a}</small></dd></div>
      ${e.role===`machineGun`?`<div><dt>Aimed spread</dt><dd>±${(t.unbracedAimed*30).toFixed(1)} m<small> at 30 m held standing · ±${(t.bracedAimed*30).toFixed(1)} m prone or rested on cover · ±${(t.moving*30).toFixed(1)} m moving</small></dd></div>`:``}
    </dl>
    ${function(e){let t=x(e),n=x(e,!0);return!e.armour||!t||!n?``:`<dl class="stats armour">
      <div><dt>Hull damage per hit</dt><dd>${e.armour.hull}<small> of 600 · ×${e.armour.slit} through the vision slits</small></dd></div>
      <div><dt>Hits to stop a tank</dt><dd>${t.immobilize}<small> to throw a track · ${n.immobilize} at the slits</small></dd></div>
      <div><dt>Hits to knock it out</dt><dd>${t.knockOut}<small> · ${n.knockOut} at the slits</small></dd></div>
      <div><dt>Crew wounded</dt><dd>${Math.round(e.armour.crew*100)}%<small> of hits · ${e.armour.crewDamage} damage · twice as often at the slits</small></dd></div>
    </dl>`}(e)}
    <p class="summary">${o(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${o(e.approximate)}</p>`:``}
    <p class="note">${o(e.historical.note)}${e.falloff?` Damage falls to ${Math.round(e.falloff.minimum*100)}% between ${e.falloff.start} and ${e.falloff.end} m.`:``}</p>
  </article>`}function c(e){let[t,n]=i.flightTicks.map(e=>e/30);return`<article class="card mortar">
    <header><div class="eyebrow">TRENCH MORTAR</div><h2>${o(e.name)}</h2><div class="carried-by">Gunner, on maps with artillery</div><div class="round">${o(e.bomb)}</div></header>
    <dl class="stats">
      <div><dt>Range</dt><dd>${i.minRange}–${i.maxRange} m<small> set with forward/back, or on the map while you hold aim · ${o(e.historical.range)} historical</small></dd></div>
      <div><dt>Blast</dt><dd>${l.radius} m<small> · ${l.damage} damage at the burst, falling to nothing at the edge · hurts both sides</small></dd></div>
      <div><dt>Bombs</dt><dd>${i.bombs}<small> per life · refilled on respawn</small></dd></div>
      <div><dt>Rate of fire</dt><dd>${s(i.loadTicks/30)}<small> between bombs</small></dd></div>
      <div><dt>Flight</dt><dd>${s(t)}–${s(n)}<small> from the shortest to the longest range</small></dd></div>
      <div><dt>Landing spread</dt><dd>±${i.spread} m<small> settled · up to ±${i.spread+i.bloomMax} m just after moving or firing</small></dd></div>
    </dl>
    <p class="summary">${o(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${o(e.approximate)}</p>`:``}
    <p class="note">${o(e.historical.calibre)}. ${o(e.historical.note)}</p>
  </article>`}var E=[{label:`Weapon`,value:e=>e.name},{label:`Faction`,value:e=>[e.faction,...e.alsoIssuedTo??[]].map(e=>n[e].name).join(`, `)},{label:`Role`,value:e=>y[e.role]},...g.map(e=>({label:e.label,value:t=>t.damage[e.id]})),{label:`Chest time to kill`,value:e=>C(e,`chest`),show:e=>s(C(e,`chest`))},{label:`Rate (rounds/min)`,value:h,show:e=>String(Math.round(h(e)))},{label:`Rounds per reload`,value:e=>e.magazine},{label:`Reload`,value:e=>v(e)/30,show:e=>s(v(e)/30)},{label:`Velocity in game (m/s)`,value:e=>m(e)},{label:`Hits to knock out a tank`,value:e=>x(e)?.knockOut??1/0,show:e=>String(x(e)?.knockOut??`—`)},{label:`Reference velocity (m/s)`,value:e=>e.historical.muzzleVelocity}],D={column:0,ascending:!0};function O(e){let t=[...f.map(e=>[e,n[e].name]),[`compare`,`Compare`]],C=e===`compare`?function(){let e=[...T].sort((e,t)=>{let n=E[D.column].value(e),C=E[D.column].value(t),T=typeof n==`number`&&typeof C==`number`?n-C:String(n).localeCompare(String(C));return D.ascending?T:-T});return`<p class="lede">Every weapon in one table. Select a heading to sort; gold damage kills in one hit.</p>
    <div class="table-wrap"><table class="compare"><thead><tr>${E.map((e,t)=>`<th scope="col" aria-sort="${t===D.column?D.ascending?`ascending`:`descending`:`none`}"><button data-sort="${t}">${e.label}${t===D.column?D.ascending?` ▲`:` ▼`:``}</button></th>`).join(``)}</tr></thead><tbody>${e.map(e=>`<tr>${E.map((t,n)=>{let C=t.show?t.show(e):t.value(e),T=g[n-3],_=T&&e.damage[T.id]>=100?` class="kill-cell"`:``;return n===0?`<th scope="row">${o(String(C))}</th>`:`<td${_}>${o(String(C))}</td>`}).join(``)}</tr>`).join(``)}</tbody></table></div>`}():`<div class="cards">${T.filter(t=>_(t,e)).sort((e,t)=>r(e)-r(t)).map(t=>({...t,faction:e})).map(w).join(``)}${a.filter(t=>t.faction===e).map(c).join(``)}</div>`;p.innerHTML=`<nav class="tabs" role="tablist">${t.map(([t,n])=>`<button role="tab" aria-selected="${t===e}" data-tab="${t}">${o(n)}</button>`).join(``)}</nav>
    <section>${C}</section>
    <footer><p>Damage and time to kill assume full health, close range and a clear shot. Pistol damage drops over distance. Time starts with the first hit. A bot's bolt-action rifle needs two hits to the chest, not one, and a bot's scoped rifle two to the stomach. Ordinary rounds only blur a tank crew's view; tank hits assume the side plates unless the vision slits are named.</p></footer>`,p.querySelectorAll(`[data-tab]`).forEach(e=>e.onclick=()=>{let t=e.dataset.tab;history.replaceState(null,``,`#`+t),O(t)}),p.querySelectorAll(`[data-sort]`).forEach(e=>e.onclick=()=>{let t=Number(e.dataset.sort);D={column:t,ascending:t===D.column?!D.ascending:t<3},O(`compare`)})}var k=location.hash.slice(1);O(k===`compare`||f.includes(k)?k:f[0]);