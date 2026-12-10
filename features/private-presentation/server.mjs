import {createHash, timingSafeEqual} from 'node:crypto';
import {page} from './view.mjs';
const ROOT='/review/bet365';
const COOKIE='__Secure-bet365-review';
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Cookie','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const digest=s=>createHash('sha256').update(s).digest('hex');
function valid(token,manifest){return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token)&&typeof manifest?.tokenHash==='string'&&manifest.tokenHash.length===64&&timingSafeEqual(Buffer.from(digest(token)),Buffer.from(manifest.tokenHash));}
function reply(body,status=200,extra={}){return new Response(body,{status,headers:{...headers,...extra}});}
export async function handlePresentation(request,store){
 const url=new URL(request.url), path=url.pathname.replace(/\/$/,'');
 if(![ROOT,ROOT+'/unlock',ROOT+'/video',ROOT+'/powerpoint',ROOT+'/poster',ROOT+'/manifest'].includes(path))return reply('Not found',404);
 if(!['GET','HEAD','POST'].includes(request.method))return reply('Method not allowed',405);
 const manifest=await store.get('bet365/manifest',{type:'json'});
 if(!manifest||manifest.revoked||!Number.isFinite(Date.parse(manifest.expiresAt))||Date.parse(manifest.expiresAt)<=Date.now())return reply('This private presentation link is unavailable. Please request a fresh link.',404);
 if(path===ROOT+'/unlock'){
  if(request.method!=='POST')return reply('Method not allowed',405);
  if(request.headers.get('origin')!==url.origin)return reply('Access denied',403);
  const body=await request.text();if(body.length>256)return reply('Invalid link',400);
  let token;try{token=JSON.parse(body).key;}catch{return reply('Invalid link',400);}
  if(!valid(token,manifest))return reply('Invalid or expired private link',403);
  return reply(null,204,{'Set-Cookie':`${COOKIE}=${token}; Path=${ROOT}; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`});
 }
 if(request.method==='POST')return reply('Method not allowed',405);
 const token=request.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 const authorized=valid(token,manifest);
 if(path===ROOT)return reply(request.method==='HEAD'?null:page(authorized),200,{'Content-Type':'text/html; charset=utf-8'});
 if(!authorized)return reply('Private link required',401);
 if(path===ROOT+'/manifest')return reply(JSON.stringify({powerpoint:{bytes:manifest.powerpoint.bytes,parts:manifest.powerpoint.chunks.length,name:manifest.powerpoint.name}}),200,{'Content-Type':'application/json'});
 const kind=path.split('/').at(-1), asset=manifest[kind];
 if(!asset||!Array.isArray(asset.chunks))return reply('Not found',404);
 if(kind==='powerpoint'){
  const part=url.searchParams.get('part');if(!part||!/^\d+$/.test(part)||Number(part)>=asset.chunks.length)return reply('Invalid part',400);
  const chunk=asset.chunks[Number(part)];const data=await store.get(chunk.key,{type:'arrayBuffer'});
  if(!data||digest(Buffer.from(data))!==chunk.sha256)return reply('Media unavailable',503);
  return reply(request.method==='HEAD'?null:data,200,{'Content-Type':'application/octet-stream','Content-Length':String(data.byteLength)});
 }
 const range=request.headers.get('range');let start=0,end=asset.bytes-1;
 if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return reply(null,416,{'Content-Range':`bytes */${asset.bytes}`});if(!m[1])start=Math.max(0,asset.bytes-Number(m[2]));else{start=Number(m[1]);if(m[2])end=Math.min(Number(m[2]),end);}}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=asset.bytes||end<start)return reply(null,416,{'Content-Range':`bytes */${asset.bytes}`});
 // Keep every function response below hosting limits; browsers request successive ranges.
 end=Math.min(end,start+2*1024*1024-1);
 const status=range||end<asset.bytes-1?206:200;
 const outHeaders={'Content-Type':kind==='video'?'video/mp4':'image/jpeg','Accept-Ranges':'bytes','Content-Length':String(end-start+1),...(status===206?{'Content-Range':`bytes ${start}-${end}/${asset.bytes}`}:{})};
 if(request.method==='HEAD')return reply(null,status,outHeaders);
 let offset=0;const parts=[];
 for(const chunk of asset.chunks){const chunkEnd=offset+chunk.bytes-1;if(chunkEnd>=start&&offset<=end){const raw=await store.get(chunk.key,{type:'arrayBuffer'});if(!raw||digest(Buffer.from(raw))!==chunk.sha256)return reply('Media unavailable',503);parts.push(Buffer.from(raw).subarray(Math.max(0,start-offset),Math.min(chunk.bytes,end-offset+1)));}offset+=chunk.bytes;if(offset>end)break;}
 return reply(Buffer.concat(parts),status,outHeaders);
}
