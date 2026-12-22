const s=self,e=[];s.onmessage=o=>{e.push(o)};import("./worker-main-Bg3upaBO.js").then(({handle:o})=>{s.onmessage=o;for(const t of e.splice(0))o(t)},o=>{setTimeout(()=>{throw o})});
