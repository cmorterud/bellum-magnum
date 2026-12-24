import"./modulepreload-polyfill-BonPLR5H.js";import{n as e}from"./build-version-CgEhc77a.js";import{a as t,x as n}from"./loadouts-rrMdiV76.js";import{C as r,_ as i,f as a,g as o,h as s,m as c,p as l,u,v as d,x as f,y as p}from"./weapons-D40JFWUE.js";import{a as m,i as h,n as g}from"./mortar-stats-BeuU1hCc.js";var _=document.getElementById(`armory`);e();var v=e=>e.replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]),y=e=>e===0?`instant`:`${e.toFixed(2).replace(/\.?0+$/,``)} s`;function b(e){if(e>=100)return{fill:`#efd07b`,text:`#1c302e`};let t=Math.max(0,Math.min(1,e/100)),n=(e,n)=>Math.round(e+(n-e)*t);return{fill:`rgb(${n(52,243)},${n(73,142)},${n(71,123)})`,text:t>.55?`#1c302e`:`#edf0e7`}}function x(e){let t=(t,n,r)=>{let i=b(e.damage[t]);return`<g class="zone" data-zone="${t}">${n.replace(`/>`,` fill="${i.fill}"/>`)}${r?`<text x="${r[0]}" y="${r[1]}" fill="${i.text}">${e.damage[t]}</text>`:``}</g>`};return`<svg class="figure" viewBox="0 0 120 250" role="img" aria-label="Damage by body part for the ${v(e.name)}">
    ${t(`legs`,`<rect x="37" y="146" width="21" height="98" rx="6"/>`,[47.5,200])}
    ${t(`legs`,`<rect x="62" y="146" width="21" height="98" rx="6"/>`)}
    ${t(`arms`,`<rect x="11" y="56" width="20" height="88" rx="8"/>`,[21,104])}
    ${t(`arms`,`<rect x="89" y="56" width="20" height="88" rx="8"/>`)}
    ${t(`stomach`,`<rect x="35" y="104" width="50" height="42" rx="4"/>`,[60,130])}
    ${t(`chest`,`<rect x="33" y="54" width="54" height="50" rx="8"/>`,[60,84])}
    ${t(`head`,`<circle cx="60" cy="28" r="21"/>`,[60,34])}
  </svg>`}function S(e){let t=c.map(t=>{let n=d(e,t.id);return`<tr><th scope="row">${t.label}</th><td>${e.damage[t.id]}</td><td>${n===1?`<span class="kill">1 · kill</span>`:n}</td><td>${y(f(e,t.id))}</td></tr>`}).join(``),[r,s]=e.historical.rate??[],u=e.historical.rate?`historical`:`reference`;return`<article class="card">
    <header><div class="eyebrow">${i[e.role].toUpperCase()}</div><h2>${v(e.name)}</h2><div class="round">${v(e.round)}</div></header>
    <div class="body">
      ${x(e)}
      <table class="zones"><thead><tr><th></th><th>Damage</th><th>Hits to kill</th><th>Time to kill</th></tr></thead><tbody>${t}</tbody></table>
    </div>
    <dl class="stats">
      <div><dt>Rounds per reload</dt><dd>${e.magazine}<small> + ${e.reserve} spare</small></dd></div>
      <div><dt>Reload</dt><dd>${y(o(e)/30)}</dd></div>
      <div><dt>Rate of fire</dt><dd>${Number(l(e).toFixed(2))}<small> rounds/min in game${r===void 0?``:` · ${r===s?r:`${r}–${s}`} historical`}</small></dd></div>
      <div><dt>Muzzle velocity</dt><dd>${a(e)} m/s<small> in game · ${e.historical.muzzleVelocity} m/s ${u}</small></dd></div>
      ${e.role===`machineGun`?`<div><dt>Aimed spread</dt><dd>±${(n.unbracedAimed*30).toFixed(1)} m<small> at 30 m held standing · ±${(n.bracedAimed*30).toFixed(1)} m prone or rested on cover · ±${(n.moving*30).toFixed(1)} m moving</small></dd></div>`:``}
    </dl>
    ${w(e)}
    <p class="summary">${v(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${v(e.approximate)}</p>`:``}
    <p class="note">${v(e.historical.note)}${e.falloff?` Damage falls to ${Math.round(e.falloff.minimum*100)}% between ${e.falloff.start} and ${e.falloff.end} m.`:``}</p>
  </article>`}function C(e){let[t,n]=h.flightTicks.map(e=>e/30);return`<article class="card mortar">
    <header><div class="eyebrow">TRENCH MORTAR</div><h2>${v(e.name)}</h2><div class="round">${v(e.bomb)}</div></header>
    <dl class="stats">
      <div><dt>Range</dt><dd>${h.minRange}–${h.maxRange} m<small> set with forward/back · ${v(e.historical.range)} historical</small></dd></div>
      <div><dt>Blast</dt><dd>${g.radius} m<small> · ${g.damage} damage at the burst, falling to nothing at the edge · hurts both sides</small></dd></div>
      <div><dt>Bombs</dt><dd>${h.bombs}<small> per life · refilled on respawn</small></dd></div>
      <div><dt>Rate of fire</dt><dd>${y(h.loadTicks/30)}<small> between bombs</small></dd></div>
      <div><dt>Flight</dt><dd>${y(t)}–${y(n)}<small> from the shortest to the longest range</small></dd></div>
      <div><dt>Landing spread</dt><dd>±${h.spread} m<small> settled · up to ±${h.spread+h.bloomMax} m just after moving or firing</small></dd></div>
    </dl>
    <p class="summary">${v(e.summary)}</p>
    ${e.approximate?`<p class="approximate"><strong>Approximate.</strong> ${v(e.approximate)}</p>`:``}
    <p class="note">${v(e.historical.calibre)}. ${v(e.historical.note)}</p>
  </article>`}function w(e){let t=p(e),n=p(e,!0);return!e.armour||!t||!n?``:`<dl class="stats armour">
      <div><dt>Hull damage per hit</dt><dd>${e.armour.hull}<small> of 600 · ×${e.armour.slit} through the vision slits</small></dd></div>
      <div><dt>Hits to stop a tank</dt><dd>${t.immobilize}<small> to throw a track · ${n.immobilize} at the slits</small></dd></div>
      <div><dt>Hits to knock it out</dt><dd>${t.knockOut}<small> · ${n.knockOut} at the slits</small></dd></div>
      <div><dt>Crew wounded</dt><dd>${Math.round(e.armour.crew*100)}%<small> of hits · ${e.armour.crewDamage} damage · twice as often at the slits</small></dd></div>
    </dl>`}var T=[{label:`Weapon`,value:e=>e.name},{label:`Faction`,value:e=>[e.faction,...e.alsoIssuedTo??[]].map(e=>t[e].name).join(`, `)},{label:`Role`,value:e=>i[e.role]},...c.map(e=>({label:e.label,value:t=>t.damage[e.id]})),{label:`Chest time to kill`,value:e=>f(e,`chest`),show:e=>y(f(e,`chest`))},{label:`Rate (rounds/min)`,value:l,show:e=>l(e).toFixed(2).replace(/\.?0+$/,``)},{label:`Rounds per reload`,value:e=>e.magazine},{label:`Reload`,value:e=>o(e)/30,show:e=>y(o(e)/30)},{label:`Velocity in game (m/s)`,value:e=>a(e)},{label:`Hits to knock out a tank`,value:e=>p(e)?.knockOut??1/0,show:e=>String(p(e)?.knockOut??`—`)},{label:`Reference velocity (m/s)`,value:e=>e.historical.muzzleVelocity}],E={column:0,ascending:!0};function D(){let e=[...r].sort((e,t)=>{let n=T[E.column].value(e),r=T[E.column].value(t),i=typeof n==`number`&&typeof r==`number`?n-r:String(n).localeCompare(String(r));return E.ascending?i:-i});return`<p class="lede">Every weapon in one table. Select a heading to sort; gold damage kills in one hit.</p>
    <div class="table-wrap"><table class="compare"><thead><tr>${T.map((e,t)=>`<th scope="col" aria-sort="${t===E.column?E.ascending?`ascending`:`descending`:`none`}"><button data-sort="${t}">${e.label}${t===E.column?E.ascending?` ▲`:` ▼`:``}</button></th>`).join(``)}</tr></thead><tbody>${e.map(e=>`<tr>${T.map((t,n)=>{let r=t.show?t.show(e):t.value(e),i=c[n-3],a=i&&e.damage[i.id]>=100?` class="kill-cell"`:``;return n===0?`<th scope="row">${v(String(r))}</th>`:`<td${a}>${v(String(r))}</td>`}).join(``)}</tr>`).join(``)}</tbody></table></div>`}function O(e){let n=[...u.map(e=>[e,t[e].name]),[`compare`,`Compare`]],i=e===`compare`?D():`<div class="cards">${r.filter(t=>s(t,e)).map(t=>({...t,faction:e})).map(S).join(``)}${m.filter(t=>t.faction===e).map(C).join(``)}</div>`;_.innerHTML=`<header class="masthead">
      <a class="back" href="../">← Back to the game</a>
      <div class="eyebrow">BELLUM MAGNUM</div><h1>Weapons</h1>
      <p>Live weapon stats for Britain, Imperial Germany, France, and at Gallipoli the ANZAC and Ottoman armies. Riflemen and marksmen carry bolt-action rifles; inside Fort Vaux, French and German riflemen carry a carbine instead. Support can carry a light machine gun (none reached Gallipoli in 1915) or take an emplacement kit on any map, and where tanks fight, an anti-tank kit whose rounds go through tank plate. On maps with artillery, Support can also set up a trench mortar that lobs bombs one trench line ahead. Each role has a pistol.</p>
    </header>
    <nav class="tabs" role="tablist">${n.map(([t,n])=>`<button role="tab" aria-selected="${t===e}" data-tab="${t}">${v(n)}</button>`).join(``)}</nav>
    <section>${i}</section>
    <footer><p>Damage and time to kill assume full health, close range and a clear shot. Pistol damage drops over distance. Time starts with the first hit. Ordinary rounds only blur a tank crew's view; tank hits assume the side plates unless the vision slits are named.</p></footer>`,_.querySelectorAll(`[data-tab]`).forEach(e=>e.onclick=()=>{let t=e.dataset.tab;history.replaceState(null,``,`#`+t),O(t)}),_.querySelectorAll(`[data-sort]`).forEach(e=>e.onclick=()=>{let t=Number(e.dataset.sort);E={column:t,ascending:t===E.column?!E.ascending:t<3},O(`compare`)})}var k=location.hash.slice(1);O(k===`compare`||u.includes(k)?k:u[0]);