const s=self,e=[];s.onmessage=o=>{e.push(o)};import("./worker-main-CzNVKp1v.js").then(({handle:o})=>{s.onmessage=o;for(const t of e.splice(0))o(t)},o=>{setTimeout(()=>{throw o})});
