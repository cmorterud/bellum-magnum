import"./modulepreload-polyfill-BonPLR5H.js";import{n as e}from"./build-version-D-qtk-oY.js";import{T as t,o as n}from"./loadouts-zEiQvArj.js";import{S as r,_ as i,b as a,d as o,g as s,h as c,m as l,p as u,v as d,w as f,y as p}from"./weapons-CSc83WXS.js";import{t as m}from"./gun-pictures-CoXxGPZn.js";import{a as h,i as g,n as _}from"./mortar-stats-B6tuqV6a.js";import{t as v}from"./public-assets-Lvv4t9iF.js";var y=document.getElementById(`armory-cards`);e();var b=e=>e.replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]),x=e=>e===0?`instant`:`${e.toFixed(2).replace(/\.?0+$/,``)} s`;function S(e){if(e>=100)return{fill:`#efd07b`,text:`#1c302e`};let t=Math.max(0,Math.min(1,e/100)),n=(e,n)=>Math.round(e+(n-e)*t);return{fill:`rgb(${n(52,243)},${n(73,142)},${n(71,123)})`,text:t>.55?`#1c302e`:`#edf0e7`}}function C(e){let t=(t,n,r)=>{let i=S(e.damage[t]);return`<g class="zone" data-zone="${t}">${n.replace(`/>`,` fill="${i.fill}"/>`)}${r?`<text x="${r[0]}" y="${r[1]}" fill="${i.text}">${e.damage[t]}</text>`:``}</g>`};return`<svg class="figure" viewBox="0 0 120 250" role="img" aria-label="Damage by body part for the ${b(e.name)}">
    ${t(`legs`,`<rect x="37" y="146" width="21" height="98" rx="6"/>`,[47.5,200])}
    ${t(`legs`,`<rect x="62" y="146" width="21" height="98" rx="6"/>`)}
    ${t(`arms`,`<rect x="11" y="56" width="20" height="88" rx="8"/>`,[21,104])}
    ${t(`arms`,`<rect x="89" y="56" width="20" height="88" rx="8"/>`)}
    ${t(`stomach`,`<rect x="35" y="104" width="50" height="42" rx="4"/>`,[60,130])}
    ${t(`chest`,`<rect x="33" y="54" width="54" height="50" rx="8"/>`,[60,84])}
    ${t(`head`,`<circle cx="60" cy="28" r="21"/>`,[60,34])}
  </svg>`}var w={rifle:`Rifleman, Medic and Engineer`,semiAuto:`Assault`,carbine:`Rifleman, inside Fort Vaux`,scoped:`Sniper`,periscope:`Sniper`,pistol:`Sniper, Gunner, Medic, Spy and the anti-tank Engineer`,machineGun:`Gunner`,emplaced:`Gunner, set up before it fires`,antiTank:`Engineer, where there are tanks`,shotgun:`Found near the flags. Assault can earn it`,submachineGun:`Found near the flags`},T=e=>e.role===`rifle`?0:e.role===`shotgun`||e.role===`submachineGun`?2:1;function E(e){let n=m(e.name),a=c.map(t=>{let n=p(e,t.id);return`<tr><th scope="row">${t.label}</th><td>${e.damage[t.id]}</td><td>${n===1?`<span class="kill">1 · kill</span>`:n}</td><td>${x(r(e,t.id))}</td></tr>`}).join(``),[o,s]=e.historical.rate??[],f=e.historical.rate?`historical`:`reference`;return`<article class="card">
    <header><div class="eyebrow">${d[e.role].toUpperCase()}</div><h2>${b(e.name)}</h2><div class="carried-by">${w[e.role]}</div><div class="round">${b(e.round)}</div></header>
    ${n?`<img class="gun" src="${v(n)}" width="896" height="304" alt="" loading="lazy">`:``}
    <div class="body">
      ${C(e)}
      <table class="zones"><thead><tr><th></th><th>Damage</th><th>Hits to kill</th><th>Time to kill</th></tr></thead><tbody>${a}</tbody></table>
    </div>
    <dl class="stats">
      <div><dt>Rounds per reload</dt><dd>${e.magazine}<small> + ${e.reserve} spare</small></dd></div>
      <div><dt>Reload</dt><dd>${x(i(e)/30)}</dd></div>
      <div><dt>Rate of fire</dt><dd>${Math.round(l(e))}<small> rounds/min in game${o===void 0?``:` · ${o===s?o:`${o}–${s}`} historical`}</small></dd></div>
      <div><dt>Muzzle velocity</dt><dd>${u(e)} m/s<small> in game · ${e.historical.muzzleVelocity} m/s ${f}</small></dd></div>
      ${e.role===`machineGun`?`<div><dt>Aimed spread</dt><dd>±${(t.unbracedAimed*30).toFixed(1)} m<small> at 30 m held standing · ±${(t.bracedAimed*30).toFixed(1)} m prone or rested on cover · ±${(t.moving*30).toFixed(1)} m moving</small></dd></div>`:``}
    </dl>
    ${O(e)}
    <p class="summary">${b(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${b(e.approximate)}</p>`:``}
    <p class="note">${b(e.historical.note)}${e.falloff?` Damage falls to ${Math.round(e.falloff.minimum*100)}% between ${e.falloff.start} and ${e.falloff.end} m.`:``}</p>
  </article>`}function D(e){let[t,n]=g.flightTicks.map(e=>e/30);return`<article class="card mortar">
    <header><div class="eyebrow">TRENCH MORTAR</div><h2>${b(e.name)}</h2><div class="carried-by">Gunner, on maps with artillery</div><div class="round">${b(e.bomb)}</div></header>
    <dl class="stats">
      <div><dt>Range</dt><dd>${g.minRange}–${g.maxRange} m<small> set with forward/back, or on the map while you hold aim · ${b(e.historical.range)} historical</small></dd></div>
      <div><dt>Blast</dt><dd>${_.radius} m<small> · ${_.damage} damage at the burst, falling to nothing at the edge · hurts both sides</small></dd></div>
      <div><dt>Bombs</dt><dd>${g.bombs}<small> per life · refilled on respawn</small></dd></div>
      <div><dt>Rate of fire</dt><dd>${x(g.loadTicks/30)}<small> between bombs</small></dd></div>
      <div><dt>Flight</dt><dd>${x(t)}–${x(n)}<small> from the shortest to the longest range</small></dd></div>
      <div><dt>Landing spread</dt><dd>±${g.spread} m<small> settled · up to ±${g.spread+g.bloomMax} m just after moving or firing</small></dd></div>
    </dl>
    <p class="summary">${b(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${b(e.approximate)}</p>`:``}
    <p class="note">${b(e.historical.calibre)}. ${b(e.historical.note)}</p>
  </article>`}function O(e){let t=a(e),n=a(e,!0);return!e.armour||!t||!n?``:`<dl class="stats armour">
      <div><dt>Hull damage per hit</dt><dd>${e.armour.hull}<small> of 600 · ×${e.armour.slit} through the vision slits</small></dd></div>
      <div><dt>Hits to stop a tank</dt><dd>${t.immobilize}<small> to throw a track · ${n.immobilize} at the slits</small></dd></div>
      <div><dt>Hits to knock it out</dt><dd>${t.knockOut}<small> · ${n.knockOut} at the slits</small></dd></div>
      <div><dt>Crew wounded</dt><dd>${Math.round(e.armour.crew*100)}%<small> of hits · ${e.armour.crewDamage} damage · twice as often at the slits</small></dd></div>
    </dl>`}var k=[{label:`Weapon`,value:e=>e.name},{label:`Faction`,value:e=>[e.faction,...e.alsoIssuedTo??[]].map(e=>n[e].name).join(`, `)},{label:`Role`,value:e=>d[e.role]},...c.map(e=>({label:e.label,value:t=>t.damage[e.id]})),{label:`Chest time to kill`,value:e=>r(e,`chest`),show:e=>x(r(e,`chest`))},{label:`Rate (rounds/min)`,value:l,show:e=>String(Math.round(l(e)))},{label:`Rounds per reload`,value:e=>e.magazine},{label:`Reload`,value:e=>i(e)/30,show:e=>x(i(e)/30)},{label:`Velocity in game (m/s)`,value:e=>u(e)},{label:`Hits to knock out a tank`,value:e=>a(e)?.knockOut??1/0,show:e=>String(a(e)?.knockOut??`—`)},{label:`Reference velocity (m/s)`,value:e=>e.historical.muzzleVelocity}],A={column:0,ascending:!0};function j(){let e=[...f].sort((e,t)=>{let n=k[A.column].value(e),r=k[A.column].value(t),i=typeof n==`number`&&typeof r==`number`?n-r:String(n).localeCompare(String(r));return A.ascending?i:-i});return`<p class="lede">Every weapon in one table. Select a heading to sort; gold damage kills in one hit.</p>
    <div class="table-wrap"><table class="compare"><thead><tr>${k.map((e,t)=>`<th scope="col" aria-sort="${t===A.column?A.ascending?`ascending`:`descending`:`none`}"><button data-sort="${t}">${e.label}${t===A.column?A.ascending?` ▲`:` ▼`:``}</button></th>`).join(``)}</tr></thead><tbody>${e.map(e=>`<tr>${k.map((t,n)=>{let r=t.show?t.show(e):t.value(e),i=c[n-3],a=i&&e.damage[i.id]>=100?` class="kill-cell"`:``;return n===0?`<th scope="row">${b(String(r))}</th>`:`<td${a}>${b(String(r))}</td>`}).join(``)}</tr>`).join(``)}</tbody></table></div>`}function M(e){let t=[...o.map(e=>[e,n[e].name]),[`compare`,`Compare`]],r=e===`compare`?j():`<div class="cards">${f.filter(t=>s(t,e)).sort((e,t)=>T(e)-T(t)).map(t=>({...t,faction:e})).map(E).join(``)}${h.filter(t=>t.faction===e).map(D).join(``)}</div>`;y.innerHTML=`<nav class="tabs" role="tablist">${t.map(([t,n])=>`<button role="tab" aria-selected="${t===e}" data-tab="${t}">${b(n)}</button>`).join(``)}</nav>
    <section>${r}</section>
    <footer><p>Damage and time to kill assume full health, close range and a clear shot. Pistol damage drops over distance. Time starts with the first hit. A bot's bolt-action rifle needs two hits to the chest, not one, and a bot's scoped rifle two to the stomach. Ordinary rounds only blur a tank crew's view; tank hits assume the side plates unless the vision slits are named.</p></footer>`,y.querySelectorAll(`[data-tab]`).forEach(e=>e.onclick=()=>{let t=e.dataset.tab;history.replaceState(null,``,`#`+t),M(t)}),y.querySelectorAll(`[data-sort]`).forEach(e=>e.onclick=()=>{let t=Number(e.dataset.sort);A={column:t,ascending:t===A.column?!A.ascending:t<3},M(`compare`)})}var N=location.hash.slice(1);M(N===`compare`||o.includes(N)?N:o[0]);