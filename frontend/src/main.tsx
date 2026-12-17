import React,{useState as state,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query'
import {Aperture,LayoutDashboard,MessagesSquare,ChartNoAxesCombined,FlaskConical,SquareTerminal,ShieldCheck,Network,BookOpen,Sun,Moon,Search,Menu,X,ArrowUpRight,Activity,CircleCheck,ScanEye,Timer,Coins,ChevronRight,Layers,ArrowRight,Store,Database} from 'lucide-react'
import * as D from '@radix-ui/react-dialog'
import {motion,animate} from 'framer-motion'
import {ResponsiveContainer,AreaChart,Area,CartesianGrid,XAxis,YAxis,Tooltip,PieChart,Pie,Cell} from 'recharts'
import '@fontsource-variable/inter/index.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './style.css'
const qc=new QueryClient()
type Row={id:string;question:string;answer:string;intent:string;sentiment:string;failure:string;severity:string;claims:{span:string;source:string;evidence:string;verdict:string}[];scores:Record<string,number>;rationale:string;summary:string;ms:number;cost:number;check:{pass:boolean;hallucination:boolean}}
type Metrics={n:number;passed:number;rate:number;ci:number[];hall:number;hall_ci:number[];mean:number;p50:number;p95:number;cost:number}
type Overview={nodes:string[];metrics:Metrics;role:string;available:boolean;mode:string;summary:string;meta:{scores:number[][];matrix:number[][];labels:string[]};tests:{text:string;passed:boolean}[];counts:Record<string,number>}
async function api<T>(path:string,body?:object):Promise<T>{
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 if(!r.ok)throw Error((await r.json()).detail||r.statusText)
 return r.json()
}
function get<T>(path:string){return useQuery({queryKey:[path],queryFn:()=>api<T>(path),retry:1})}
const pages=['Overview','Conversations']
const icons=[LayoutDashboard,MessagesSquare,ChartNoAxesCombined,SquareTerminal,FlaskConical,Activity,ShieldCheck,BookOpen]
const url=(p:number)=>p?'/'+pages[p].toLowerCase().replaceAll(' ','-'):'/'
const current=()=>Math.max(0,pages.findIndex((_,i)=>url(i)===location.pathname))
const pretty=(s:string)=>s.replaceAll('_',' ').replace(/^./,m=>m.toUpperCase())
const colors=['#a68aff','#55d6ea','#ffab76','#fa779f','#5ca0ff','#64dbb1','#7684a2']
function Modal({title,children,close,drawer=false}:{title:string;children:React.ReactNode;close:()=>void;drawer?:boolean}){
 return <D.Root open onOpenChange={close}><D.Portal><D.Overlay className="overlay"/><D.Content aria-describedby={undefined} className={drawer?'drawer panel':'modal panel'}><div className="row"><D.Title>{title}</D.Title><D.Close aria-label="Close"><X/></D.Close></div>{children}</D.Content></D.Portal></D.Root>
}
function App(){
 const [page,set]=state(current),[menu,M]=state(false),[palette,P]=state(false),[q,Q]=state(''),[light,L]=state(localStorage.theme==='light'),[err,E]=state('')
 const o=get<Overview>('overview'),c=get<Row[]>('conversations')
 function go(i:number){history.pushState(null,'',url(i));set(i);M(false);P(false);Q('');scrollTo(0,0)}
 useEffect(()=>{document.documentElement.classList.toggle('light',light);localStorage.theme=light?'light':'dark'},[light])
 useEffect(()=>{window.onpopstate=()=>set(current());window.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();P(true)}if(e.key==='Escape')M(false)}},[])
 if(o.isError||c.isError)return <div className="p-8">Workspace unavailable. <button onClick={()=>location.reload()}>Retry</button></div>
 if(!o.data||!c.data)return <div className="animate-pulse p-12">Waking up the server…<div className="panel h-64 mt-8"/></div>
 const d=o.data,rows=c.data
 async function login(role:string){try{await api('auth/demo-login',{role});await qc.invalidateQueries();E('')}catch(e){E(String(e))}}
 return <>{menu&&<div className="overlay" onClick={()=>M(false)}/>}<aside className={menu?'show':''}>
 <div className="brand"><Aperture/>AgentLens <small>AI</small></div>
 <div className="tenant"><Store/><div><b>ShopEase</b><small>Synthetic workspace</small></div></div>
 {pages.map((p,i)=>{const Icon=icons[i];return <React.Fragment key={p}>{[0,3,6].includes(i)&&<label>{i===0?'Monitor':i===3?'Optimize':'Workspace'}</label>}<button className={page===i?'active':''} onClick={()=>go(i)}><Icon/>{p}</button></React.Fragment>})}
 <a className="repo" href="https://github.com/anilkumargadi27-hub/-AgentLens-AI"><Layers/>GitHub repository <ArrowUpRight/></a></aside>
 <main><header><button className="mobile" aria-label="Menu" onClick={()=>M(true)}><Menu/></button><span className="crumb">Workspace <ChevronRight/></span><b>{pages[page]}</b><button className="search" aria-label="Search pages" onClick={()=>P(true)}><Search/><span>Quick find</span><kbd>⌘ K</kbd></button><button aria-label="Toggle theme" onClick={()=>L(!light)}>{light?<Moon/>:<Sun/>}</button><select value={d.role} aria-label="Demo role" onChange={e=>login(e.target.value)}>{['viewer','analyst','admin'].map(r=><option key={r} value={r}>{pretty(r)}</option>)}</select></header>
 <motion.section key={page} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>{err}<div className="row intro"><h1>{pages[page]}</h1><span className="badge"><Database/>Cached run · {d.mode}</span></div>
 {page===0?<Home {...{d,rows,go}}/>:page===1?<Conversations rows={rows}/>:null}
 <footer>Built by Gadi Anilkumar, B.Tech CSE (AIML), Mohan Babu University · <a href="https://github.com/anilkumargadi27-hub/-AgentLens-AI">GitHub ↗</a></footer></motion.section></main>
 {palette&&<Modal title="Jump to a page" close={()=>P(false)}><input autoFocus placeholder="Search pages" value={q} onChange={e=>Q(e.target.value)}/>{pages.map((p,i)=>p.toLowerCase().includes(q.toLowerCase())&&<button key={p} onClick={()=>go(i)}>{p}<ArrowRight/></button>)}</Modal>}</>
}
function Count({v}:{v:number}){const [x,set]=state(0);useEffect(()=>{const a=animate(0,v,{duration:.55,onUpdate:set});return ()=>a.stop()},[v]);return <>{x.toFixed(2)}</>}
function Wave(){return <svg viewBox="0 0 600 180" className="wave" preserveAspectRatio="none" aria-hidden><defs><linearGradient id="w"><stop stopColor="#7048ff" stopOpacity="0"/><stop offset=".47" stopColor="#9263ff"/><stop offset=".8" stopColor="#50ccff"/><stop offset="1" stopColor="#46eadf"/></linearGradient></defs>{Array.from({length:45},(_,i)=><path key={i} d={`M0 ${85+i*2} C180 ${-70+i*4} 205 ${250-i*3} 345 ${111-i*1.6} S480 ${-55+i*7} 610 ${90-i*1.5}`} fill="none" stroke="url(#w)" strokeWidth=".85" opacity=".72"/>)}</svg>}
function Home({d,rows,go}:{d:Overview;rows:Row[];go:(i:number)=>void}){
 const m=d.metrics
 const failures=Object.entries(d.counts).filter(([k])=>k!=='none').sort((a,b)=>b[1]-a[1]).map(([k,n])=>({name:pretty(k),n}))
 const [size,S]=state(6)
 const trend=rows.flatMap((_,i)=>i%size?[]:[{id:i+1,score:rows.slice(i,i+size).reduce((t,r)=>t+Object.values(r.scores).reduce((a,b)=>a+b)/4,0)/size,flags:rows.slice(i,i+size).filter(r=>r.check.hallucination).length}])
 return <><div className="hero panel"><Wave/><div className="relative"><div className="eyebrow"><i/> Evaluation complete</div><h2>ShopEase support agent</h2><p>{m.n} synthetic conversations · {d.nodes.length} pipeline stages</p><button className="primary" onClick={()=>go(1)}>Explore conversations <ArrowRight/></button></div></div>
 <div className="stats">{[CircleCheck,ScanEye,Timer,Coins].map((Icon,i)=><div className="panel" key={i}><div className="flex items-center gap-2"><Icon style={{color:colors[[5,3,0,1][i]]}}/>{['Pass rate','Hallucination rate','P95 latency','Est. cost / 100'][i]}</div><strong>{i===3?'$':''}<Count v={[m.rate,m.hall,m.p95,m.cost][i]}/>{['%','%',' ms',''][i]}</strong><small>{[m.passed+' passed review',rows.filter(r=>r.check.hallucination).length+' flagged replies','End-to-end analysis','Model usage · USD'][i]}</small></div>)}</div>
 <div className="charts"><div className="panel"><div className="row"><h2>Evaluation quality</h2><select aria-label="Group size" value={size} onChange={e=>S(+e.target.value)}>{[4,6,7].map(n=><option key={n} value={n}>{n} per batch</option>)}</select></div>
 <p className="legend"><i/>Mean rubric score · by conversation batch</p>
 <div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}><AreaChart data={trend} margin={{left:-29,right:11,top:10}}><defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#9372fa" stopOpacity=".44"/><stop offset="1" stopColor="#9372fa" stopOpacity="0"/></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="4 4"/><XAxis dataKey="id" tickLine={false} axisLine={false} tickMargin={10}/><YAxis domain={[1,5]} tickLine={false} axisLine={false}/><Tooltip contentStyle={{background:'var(--panel)',border:'1px solid var(--line)',borderRadius:10}} formatter={v=>Number(v).toFixed(2)}/><Area dataKey="score" type="monotone" stroke="#ab91ff" strokeWidth={2.5} fill="url(#shade)" dot={{r:2,fill:'#bdaaff'}}/></AreaChart></ResponsiveContainer></div></div>
 <div className="panel"><h2>Failure breakdown</h2><p>Predicted root causes</p><div className="breakdown"><div className="donut"><PieChart width={150} height={150}><Pie data={failures} dataKey="n" stroke="none" paddingAngle={3} cornerRadius={4} innerRadius={55} outerRadius={71}>{failures.map((f,i)=><Cell key={f.name} fill={colors[i]}/>)}</Pie></PieChart><div><b>{failures.reduce((a,b)=>a+b.n,0)}</b><small>Failures</small></div></div>
 <div className="flex-1">{failures.map((f,i)=><div className="key" key={i}><i style={{background:colors[i]}}/>{f.name}<b>{f.n}</b></div>)}</div></div></div></div>
 <div className="panel"><div className="row"><h2>Recent evaluations</h2><button onClick={()=>go(1)}>View all <ArrowUpRight/></button></div><Conversations rows={rows.slice(-5).reverse()} compact/></div></>
}
function Detail({r}:{r:Row}){
 const [step,S]=state(2)
 return <><p>{r.intent} · {r.severity} · {pretty(r.failure)}</p><div className="box"><b>Customer</b><p>{r.question}</p></div>
 {step>0&&<div className="box"><b>Agent</b><p>{r.claims.map((c,i)=><span className={c.verdict==='supported'?'':'flag'} key={i}>{c.span} </span>)}</p></div>}
 <button onClick={()=>S((step+1)%3)}>{['Reveal reply','Show evaluation','Replay conversation'][step]} <ArrowRight/></button>
 {step===2&&<><h3>Judge rationale</h3><p>{r.rationale}</p><p>{r.summary}</p>{Object.entries(r.scores).map(([k,v])=><div className="row" key={k}>{pretty(k)}<b>{v} / 5</b></div>)}<h3>Policy evidence</h3>{r.claims.map((c,i)=><div key={i} className="box"><b>{c.source}.md · {c.verdict}</b><p>{c.evidence}</p></div>)}</>}</>
}
function Conversations({rows,compact=false}:{rows:Row[];compact?:boolean}){
 const [filters,F]=state<Record<string,string>>({}),[r,R]=state<Row>()
 const data=rows.filter(r=>Object.entries(filters).every(([k,v])=>!v||r[k as keyof Row]===v))
 return <div className={compact?'':'panel'}>{!compact&&<div className="flex flex-wrap gap-2 mb-4">{(['failure','severity','sentiment','intent'] as const).map(k=><select key={k} aria-label={k} value={filters[k]||''} onChange={e=>F({...filters,[k]:e.target.value})}><option value="">All · {pretty(k)}</option>{[...new Set(rows.map(r=>r[k]))].map(v=><option key={v} value={v}>{pretty(v)}</option>)}</select>)}<button onClick={()=>F({})}>Reset</button></div>}
 <div className="overflow-auto"><table><thead><tr>{['Trace ID','Customer question','Intent','Root cause','Severity',''].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{data.map(r=><tr key={r.id} onClick={()=>R(r)}><td><button>{r.id}</button></td><td className="truncate max-w-64">{r.question}</td><td>{r.intent}</td><td>{pretty(r.failure)}</td><td><span className={'tag '+r.severity}>{r.severity}</span></td><td><ChevronRight/></td></tr>)}</tbody></table></div>
 {!data.length&&<p>No matches. Reset the filters to see all conversations.</p>}{r&&<Modal drawer title={r.id} close={()=>R(undefined)}><Detail r={r}/></Modal>}</div>
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={qc}><App/></QueryClientProvider>)
