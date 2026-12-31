// Serves the build with a coloured picture and a fixed grid laid into the phone page, and keeps what each touch reports.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const dist = process.env.DIST ?? "dist";
const inject = `<script>(()=>{
 const q=new URLSearchParams(location.search), way=q.get("way")||"now"; 
 if(way==="early") document.querySelector('meta[name="viewport"]').setAttribute("content","width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
 const tell=(o)=>fetch("/told?"+new URLSearchParams(o));
 const facts=()=>({way,run:q.get("run"),w:innerWidth,h:innerHeight,sx:scrollX,sy:scrollY,vx:visualViewport.offsetLeft,vy:visualViewport.offsetTop,px:visualViewport.pageLeft,py:visualViewport.pageTop,vw:visualViewport.width,fit:(document.querySelector('meta[name="viewport"]').content.match(/viewport-fit=\\w+/)||["none"])[0],canvasLeft:document.querySelector("#game").getBoundingClientRect().left});
 if(!q.has("phone")) return;
 setTimeout(()=>{
  document.querySelector(".phone-start")?.style.setProperty("visibility","hidden");
  const c=document.querySelector("#game"); c.style.background="linear-gradient(90deg,#c22 0 50%,#2a2 50%)";
  const g=document.createElement("div"); g.id="grid"; g.style.cssText="position:fixed;inset:0;z-index:99;touch-action:none";
  for(let x=0;x<=1000;x+=50) g.innerHTML+='<i style="position:absolute;left:'+x+'px;top:0;bottom:0;width:1px;background:#fff;color:#fff;font:10px Arial">'+x+'</i>';
  for(let y=50;y<=1000;y+=50) g.innerHTML+='<i style="position:absolute;top:'+y+'px;left:0;right:0;height:1px;background:#fff;color:#fff;font:10px Arial">'+y+'</i>';
  g.innerHTML+='<b style="position:absolute;left:calc(50% - 10px);top:calc(50% - 10px);width:20px;height:20px;background:#00f"></b>';
  document.body.append(g);
  g.addEventListener("pointerdown",(e)=>{const d=document.createElement("u");d.style.cssText="position:absolute;width:14px;height:14px;margin:-7px;border-radius:7px;background:#ff0;left:"+e.clientX+"px;top:"+e.clientY+"px";g.append(d);tell({what:"touch",x:e.clientX,y:e.clientY,...facts()})});
  tell({what:"ready",...facts()});
 },6000);
})()</script>`;
createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/told") {
    console.log("TOLD", JSON.stringify(Object.fromEntries(url.searchParams)));
    return res.writeHead(204).end();
  }
  const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  try {
    let body = await readFile(dist + path);
    if (path === "/index.html") body = String(body).replace("<body>", `<body>${inject}`);
    // The way under trial is in the page's address, which its scripts are asked for with.
    const from = req.headers.referer ?? "";
    if (extname(path) === ".js" && /way=contain/.test(from)) body = String(body).replaceAll(", viewport-fit=cover", "");
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");
