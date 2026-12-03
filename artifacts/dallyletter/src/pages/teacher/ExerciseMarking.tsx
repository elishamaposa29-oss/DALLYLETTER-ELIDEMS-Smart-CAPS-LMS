import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, AlertTriangle, CheckCircle2, Clock3, RotateCcw, XCircle, Maximize2 } from "lucide-react";
import { useRoute } from "wouter";
import { getApiUrl } from "@workspace/api-client-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AuthenticatedMedia } from "@/components/AuthenticatedMedia";
import { sanitizeRichText } from "@/components/RichTextEditor";
import UserProfileLink from "@/components/UserProfileLink";

function DrawAnswer({ data, markingData, teacherDrawing }: { data: unknown; markingData?: Record<string,unknown>|null; teacherDrawing?: any }) {
  const source = data as { teacherDrawing?: any; learnerDrawing?: any; strokes?: { x:number;y:number;px:number;py:number;color?:string;width?:number;tool?:string;opacity?:number }[]; paintStrokes?: { x:number;y:number;px:number;py:number;color?:string;width?:number;opacity?:number }[]; labels?: { text:string;x:number;y:number;anchorX?:number;anchorY?:number;color?:string;opacity?:number }[]; pointers?: { x:number;y:number;length?:number;thickness?:number;opacity?:number;color?:string;angle?:number }[] };
  const d = source.learnerDrawing ?? source;
  const teacher = teacherDrawing ?? source.teacherDrawing as any;
  const learnerPaint = [...(d?.paintStrokes ?? [])];
  const learnerStrokes = [...(d?.strokes ?? [])];
  const teacherPaint = [...(teacher?.paintStrokes ?? [])];
  const teacherStrokes = [...(teacher?.strokes ?? [])];
  const combinedPointers = [...(d?.pointers ?? []), ...(teacher?.pointers ?? [])];
  const combinedLabels = [...(d?.labels ?? []), ...(teacher?.labels ?? [])];
  return <canvas width={1200} height={700} className="w-full max-h-[520px] rounded border bg-white" ref={canvas => {
    if (!canvas) return; const ctx=canvas.getContext("2d"); if (!ctx) return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const s of learnerPaint) { ctx.save();ctx.lineCap="round";ctx.globalAlpha=Number(s.opacity??.28);ctx.lineWidth=Number(s.width??10);ctx.strokeStyle=s.color??"#f59e0b";ctx.beginPath();ctx.moveTo(s.px,s.py);ctx.lineTo(s.x,s.y);ctx.stroke();ctx.restore(); }
    for (const s of learnerStrokes) { ctx.save();ctx.lineCap="round";ctx.lineWidth=Number(s.width??2);ctx.globalAlpha=Number(s.opacity??1);ctx.strokeStyle=s.color??"#111827";ctx.globalCompositeOperation=s.tool==="eraser"?"destination-out":"source-over";ctx.beginPath();ctx.moveTo(s.px,s.py);ctx.lineTo(s.x,s.y);ctx.stroke();ctx.restore(); }
    for (const s of teacherPaint) { ctx.save();ctx.lineCap="round";ctx.globalAlpha=Number(s.opacity??.4);ctx.lineWidth=Number(s.width??10);ctx.strokeStyle=s.color??"#64748b";ctx.beginPath();ctx.moveTo(s.px,s.py);ctx.lineTo(s.x,s.y);ctx.stroke();ctx.restore(); }
    for (const s of teacherStrokes) { ctx.save();ctx.lineCap="round";ctx.lineWidth=Number(s.width??2);ctx.globalAlpha=Number(s.opacity??.7);ctx.strokeStyle=s.color??"#64748b";ctx.beginPath();ctx.moveTo(s.px,s.py);ctx.lineTo(s.x,s.y);ctx.stroke();ctx.restore(); }
    for (const p of combinedPointers) { const x=Number(p.x),y=Number(p.y),len=Number(p.length??90),ang=Number(p.angle??0),ex=x+Math.cos(ang)*len,ey=y+Math.sin(ang)*len;ctx.save();ctx.globalAlpha=Number(p.opacity??.8);ctx.strokeStyle=p.color??"#111827";ctx.fillStyle=p.color??"#111827";ctx.lineWidth=Number(p.thickness??3);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();const ah=Math.max(7,Number(p.thickness??3)*3);ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex-Math.cos(ang-.55)*ah,ey-Math.sin(ang-.55)*ah);ctx.lineTo(ex-Math.cos(ang+.55)*ah,ey-Math.sin(ang+.55)*ah);ctx.closePath();ctx.fill();ctx.restore(); }
        ctx.font="16px sans-serif"; for (const label of combinedLabels) { ctx.save();ctx.globalAlpha=Number(label.opacity??1);ctx.fillStyle=label.color??"#111827";if(label.anchorX!=null&&label.anchorY!=null){ctx.beginPath();ctx.moveTo(label.anchorX,label.anchorY);ctx.lineTo(label.x-4,label.y-4);ctx.strokeStyle=label.color??"#111827";ctx.stroke();}ctx.fillText(label.text,label.x,label.y);ctx.restore(); }
  }} />;
}


function FloatingTicks({ data, onChange }: { data: Record<string, unknown> | null | undefined; onChange: (data: Record<string, unknown>) => void }) {
  const ticks = (data?.ticks ?? []) as Array<{ x: number; y: number; size?: number; color?: string; opacity?: number; mark?: number | string }>;

  return (
    <>
      {ticks.map((tick, index) => {
        const left = Math.max(0, Math.min(96, (tick.x / 1200) * 100));
        const top = Math.max(0, Math.min(94, (tick.y / 700) * 100));
        return (
          <div
            key={index}
            className="pointer-events-auto absolute z-20 touch-none cursor-grab select-none font-black"
            style={{
              left: left + "%",
              top: top + "%",
              fontSize: Math.max(18, Number(tick.size ?? 28)),
              color: tick.color ?? "#16a34a",
              opacity: Number(tick.opacity ?? 0.9),
            }}
            onPointerDown={(event) => {
              const parent = event.currentTarget.parentElement?.getBoundingClientRect();
              if (!parent) return;
              const startX = event.clientX;
              const startY = event.clientY;
              const originX = tick.x;
              const originY = tick.y;
              const move = (moveEvent: PointerEvent) => {
                onChange({
                  ...data,
                  ticks: ticks.map((item, itemIndex) =>
                    itemIndex === index
                      ? {
                          ...item,
                          x: Math.max(0, Math.min(1140, originX + ((moveEvent.clientX - startX) / parent.width) * 1200)),
                          y: Math.max(0, Math.min(660, originY + ((moveEvent.clientY - startY) / parent.height) * 700)),
                        }
                      : item,
                  ),
                });
              };
              const up = () => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
            }}
          >
            <span aria-hidden="true">✓</span><input aria-label={`Marks for green tick ${index+1}`} type="number" min="0" step="0.01" value={String(tick.mark??1)} onPointerDown={event=>event.stopPropagation()} onChange={event=>{const raw=event.target.value;const mark=Number(raw);if(raw===""||Number.isFinite(mark)&&mark>=0&&mark<=10000)onChange({...data,ticks:ticks.map((item,itemIndex)=>itemIndex===index?{...item,mark:raw}:item)});}} className="ml-1 w-12 rounded border border-emerald-300 bg-white/95 px-1 py-0.5 text-xs font-semibold text-slate-900" />
          </div>
        );
      })}
    </>
  );
}

function distanceToMarkSegment(point:{x:number;y:number},item:Record<string,unknown>){const x1=Number(item.px??item.x??0),y1=Number(item.py??item.y??0),x2=Number(item.x??x1),y2=Number(item.y??y1),dx=x2-x1,dy=y2-y1,len=dx*dx+dy*dy,t=len===0?0:Math.max(0,Math.min(1,((point.x-x1)*dx+(point.y-y1)*dy)/len));return Math.hypot(point.x-(x1+t*dx),point.y-(y1+t*dy));}

function ReturnedMarkingAnnotations({ data }: { data: Record<string, unknown> | null | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const d = data ?? {};
    for (const s of (d.mediaStrokes ?? []) as Array<Record<string, unknown>>) {
      ctx.save(); ctx.strokeStyle = String(s.color ?? "#dc2626"); ctx.lineWidth = Number(s.width ?? 4); ctx.globalAlpha = Number(s.opacity ?? .95); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(Number(s.px ?? s.x), Number(s.py ?? s.y)); ctx.lineTo(Number(s.x), Number(s.y)); ctx.stroke(); ctx.restore();
    }
    for (const p of (d.pointers ?? []) as Array<Record<string, unknown>>) {
      const x=Number(p.x??0), y=Number(p.y??0), a=Number(p.angle??0), len=Number(p.length??90), ex=x+Math.cos(a)*len, ey=y+Math.sin(a)*len;
      ctx.save(); ctx.strokeStyle=String(p.color??"#dc2626"); ctx.fillStyle=ctx.strokeStyle; ctx.globalAlpha=Number(p.opacity??.95); ctx.lineWidth=Number(p.thickness??3); ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ex,ey); ctx.lineTo(ex-Math.cos(a-.55)*12,ey-Math.sin(a-.55)*12); ctx.lineTo(ex-Math.cos(a+.55)*12,ey-Math.sin(a+.55)*12); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    for (const label of (d.labels ?? []) as Array<Record<string, unknown>>) { ctx.save(); ctx.fillStyle=String(label.color??"#dc2626"); ctx.globalAlpha=Number(label.opacity??1); ctx.font="bold "+Number(label.fontSize??18)+"px sans-serif"; ctx.fillText(String(label.text??""),Number(label.x??0),Number(label.y??0)); ctx.restore(); }
    for (const tick of (d.ticks ?? []) as Array<Record<string, unknown>>) { ctx.save(); ctx.fillStyle=String(tick.color??"#16a34a"); ctx.globalAlpha=Number(tick.opacity??.95); ctx.font="bold "+Math.max(22,Number(tick.size??28))+"px sans-serif"; ctx.fillText("✓",Number(tick.x??0),Number(tick.y??0));ctx.font="bold 13px sans-serif";ctx.fillText(String(Number(tick.mark??1)),Number(tick.x??0)+28,Number(tick.y??0)); ctx.restore(); }
  }, [data]);
  return <canvas ref={ref} width={1200} height={700} className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Teacher marking annotations" />;
}

function MediaMarkOverlay({ data, onChange }: { data: Record<string, unknown> | null | undefined; onChange: (data: Record<string, unknown>) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const activePointerId = useRef<string | null>(null);
  const pointerOrigin = useRef<{x:number;y:number}|null>(null);
  const [tool, setTool] = useState<"pen" | "tick" | "eraser" | "pointer" | "text" | "pan">("pen");
  const [active, setActive] = useState(false);
  const [color, setColor] = useState("#dc2626");
  const [width, setWidth] = useState(4);
  const [label, setLabel] = useState("");
  const [eraseTarget, setEraseTarget] = useState<"all" | "pen" | "ticks" | "pointers" | "labels">("all");
  const [zoom, setZoom] = useState(1);
  const [magnifierOpen, setMagnifierOpen] = useState(false);
  const actionZoomLimit = tool === "pointer" ? 6 : tool === "text" ? 4 : 8;
  const [toolbarPosition,setToolbarPosition]=useState({x:12,y:12});
  const [toolbarOpen,setToolbarOpen]=useState(true);
  const [fallbackFullscreen,setFallbackFullscreen]=useState(false);
  const toolbarDrag=useRef<{x:number;y:number;left:number;top:number}|null>(null);
  const panStart=useRef<{x:number;y:number;left:number;top:number}|null>(null);
  const [undoStack, setUndoStack] = useState<Record<string, unknown>[]>([]);
  const [redoStack, setRedoStack] = useState<Record<string, unknown>[]>([]);
  const snapshot = (value: Record<string, unknown> | null | undefined) => structuredClone(value ?? {});
  const rememberChange = () => {
    setUndoStack(stack => [...stack.slice(-49), snapshot(data)]);
    setRedoStack([]);
  };
  const undo = () => {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack(stack => [...stack.slice(-49), snapshot(data)]);
    setUndoStack(stack => stack.slice(0, -1));
    onChange(snapshot(previous));
  };
  const redo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack(stack => [...stack.slice(-49), snapshot(data)]);
    setRedoStack(stack => stack.slice(0, -1));
    onChange(snapshot(next));
  };
  const setZoomLevel = (requested: number) => { const surface=canvasRef.current?.closest("[data-marking-surface]") as HTMLElement|null; const next=Math.max(1,Math.min(actionZoomLimit,Math.round(requested*100)/100)); if(surface){surface.style.setProperty("zoom",String(next));surface.style.setProperty("overflow","auto");} setZoom(next); };
  const adjustZoom = (delta: number) => setZoomLevel(zoom + delta);
  useEffect(()=>{if(zoom>actionZoomLimit)setZoomLevel(actionZoomLimit);},[actionZoomLimit]);
  useEffect(()=>{const surface=canvasRef.current?.closest("[data-marking-surface]") as HTMLElement|null;if(!surface)return;const onFullscreen=()=>{if(document.fullscreenElement===surface){surface.style.setProperty("width","100vw");surface.style.setProperty("height","100dvh");surface.style.setProperty("max-width","none");surface.style.setProperty("max-height","none");surface.style.setProperty("overflow","auto");surface.style.setProperty("padding","12px");surface.style.setProperty("background","#fff");surface.style.setProperty("border-radius","0");surface.style.setProperty("display","flex");surface.style.setProperty("flex-direction","column");surface.style.setProperty("justify-content","center");surface.style.setProperty("align-items","center");surface.style.setProperty("overscroll-behavior","contain");}else{["width","height","max-width","max-height","overflow","padding","background","border-radius","display","flex-direction","justify-content","align-items","overscroll-behavior","zoom"].forEach(key=>surface.style.removeProperty(key));setZoom(1);}};document.addEventListener("fullscreenchange",onFullscreen);return()=>document.removeEventListener("fullscreenchange",onFullscreen);},[]);
  const redraw = () => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const strokes = (data?.mediaStrokes ?? []) as Array<Record<string, unknown>>;
    for (const s of strokes) { ctx.save(); ctx.strokeStyle=String(s.color??"#dc2626"); ctx.lineWidth=Number(s.width??4); ctx.globalAlpha=Number(s.opacity??.95); ctx.lineCap="round"; ctx.lineJoin="round"; ctx.beginPath(); ctx.moveTo(Number(s.px??s.x),Number(s.py??s.y)); ctx.lineTo(Number(s.x),Number(s.y)); ctx.stroke(); ctx.restore(); }
    const pointers = (data?.pointers ?? []) as Array<Record<string, unknown>>;
    for (const p of pointers) { const x=Number(p.x??0),y=Number(p.y??0),angle=Number(p.angle??0),length=Number(p.length??90),ex=x+Math.cos(angle)*length,ey=y+Math.sin(angle)*length; ctx.save();ctx.strokeStyle=String(p.color??"#dc2626");ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=Number(p.thickness??3);ctx.globalAlpha=Number(p.opacity??.95);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex-Math.cos(angle-.55)*12,ey-Math.sin(angle-.55)*12);ctx.lineTo(ex-Math.cos(angle+.55)*12,ey-Math.sin(angle+.55)*12);ctx.closePath();ctx.fill();ctx.restore(); }
    const labels = (data?.labels ?? []) as Array<Record<string, unknown>>;
    for (const item of labels) { ctx.save();ctx.fillStyle=String(item.color??"#dc2626");ctx.globalAlpha=Number(item.opacity??1);ctx.font=`bold ${Number(item.fontSize??18)}px sans-serif`;ctx.fillText(String(item.text??""),Number(item.x??0),Number(item.y??0));ctx.restore(); }
  };
  useEffect(()=>redraw(),[data]);
  const point=(e:{clientX:number;clientY:number})=>{const c=canvasRef.current;if(!c)return null;const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*(1200/r.width),y:(e.clientY-r.top)*(700/r.height)};};
  const down=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    const p=point(e);if(!p)return;
    if(tool==="pan"){const surface=canvasRef.current?.closest("[data-marking-surface]") as HTMLElement|null;if(surface){panStart.current={x:e.clientX,y:e.clientY,left:surface.scrollLeft,top:surface.scrollTop};drawing.current=true;e.currentTarget.setPointerCapture(e.pointerId);}return;}
    if(tool==="text"){if(label.trim()){rememberChange();onChange({...data,labels:[...((data?.labels??[]) as Array<Record<string,unknown>>),{text:label.trim(),x:p.x,y:p.y,color,fontSize:Math.max(14,width*4),opacity:1}]});}return;}
    drawing.current=true;last.current=p;e.currentTarget.setPointerCapture(e.pointerId);
    if(tool==="pen"||tool==="eraser"||tool==="pointer") rememberChange();
    if(tool==="tick"){rememberChange();const ticks=(data?.ticks??[]) as Array<Record<string,unknown>>;onChange({...data,ticks:[...ticks,{x:p.x,y:p.y,size:Math.max(22,width*8),color:"#16a34a",opacity:.95,mark:1}]});drawing.current=false;return;}
    if(tool==="pointer"){const id=crypto.randomUUID();activePointerId.current=id;pointerOrigin.current=p;const pointers=(data?.pointers??[]) as Array<Record<string,unknown>>;onChange({...data,pointers:[...pointers,{id,x:p.x,y:p.y,length:90,thickness:Math.max(2,width),opacity:1,color,angle:0}]});}
  };
  const move=(e:React.PointerEvent<HTMLCanvasElement>)=>{
    if(tool==="pan"&&drawing.current&&panStart.current){const surface=canvasRef.current?.closest("[data-marking-surface]") as HTMLElement|null;if(surface){surface.scrollLeft=panStart.current.left-(e.clientX-panStart.current.x);surface.scrollTop=panStart.current.top-(e.clientY-panStart.current.y);}return;}
    if(!drawing.current||!last.current)return;
    const native=e.nativeEvent;
    const coalesced=typeof native.getCoalescedEvents==="function"?native.getCoalescedEvents():[];
    const samples=coalesced.length?coalesced:[native];
    const positions=samples.map(sample=>point({clientX:sample.clientX,clientY:sample.clientY})).filter((value):value is {x:number;y:number}=>Boolean(value));
    if(!positions.length)return;
    if(tool==="eraser"){const radius=Math.max(16,width*4);let strokes=(data?.mediaStrokes??[]) as Array<Record<string,unknown>>;let ticks=(data?.ticks??[]) as Array<Record<string,unknown>>;let pointers=(data?.pointers??[]) as Array<Record<string,unknown>>;let labels=(data?.labels??[]) as Array<Record<string,unknown>>;for(const p of positions){const near=(item:Record<string,unknown>)=>distanceToMarkSegment(p,item)<radius;if(eraseTarget==="all"||eraseTarget==="pen")strokes=strokes.filter(item=>!near(item));if(eraseTarget==="all"||eraseTarget==="ticks")ticks=ticks.filter(item=>!near(item));if(eraseTarget==="all"||eraseTarget==="pointers")pointers=pointers.filter(item=>!near(item));if(eraseTarget==="all"||eraseTarget==="labels")labels=labels.filter(item=>!near(item));}onChange({...data,...(eraseTarget==="all"||eraseTarget==="pen"?{mediaStrokes:strokes}:{}),...(eraseTarget==="all"||eraseTarget==="ticks"?{ticks}:{}),...(eraseTarget==="all"||eraseTarget==="pointers"?{pointers}:{}),...(eraseTarget==="all"||eraseTarget==="labels"?{labels}:{})});last.current=positions[positions.length-1];return;}
    if(tool==="pointer"){const id=activePointerId.current;const origin=pointerOrigin.current??positions[0];const p=positions[positions.length-1];if(id){const dx=p.x-origin.x,dy=p.y-origin.y;const pointers=(data?.pointers??[]) as Array<Record<string,unknown>>;onChange({...data,pointers:pointers.map(item=>item.id===id?{...item,x:origin.x,y:origin.y,length:Math.max(12,Math.hypot(dx,dy)),angle:Math.atan2(dy,dx)}:item)});}last.current=p;return;}
    if(tool!=="pen")return;
    const strokes=(data?.mediaStrokes??[]) as Array<Record<string,unknown>>;let previous=last.current;const additions:Array<Record<string,unknown>>=[];
    for(const target of positions){const start=previous;const distance=Math.hypot(target.x-start.x,target.y-start.y);const steps=Math.max(1,Math.min(96,Math.ceil(distance/2)));for(let step=1;step<=steps;step++){const from={x:start.x+(target.x-start.x)*(step-1)/steps,y:start.y+(target.y-start.y)*(step-1)/steps};const to={x:start.x+(target.x-start.x)*step/steps,y:start.y+(target.y-start.y)*step/steps};additions.push({px:from.x,py:from.y,x:to.x,y:to.y,color,width,opacity:.98});}previous=target;}
    if(additions.length)onChange({...data,mediaStrokes:[...strokes,...additions]});last.current=previous;
  };
  const openFullscreen=async(e:React.MouseEvent<HTMLButtonElement>)=>{const surface=e.currentTarget.closest("[data-marking-surface]") as HTMLElement|null;if(!surface)return;try{if(document.fullscreenElement===surface){await document.exitFullscreen();return;}if(fallbackFullscreen){["position","inset","z-index","width","height","max-width","max-height","overflow","padding","background","border-radius"].forEach(key=>surface.style.removeProperty(key));setFallbackFullscreen(false);return;}if(typeof surface.requestFullscreen==="function"){await surface.requestFullscreen();surface.scrollTo({top:Math.max(0,(surface.scrollHeight-surface.clientHeight)/2),left:Math.max(0,(surface.scrollWidth-surface.clientWidth)/2),behavior:"auto"});}else{surface.style.setProperty("position","fixed");surface.style.setProperty("inset","0");surface.style.setProperty("z-index","99999");surface.style.setProperty("width","100vw");surface.style.setProperty("height","100dvh");surface.style.setProperty("max-width","none");surface.style.setProperty("max-height","none");surface.style.setProperty("overflow","auto");surface.style.setProperty("padding","12px");surface.style.setProperty("background","#fff");surface.style.setProperty("border-radius","0");setFallbackFullscreen(true);}}catch{surface.style.setProperty("position","fixed");surface.style.setProperty("inset","0");surface.style.setProperty("z-index","99999");surface.style.setProperty("width","100vw");surface.style.setProperty("height","100dvh");surface.style.setProperty("overflow","auto");surface.style.setProperty("padding","12px");surface.style.setProperty("background","#fff");setFallbackFullscreen(true);}};
  const startToolbarDrag=(event:React.PointerEvent<HTMLDivElement>)=>{if((event.target as HTMLElement).closest("button,input,select"))return;toolbarDrag.current={x:event.clientX,y:event.clientY,left:toolbarPosition.x,top:toolbarPosition.y};event.currentTarget.setPointerCapture(event.pointerId);};
  const moveToolbar=(event:React.PointerEvent<HTMLDivElement>)=>{const start=toolbarDrag.current;if(!start)return;const panel=event.currentTarget.parentElement?.getBoundingClientRect();const surface=canvasRef.current?.closest("[data-marking-surface]") as HTMLElement|null;const bounds=surface?.getBoundingClientRect();const maxLeft=Math.max(4,(bounds?.width??window.innerWidth)-(panel?.width??180)-4);const maxTop=Math.max(4,(bounds?.height??window.innerHeight)-(panel?.height??64)-44-4);setToolbarPosition({x:Math.max(4,Math.min(maxLeft,start.left+event.clientX-start.x)),y:Math.max(4,Math.min(maxTop,start.top+event.clientY-start.y))});};
  const stopToolbarDrag=()=>{toolbarDrag.current=null;};
  return <div className="absolute inset-0 z-20 pointer-events-none">
    <button type="button" className="pointer-events-auto absolute right-3 top-3 z-[10000] grid h-10 w-10 place-items-center rounded-full border border-slate-300 bg-white text-[#0A1931] shadow-lg transition hover:scale-105 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]" style={{right:12,top:12}} aria-label="Expand drawing surface to fullscreen" title="Expand drawing surface to fullscreen" onClick={openFullscreen}><Maximize2 className="h-5 w-5" /></button>
    <button type="button" className="pointer-events-auto absolute z-[9999] grid h-9 w-9 place-items-center rounded-full border border-white/30 bg-[#0A1931]/95 text-white shadow-lg backdrop-blur-md" style={{left:toolbarPosition.x,top:toolbarPosition.y}} aria-label={toolbarOpen?"Collapse drawing tools":"Expand drawing tools"} aria-expanded={toolbarOpen} title="Drawing tools" onClick={()=>setToolbarOpen(open=>!open)}><span aria-hidden="true">{toolbarOpen?"×":"✎"}</span></button>
    {toolbarOpen && <div className="pointer-events-auto absolute z-[9999] flex w-[min(96%,64rem)] max-w-5xl flex-wrap items-center justify-center gap-1 rounded-xl border border-white/30 bg-[#0A1931]/95 p-2 shadow-2xl backdrop-blur-md" style={{left:toolbarPosition.x,top:toolbarPosition.y+44}}>
      <div className="flex w-full cursor-move items-center justify-between rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-white/80" onPointerDown={startToolbarDrag} onPointerMove={moveToolbar} onPointerUp={stopToolbarDrag} onPointerCancel={stopToolbarDrag}><span>ELIDEMS marking tools</span><span>Drag to move</span></div>
      {(["pan","pen","tick","eraser","pointer","text"] as const).map(item=><Button key={item} type="button" size="icon" variant={tool===item?"default":"ghost"} className="h-8 w-8 text-white" aria-label={item==="pan"?"Pan drawing":item==="tick"?"Place tick":item==="eraser"?"Erase marks":item==="pointer"?"Add directional pointer":item==="text"?"Add correction label":"Draw correction"} title={item} onClick={()=>{setTool(item);setActive(true)}}>{item==="pan"?"✋":item==="pen"?"✎":item==="tick"?"✓":item==="eraser"?"⌫":item==="pointer"?"➤":"T"}</Button>)}
      <input aria-label="Correction ink colour" type="color" value={color} onChange={e=>setColor(e.target.value)} className="h-7 w-8" />
      <input aria-label="Correction ink size" type="range" min="1" max="12" value={width} onChange={e=>setWidth(Number(e.target.value))} className="w-14" />{tool==="eraser"&&<select aria-label="Choose marks to erase" value={eraseTarget} onChange={e=>setEraseTarget(e.target.value as typeof eraseTarget)} className="h-8 max-w-28 rounded border bg-white/95 px-1 text-xs text-slate-900"><option value="all">Erase all</option><option value="pen">Pen only</option><option value="ticks">Ticks only</option><option value="pointers">Pointers only</option><option value="labels">Labels only</option></select>}
      {tool==="text"&&<input aria-label="Correction label text" value={label} onChange={e=>setLabel(e.target.value)} placeholder="Correction note" className="h-8 w-28 rounded border bg-white px-2 text-xs text-black" />}
      <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" aria-label="Undo correction" title="Undo correction" disabled={!undoStack.length} onClick={undo}>↶ Undo</Button><Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" aria-label="Redo correction" title="Redo correction" disabled={!redoStack.length} onClick={redo}>↷ Redo</Button><button type="button" title="Magnifier controls" aria-label="Open magnifier controls" onClick={()=>setMagnifierOpen(open=>!open)} className="grid h-11 w-11 place-items-center rounded-full border border-white/45 bg-white/10 p-0 text-lg font-semibold text-white shadow-sm transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white" aria-expanded={magnifierOpen}><span aria-hidden="true">⌕</span></button>{magnifierOpen&&<div className="flex items-center gap-2 rounded-full border border-white/40 bg-[#0A1931]/90 px-2 py-1 shadow-lg"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/40 bg-white/15 text-xs font-bold tabular-nums text-white">{zoom.toFixed(1)}×</span><input aria-label="Marking magnification" type="range" min="1" max={actionZoomLimit} step="0.1" value={Math.min(zoom,actionZoomLimit)} onChange={e=>setZoomLevel(Number(e.target.value))} className="w-24"/><Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" onClick={()=>setZoomLevel(1)}>1×</Button></div>}<Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" aria-label="Zoom out" onClick={()=>adjustZoom(-0.25)}>−</Button><span className="self-center px-1 text-xs text-white">{Math.round(zoom*100)}%</span><Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" aria-label="Zoom in" onClick={()=>adjustZoom(0.25)}>+</Button><Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-white" onClick={openFullscreen} aria-label="Expand drawing to fullscreen" title="Expand drawing to fullscreen"><Maximize2 className="mr-1 h-4 w-4"/>Full screen</Button>{(tool==="text"||tool==="tick"||tool==="pointer")&&<Button type="button" size="sm" variant="secondary" className="h-8 px-2" onClick={()=>{setTool("pen");setActive(true);}}>Stop {tool==="text"?"labelling":tool==="tick"?"ticks":"pointing"}</Button>}
      <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-white" aria-label="Stop marking" title="Stop marking" onClick={()=>{drawing.current=false;last.current=null;activePointerId.current=null;pointerOrigin.current=null;setActive(false);setTool("pen");}}>✕</Button>
    </div>}
    <canvas ref={canvasRef} width={1200} height={700} className={active ? "pointer-events-auto absolute inset-0 h-full w-full touch-none" : "pointer-events-none absolute inset-0 h-full w-full"} onPointerDown={down} onPointerMove={move} onPointerUp={()=>{drawing.current=false;last.current=null;activePointerId.current=null;pointerOrigin.current=null;panStart.current=null}} onPointerCancel={()=>{drawing.current=false;last.current=null;activePointerId.current=null;pointerOrigin.current=null;panStart.current=null}} />
  </div>;
}

function AuthenticatedAttachment({ url }: { url: string }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    // Open the tab synchronously from the click; browsers often block window.open after fetch awaits.
    const tab = window.open("about:blank", "_blank");
    if (!tab) { window.alert("Your browser blocked the preview tab. Allow pop-ups for Dallyletter and try again."); return; }
    tab.opener = null;
    tab.document.title = "Opening Dallyletter attachment…";
    tab.document.body.textContent = "Loading your attachment…";
    setBusy(true);
    try {
      const token = localStorage.getItem("dallyletter_token");
      const r = await fetch(getApiUrl(url), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!r.ok) throw new Error("Attachment could not be opened.");
      const blob = await r.blob();
      const objectUrl = URL.createObjectURL(blob);
      tab.location.href = objectUrl;
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60_000);
    } catch (error) {
      tab.close();
      window.alert(error instanceof Error ? error.message : "Attachment could not be opened.");
    } finally {
      setBusy(false);
    }
  };
  return <Button type="button" size="sm" variant="link" className="h-auto p-0" onClick={open} disabled={busy}>{busy ? "Opening…" : "Open attachment"}</Button>;
}

interface Submission {
  id: number;
  learnerId: number;
  learnerName?: string | null;
  learnerRole?: string | null;
  learnerAvatarUrl?: string | null;
  attemptNumber: number;
  totalScore: string;
  percentage: string | null;
  status: string;
}

interface Answer {
  id: number;
  questionId: number;
  textAnswer: string | null;
  selectedValue: string | null;
  drawData: unknown;
  awardedMarks: string;
  correctionNotes: string | null;
  mediaReference: string | null;
  markingData?: Record<string,unknown> | null;
  markedAt?: string | null;
}

interface Question {
  id: number;
  prompt: string;
  type: string;
  marksAllocated: string;
  position: number;
  config?: Record<string, unknown> | null;
}
interface PollOption { id:number; questionId:number; label:string; value:string; isCorrect?:boolean; }

interface Exercise {
  id: number;
  title: string;
  totalMarks: string;
}

const statusMeta: Record<string, { label: string; className: string; icon: typeof Clock3 }> = {
  submitted: { label: "Awaiting teacher", className: "bg-amber-500/10 text-amber-700 border-amber-500/20", icon: Clock3 },
  ai_partial: { label: "Partially marked", className: "bg-orange-500/10 text-orange-700 border-orange-500/20", icon: AlertTriangle },
  ai_marked_pending_return: { label: "Awaiting teacher", className: "bg-blue-500/10 text-blue-700 border-blue-500/20", icon: Sparkles },
  marked: { label: "Returned", className: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20", icon: CheckCircle2 },
};

function FloatingMark({ value, max, onChange }: { value: string; max?: string; onChange: (value: string) => void }) {
  const [pos, setPos] = useState({ x: 12, y: 12 });
  const dragging = useRef(false);
  const startPoint = useRef({ x: 0, y: 0, px: 12, py: 12 });

  return (
    <div
      className="absolute z-10 touch-none"
      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      onPointerDown={(event) => {
        dragging.current = true;
        startPoint.current = { x: event.clientX, y: event.clientY, px: pos.x, py: pos.y };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!dragging.current) return;
        const parent = event.currentTarget.parentElement?.getBoundingClientRect();
        if (!parent) return;
        setPos({
          x: Math.max(0, Math.min(90, startPoint.current.px + ((event.clientX - startPoint.current.x) / parent.width) * 100)),
          y: Math.max(0, Math.min(90, startPoint.current.py + ((event.clientY - startPoint.current.y) / parent.height) * 100)),
        });
      }}
      onPointerUp={() => { dragging.current = false; }}
    >
      <div className="flex items-center gap-1 rounded-full border-2 border-amber-400 bg-amber-50/95 p-1 shadow-lg backdrop-blur">
        <span className="cursor-grab px-1 text-[10px] text-amber-700">⋮⋮</span>
        <Input
          type="number"
          min="0"
          max={max}
          step="0.01"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-20 border-0 bg-transparent text-center font-bold focus-visible:ring-0"
          aria-label="Floating mark"
        />
      </div>
    </div>
  );
}

function SubmissionStatus({ status }: { status: string }) {
  const meta = statusMeta[status] ?? { label: status, className: "bg-muted text-muted-foreground", icon: Clock3 };
  const Icon = meta.icon;
  return (
    <Badge variant="outline" className={`gap-1 ${meta.className}`}>
      <Icon className="h-3.5 w-3.5" />
      {meta.label}
    </Badge>
  );
}

export default function ExerciseMarking() {
  const {user}=useAuth();
  const role=String(user?.role||"").toLowerCase();
  const managerAccount=["manager","senior_manager","junior_manager"].includes(role)||Boolean((user as any)?.isManager);
  const [, params] = useRoute("/teacher/exercises/:id/mark");
  const id = params?.id;
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [pollOptions, setPollOptions] = useState<PollOption[]>([]);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [marks, setMarks] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [markingData, setMarkingData] = useState<Record<number, Record<string,unknown>>>({});
  const [overallComment, setOverallComment] = useState("");
  const [message, setMessage] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [aiState, setAiState] = useState<"idle"|"checking"|"partially_marked"|"awaiting_teacher"|"returned">("idle");
  const [loading, setLoading] = useState(false);
  const [canEdit,setCanEdit]=useState(false);
  const [learnerPreviewOpen, setLearnerPreviewOpen] = useState(false);

  const token = localStorage.getItem("dallyletter_token");
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  const selectedSubmission = useMemo(
    () => subs.find((s) => s.id === selected) ?? null,
    [subs, selected],
  );
  const learnerAttempts = useMemo(
    () => selectedSubmission
      ? subs.filter((item) => item.learnerId === selectedSubmission.learnerId)
          .sort((a, b) => a.attemptNumber - b.attemptNumber || a.id - b.id)
      : [],
    [subs, selectedSubmission?.learnerId],
  );
  const selectedAttemptIndex = learnerAttempts.findIndex((item) => item.id === selected);
  const navigateAttempt = (offset: number) => {
    const next = learnerAttempts[selectedAttemptIndex + offset];
    if (next) void load(next.id);
  };

  useEffect(() => {
    if(!user){setCanEdit(false);return;}
    if(!managerAccount){setCanEdit(true);return;}
    let cancelled=false;
    fetch(getApiUrl("/api/manager-permissions/me"),{headers,cache:"no-store"}).then(async response=>{
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Manager permissions unavailable");
      if(!cancelled)setCanEdit(data.permissions?.["recordbook.edit"]===true);
    }).catch(()=>{if(!cancelled)setCanEdit(false);});
    return ()=>{cancelled=true;};
  },[user?.id,managerAccount,token]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(getApiUrl(`/api/exercises/${id}`), { headers,cache:"no-store" }),
      fetch(getApiUrl(`/api/exercises/${id}/submissions`), { headers,cache:"no-store" }),
    ])
      .then(async ([exerciseResponse,submissionResponse])=>{
        const [exerciseData,submissionData]=await Promise.all([exerciseResponse.json().catch(()=>({})),submissionResponse.json().catch(()=>({}))]);
        if(!exerciseResponse.ok)throw new Error(exerciseData.error||"Exercise access denied");
        if(!submissionResponse.ok)throw new Error(submissionData.error||"Submission access denied");
        return [exerciseData,submissionData];
      })
      .then(([exerciseData, submissionData]) => {
        if (cancelled) return;
        if (exerciseData?.exercise) setExercise(exerciseData.exercise);
        setQuestions(Array.isArray(exerciseData?.questions) ? exerciseData.questions : []);
        setPollOptions(Array.isArray(exerciseData?.options) ? exerciseData.options : []);
        setSubs(Array.isArray(submissionData) ? submissionData : []);
      })
      .catch(() => setMessage("Could not load the exercise and submissions."))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const load = async (submissionId: number) => {
    if (!id) return;
    setSelected(submissionId);
    setMessage("");
    setAiMessage("");
    try {
      const r = await fetch(getApiUrl(`/api/exercises/${id}/submissions/${submissionId}`), { headers });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load submission.");
      const loadedAnswers = (d.answers ?? []) as Answer[];
      const loadedMarkingData=Object.fromEntries(loadedAnswers.map(a=>[a.id,a.markingData??{ticks:[]}])) as Record<number,Record<string,any>>;
      setAnswers(loadedAnswers);
      setMarks(Object.fromEntries(loadedAnswers.map(a=>{
        const question=questions.find(q=>q.id===a.questionId);
        const proposal=loadedMarkingData[a.id]?.aiProposal;
        if(question?.type==="poll"){
          const selected=selectedOptionFor(question.id,a.selectedValue);
          const serverPoll=(loadedMarkingData[a.id]?.objectivePoll??{}) as Record<string,unknown>;
          const correct=typeof serverPoll.isCorrect==="boolean"?serverPoll.isCorrect:Boolean(selected?.isCorrect);
          return [a.id,String(d.submission?.status==="marked"?(a.awardedMarks??"0"):(correct?question.marksAllocated:"0"))];
        }
        const deterministicPoll=question?.type==="poll"&&d.submission?.status!=="marked"&&proposal?.method==="deterministic-poll";
        return [a.id,String(deterministicPoll?proposal.awardedMarks:a.awardedMarks??"0")];
      })));
      setMarkingData(current=>Object.fromEntries(loadedAnswers.map(a=>{
        const question=questions.find(q=>q.id===a.questionId);
        if(question?.type!=="poll")return [a.id,loadedMarkingData[a.id]??{}];
        const selected=selectedOptionFor(question.id,a.selectedValue);
        const serverPoll=(loadedMarkingData[a.id]?.objectivePoll??{}) as Record<string,unknown>;
        const correct=typeof serverPoll.isCorrect==="boolean"?serverPoll.isCorrect:Boolean(selected?.isCorrect);
        return [a.id,{...(loadedMarkingData[a.id]??{}),feedbackNotRequired:true,objectivePoll:{...serverPoll,isCorrect:correct,selectedOption:serverPoll.selectedOption??selected?.label??null,correctOption:serverPoll.correctOption??optionsFor(question.id).find(option=>option.isCorrect)?.label??null}}];
      })));
      setNotes(Object.fromEntries(loadedAnswers.map((a) => [a.id, String(a.correctionNotes ?? "")])));
      setOverallComment(d.submission?.overallComment ?? "");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load submission.");
    }
  };

  const runAIMarking = async () => {
    if (!canEdit || !id || selected === null) return;
    setAiBusy(true);
    setAiState("checking");
    setAiMessage("Checking learner work with ELIDEMS AI…");
    setMessage("");
    try {
      const r = await fetch(getApiUrl(`/api/exercises/${id}/ai-marking/${selected}/run`), {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
      });
      const d = await r.json();
      if (!r.ok) {
        setAiState("idle");
        setAiMessage(d.error || "AI marking could not start. The normal teacher workflow remains available.");
        return;
      }
      const nextLabel = d.needsReview ? "Partially marked — awaiting teacher review." : "AI marks prepared — awaiting teacher confirmation.";
      setAiState(d.needsReview ? "partially_marked" : "awaiting_teacher");
      setAiMessage(nextLabel);
      await load(selected);
      setSubs((current) =>
        current.map((x) => (x.id === selected ? { ...x, status: d.status } : x)),
      );
    } catch {
      setAiState("idle");
      setAiMessage("AI marking could not start. The normal teacher workflow remains available.");
    } finally {
      setAiBusy(false);
    }
  };

  const save = async () => {
    if (!canEdit || !id || selected === null || selectedSubmission?.status==="marked") return;
    const missingMark=answers.find(answer=>marks[answer.id]===undefined||String(marks[answer.id]).trim()==="");
    if(missingMark){setMessage("Question "+((selectedQuestion(missingMark)?.position??answers.indexOf(missingMark))+1)+": enter the awarded marks.");return;}
    const invalidMark=answers.find(answer=>{const max=Number(selectedQuestion(answer)?.marksAllocated??0);const value=Number(marks[answer.id]);return !Number.isFinite(value)||value<0||value>max||Math.abs(value*100-Math.round(value*100))>0.000001;});
    if(invalidMark){setMessage("Question "+((selectedQuestion(invalidMark)?.position??answers.indexOf(invalidMark))+1)+": enter a valid mark from 0 to "+selectedQuestion(invalidMark)?.marksAllocated+" (maximum two decimal places).");return;}
    const missingFeedback=answers.find(answer=>!(notes[answer.id]??"").trim()&&markingData[answer.id]?.feedbackNotRequired!==true);
    if(missingFeedback){setMessage("Question "+((selectedQuestion(missingFeedback)?.position??answers.indexOf(missingFeedback))+1)+": add correction feedback or explicitly mark feedback as not required.");return;}
    setMessage("");
    const r = await fetch(getApiUrl(`/api/exercises/${id}/submissions/${selected}/mark`), {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        marks: answers.map((a) => ({
          answerId: a.id,
          awardedMarks: Number(marks[a.id] ?? 0),
          correctionNotes: notes[a.id] ?? "",
          markingData: markingData[a.id] ?? { ticks: [] },
        })),
        overallComment,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setMessage(d.error || "Marking failed.");
      return;
    }
    setMessage(`Result returned to learner: ${d.submission.totalScore} / ${exercise?.totalMarks ?? "—"} • ${d.submission.percentage}%`);
    setSubs((current) => current.map((x) => (x.id === selected ? d.submission : x)));
  };

  const selectedQuestion = (answer: Answer) => questions.find((q) => q.id === answer.questionId);
  const updateAnnotations=(answerId:number,data:Record<string,unknown>)=>{const previousTicks=Array.isArray(markingData[answerId]?.ticks)?markingData[answerId].ticks as unknown[]:[];const nextTicks=Array.isArray(data.ticks)?data.ticks as unknown[]:[];setMarkingData(current=>({...current,[answerId]:data}));if(nextTicks.length>0||previousTicks.length>0){const tickTotal=(nextTicks as Array<Record<string,unknown>>).reduce((sum,tick)=>sum+Math.max(0,Number(tick.mark??1)||0),0);setMarks(marksCurrent=>({...marksCurrent,[answerId]:tickTotal.toFixed(2)}));}};
  const isAnswered=(answer:Answer)=>{const drawing=answer.drawData as any;const learnerDrawing=drawing?.learnerDrawing??drawing;const hasDrawing=Boolean(learnerDrawing&&["strokes","paintStrokes","mediaStrokes","ticks","pointers","labels"].some(key=>Array.isArray(learnerDrawing[key])&&learnerDrawing[key].length>0));return Boolean(answer.textAnswer?.trim()||answer.selectedValue!==null&&answer.selectedValue!==undefined&&String(answer.selectedValue).trim()!==""||hasDrawing||answer.mediaReference?.trim());};
  const reviewedCount=answers.filter(answer=>markingData[answer.id]?.teacherReviewed===true).length;
  const unansweredCount=answers.filter(answer=>!isAnswered(answer)).length;
  const unreviewedCount=answers.length-reviewedCount;
  const optionsFor = (questionId:number) => pollOptions.filter(option => option.questionId === questionId);
  const pollResultFor = (answerId:number) => (markingData[answerId]?.objectivePoll ?? {}) as Record<string,any>;
  const selectedOptionFor = (questionId:number, value:string|null) => {
    const selected=String(value??"").normalize("NFKC").trim().toLocaleLowerCase();
    if(!selected)return undefined;
    return optionsFor(questionId).find(option=>[option.value,option.id,option.label].some(candidate=>String(candidate??"").normalize("NFKC").trim().toLocaleLowerCase()===selected));
  };
  const mediaTypeFor = (url:string): "audio"|"video"|"image"|"document" => { const type=new URL(url,window.location.origin).searchParams.get("type") ?? ""; if(type.startsWith("image/"))return "image"; if(type.startsWith("video/"))return "video"; if(type.startsWith("audio/"))return "audio"; return "document"; };
  const liveEarned = answers.reduce((sum,a)=>sum+(Number(marks[a.id]??0)||0),0);
  const liveTotal = Number(exercise?.totalMarks??0);
  const livePercentage = liveTotal>0 ? (liveEarned/liveTotal)*100 : 0;

  return (
    <DashboardLayout>
      {learnerPreviewOpen && <div className="fixed inset-0 z-[70] overflow-y-auto bg-background/95 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Learner view preview"><Card className="mx-auto min-h-[calc(100dvh-1.5rem)] w-full max-w-4xl"><CardHeader className="border-b"><div className="flex items-center justify-between gap-3"><div><CardTitle>Learner view preview</CardTitle><p className="mt-1 text-sm text-muted-foreground">Preview of the returned exercise using the current saved learner answer and teacher feedback.</p></div><Button type="button" variant="outline" onClick={()=>setLearnerPreviewOpen(false)}>Close preview</Button></div></CardHeader><CardContent className="space-y-4 p-4 sm:p-6"><div className="rounded-xl bg-amber-50 p-4 text-slate-900"><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Returned result</p><p className="mt-1 text-2xl font-bold">{answers.reduce((sum,a)=>sum+Number(marks[a.id]??0),0).toFixed(2)} / {exercise?.totalMarks??"—"}</p><p className="text-sm">{exercise?.totalMarks ? ((answers.reduce((sum,a)=>sum+Number(marks[a.id]??0),0)/Number(exercise.totalMarks))*100).toFixed(1)+"%" : "Percentage unavailable"}</p><p className="mt-2 whitespace-pre-wrap text-sm">{overallComment}</p></div>{answers.map((a,i)=>{const q=selectedQuestion(a);return <section key={a.id} className="space-y-3 rounded-xl border p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Question {q?.position!=null?q.position+1:i+1}</h3>{q?.prompt&&<div className="prose prose-sm dark:prose-invert mt-1 max-w-none" dangerouslySetInnerHTML={{__html:sanitizeRichText(q.prompt)}}/>}</div><Badge variant="secondary">{marks[a.id]??"0"} / {q?.marksAllocated??"—"}</Badge></div><div className="rounded-lg bg-muted/40 p-3 text-sm">{a.drawData?<div className="relative overflow-hidden rounded-lg bg-white"><DrawAnswer data={a.drawData} markingData={markingData[a.id]} teacherDrawing={q?.config?.teacherDrawing}/><ReturnedMarkingAnnotations data={markingData[a.id]}/></div>:a.mediaReference?<div className="relative overflow-hidden rounded-lg"><AuthenticatedMedia url={a.mediaReference} type={mediaTypeFor(a.mediaReference)} title={"Returned media for question "+(i+1)}/><ReturnedMarkingAnnotations data={markingData[a.id]}/></div>:a.textAnswer||a.selectedValue||"No answer submitted"}</div>{markingData[a.id]&&<div className="rounded-lg border p-3 text-sm"><strong>Teacher annotations</strong><p className="mt-1">{((markingData[a.id].labels??[]) as Array<Record<string,unknown>>).map(x=>String(x.text??"")).filter(Boolean).join(" · ")||"Annotations saved with this result."}</p></div>}{notes[a.id]&&<div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950"><strong>Teacher feedback</strong><p className="mt-1 whitespace-pre-wrap">{notes[a.id]}</p></div>}</section>})}</CardContent></Card></div>}

      <div className="mx-auto max-w-5xl space-y-5 p-4">
        <Card>
          <CardHeader>
            <CardTitle>{exercise?.title ?? "Exercise submissions"}</CardTitle>
            {!canEdit&&<p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Read-only access. Your Owner-granted recordbook.edit permission is required to mark, annotate, use AI marking or return results.</p>}
            <p className="text-sm text-muted-foreground">
              Review learner work, use AI only as an assistant, then explicitly return the final result.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading submissions…</p>
            ) : subs.length ? (
              <div className="flex flex-wrap gap-2">
                {subs.map((s) => (
                  <div key={s.id} className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-2">
                      <UserProfileLink userId={s.learnerId} name={s.learnerName||`Learner #${s.learnerId}`} avatarUrl={s.learnerAvatarUrl} className="min-w-0 max-w-full font-semibold" />
                      <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[11px] capitalize text-muted-foreground">{s.learnerRole||"Learner"}</span>
                    </div>
                    <Button type="button" variant={selected === s.id ? "default" : "outline"} className="h-auto w-full min-w-0 justify-between gap-3 p-3 text-left sm:w-auto sm:min-w-[150px]" onClick={() => load(s.id)}>
                      <span className="min-w-0"><span className="block text-sm font-semibold">Attempt {s.attemptNumber}</span><span className="mt-1 flex flex-wrap items-center gap-2 text-xs"><SubmissionStatus status={s.status}/>{s.totalScore} marks</span></span>
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No learner submissions yet.</p>
            )}
          </CardContent>
        </Card>

        {selected !== null && selectedSubmission && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
                    <div className="min-w-0">
                      <UserProfileLink userId={selectedSubmission.learnerId} name={selectedSubmission.learnerName || `Learner #${selectedSubmission.learnerId}`} avatarUrl={selectedSubmission.learnerAvatarUrl} className="font-semibold" />
                      <p className="mt-1 text-xs capitalize text-muted-foreground">{selectedSubmission.learnerRole || "Learner"} · Attempt {selectedSubmission.attemptNumber}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={selectedAttemptIndex <= 0} onClick={() => navigateAttempt(-1)}>Previous attempt</Button>
                      <span className="text-xs tabular-nums text-muted-foreground">{Math.max(0, selectedAttemptIndex + 1)} / {learnerAttempts.length}</span>
                      <Button type="button" size="sm" variant="outline" disabled={selectedAttemptIndex < 0 || selectedAttemptIndex >= learnerAttempts.length - 1} onClick={() => navigateAttempt(1)}>Next attempt</Button>
                    </div>
                  </div>
                  <CardTitle>Review submission #{selected}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selectedSubmission.status === "marked"
                      ? "This result has already been returned. You can review it, but use the normal marking action only when a correction is needed."
                      : "AI proposals are editable. Nothing reaches the learner until you save and return the result."}
                  </p>
                </div>
                <SubmissionStatus status={selectedSubmission.status} />
              </div>
            </CardHeader>
            <CardContent className="space-y-4"><div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/95 p-3 shadow-sm backdrop-blur"><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Current marking</p><p className="text-lg font-bold">{liveEarned.toFixed(2)} / {liveTotal.toFixed(2)} marks</p></div><Badge variant="secondary">{livePercentage.toFixed(2)}%</Badge></div>
              <div className="rounded-lg border bg-muted/40 p-3 text-sm"><strong>Answer coverage:</strong> {answers.filter(isAnswered).length} / {questions.length} answered · {unansweredCount} unanswered · {unreviewedCount} awaiting review · {reviewedCount} reviewed. Review acknowledgements are optional; return the result when marks and required feedback are ready.</div>
              {answers.map((a, i) => {
                const q = selectedQuestion(a);
                const answered=isAnswered(a);
                const reviewed=markingData[a.id]?.teacherReviewed===true;
                const aiProposal=(markingData[a.id]?.aiProposal??null) as Record<string,unknown>|null;
                const questionAttachment=q?.config?.attachment as {url?:string;fileName?:string;mimeType?:string}|undefined;
                return (
                  <div key={a.id} className="relative space-y-3 rounded-xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">{selectedSubmission.status === "marked" ? <Badge className="absolute right-3 top-3 gap-1 bg-emerald-600 text-white"><CheckCircle2 className="h-3.5 w-3.5" />Mark submitted</Badge> : (canEdit?<FloatingMark value={marks[a.id] ?? "0"} max={q?.marksAllocated} onChange={value=>setMarks(m=>({...m,[a.id]:value}))}/>:null)}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">Question {q?.position != null ? q.position + 1 : i + 1}</div><div className="mt-1 flex flex-wrap gap-1.5"><Badge variant={answered?"secondary":"destructive"}>{answered?"Answered":"Unanswered"}</Badge><Badge variant={reviewed?"default":"outline"}>{reviewed?"Reviewed":"Unmarked / needs review"}</Badge>{aiProposal&&<Badge className="bg-violet-500/10 text-violet-700">AI suggestion · {Math.round(Number(aiProposal.confidence??0)*100)}% confidence</Badge>}</div>
                        {q?.prompt && <div className="prose prose-sm dark:prose-invert mt-1 max-w-none break-words" dangerouslySetInnerHTML={{ __html: sanitizeRichText(q.prompt) }} />}
                        {questionAttachment?.url && <div className="mt-3 rounded-lg border border-white/30 bg-white/20 p-2 backdrop-blur-xl"><p className="mb-2 text-xs font-medium text-muted-foreground">Question attachment · reference material</p><AuthenticatedMedia url={questionAttachment.url} type={mediaTypeFor(questionAttachment.url)} title={questionAttachment.fileName ?? `Question ${i+1} attachment`} /></div>}
                      </div>
                      <Badge variant="secondary">{q?.marksAllocated ?? "—"} marks</Badge>
                    </div>

                    <div className="rounded-lg bg-muted p-3 text-sm">
                      <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Learner answer · teacher annotations are saved with the returned result</div>
                      {a.drawData ? <div data-marking-surface className="relative overflow-hidden rounded-lg border bg-white"><DrawAnswer data={a.drawData} teacherDrawing={q?.config?.teacherDrawing} />{canEdit&&selectedSubmission.status!=="marked"?<><MediaMarkOverlay data={markingData[a.id]} onChange={d=>updateAnnotations(a.id,d)}/><div className="pointer-events-none absolute inset-0"><FloatingTicks data={markingData[a.id]} onChange={d=>updateAnnotations(a.id,d)}/></div></>:null}</div> : a.mediaReference ? <div data-marking-surface className="relative overflow-hidden rounded-lg border bg-background"><AuthenticatedMedia url={a.mediaReference} type={mediaTypeFor(a.mediaReference)} title={`Question ${i+1} learner media`} />{canEdit&&selectedSubmission.status!=="marked"?<><MediaMarkOverlay data={markingData[a.id]} onChange={d=>updateAnnotations(a.id,d)}/><div className="pointer-events-none absolute inset-0"><FloatingTicks data={markingData[a.id]} onChange={d=>updateAnnotations(a.id,d)}/></div></>:null}</div> : q?.type==="poll" ? (()=>{const poll=pollResultFor(a.id);const selected=selectedOptionFor(q.id,a.selectedValue);const correctOption=poll.correctOption??optionsFor(q.id).find(option=>option.isCorrect)?.label;const isCorrect=typeof poll.isCorrect==="boolean"?poll.isCorrect:Boolean(selected?.isCorrect);return <div className="space-y-2 rounded-lg border bg-background p-3 text-sm"><p className="font-semibold">Learner selected: {selected?.label??poll.selectedOption??(a.selectedValue?String(a.selectedValue):"No option selected")}</p><p className="font-semibold">Teacher's correct answer: {correctOption?String(correctOption):"Not configured / unavailable"}</p><Badge variant={isCorrect?"default":"destructive"}>{a.selectedValue?(isCorrect?"Correct option":"Incorrect option"):"No answer submitted"}</Badge><p className="text-xs text-muted-foreground">Objective poll score is checked against the saved teacher answer key when the result is returned.</p></div>})() : (a.textAnswer || "No answer")}
                    </div>

                    <div className="grid items-start gap-3 pt-1 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1"><Button type="button" size="sm" variant="outline" disabled={!canEdit || selectedSubmission.status==="marked"} className="text-emerald-600 border-emerald-300 hover:bg-emerald-50" onClick={()=>setMarks((m)=>({...m,[a.id]:q?.marksAllocated??"0"}))} aria-label={`Mark question ${i+1} correct`}><CheckCircle2 className="h-4 w-4" /></Button><Button type="button" size="sm" variant="outline" disabled={!canEdit || selectedSubmission.status==="marked"} className="text-red-600 border-red-300 hover:bg-red-50" onClick={()=>setMarks((m)=>({...m,[a.id]:"0"}))} aria-label={`Mark question ${i+1} incorrect`}><XCircle className="h-4 w-4" /></Button><Input
                          type="number"
                          disabled={!canEdit || selectedSubmission.status==="marked"}
                          min="0"
                          max={selectedQuestion(a)?.marksAllocated}
                          step="0.01"
                          value={marks[a.id] ?? "0"}
                          onChange={(e) => { const raw=Number(e.target.value); setMarks((m) => ({ ...m, [a.id]: e.target.value===""?"":Number.isFinite(raw)?String(Math.max(0,raw)):"" })); }}
                          className="w-28"
                          aria-label={`Awarded marks for question ${i + 1}`}
                        /></div>
                        <span className="text-sm text-muted-foreground">/ {q?.marksAllocated ?? "—"} • decimal marks within the question allocation</span>
                      </div>
                      <Textarea
                        disabled={!canEdit || selectedSubmission.status==="marked"}
                        className="min-h-24 w-full"
                        value={notes[a.id] ?? ""}
                        onChange={(e) => { setNotes((n) => ({ ...n, [a.id]: e.target.value })); if(e.target.value.trim()) setMarkingData((m)=>({...m,[a.id]:{...(m[a.id]??{}),feedbackNotRequired:false}})); }}
                        placeholder="Correction / feedback"
                      />
                      <label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" disabled={!canEdit || selectedSubmission.status==="marked" || Boolean((notes[a.id]??"").trim())} checked={markingData[a.id]?.feedbackNotRequired===true} onChange={(e)=>setMarkingData((m)=>({...m,[a.id]:{...(m[a.id]??{}),feedbackNotRequired:e.target.checked}}))}/><span>Feedback is intentionally not required for this answer.</span></label>
                      <label className="mt-2 flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm"><input type="checkbox" disabled={!canEdit || selectedSubmission.status==="marked"} checked={reviewed} onChange={event=>setMarkingData(current=>({...current,[a.id]:{...(current[a.id]??{}),teacherReviewed:event.target.checked}}))}/><span className="font-medium">I have reviewed this answer and its mark allocation (optional).</span></label><p className="mt-1 text-xs text-muted-foreground">Review acknowledgement is optional; returning the result does not require this box to be checked.</p>
                      {aiProposal&&<div className="rounded-lg border border-violet-200 bg-violet-50/70 p-2 text-xs text-violet-900"><div>AI proposal: {Number(aiProposal.awardedMarks??0).toFixed(2)} / {q?.marksAllocated??"—"} · {Math.round(Number(aiProposal.confidence??0)*100)}% confidence. Not applied to the teacher-approved mark.</div><Button type="button" size="sm" variant="outline" className="mt-2 border-violet-300 text-violet-800" disabled={!canEdit||selectedSubmission.status==="marked"} onClick={()=>{setMarks(current=>({...current,[a.id]:String(aiProposal.awardedMarks??0)}));setNotes(current=>({...current,[a.id]:String(aiProposal.correctionNotes??"")}));setMarkingData(current=>({...current,[a.id]:{...(current[a.id]??{}),feedbackNotRequired:!String(aiProposal.correctionNotes??"").trim()&&current[a.id]?.feedbackNotRequired===true?true:false,teacherReviewed:false}}));}}>Apply AI proposal for teacher review</Button></div>}
                    </div>
                  </div>
                );
              })}

              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div><p className="text-xs font-semibold uppercase tracking-widest text-amber-700">Final result</p><p className="mt-1 text-3xl font-black text-slate-900">{answers.reduce((sum,a)=>sum+Number(marks[a.id]??0),0).toFixed(2)} <span className="text-base font-semibold text-slate-500">/ {exercise?.totalMarks ?? "—"}</span></p></div>
                  <Badge className="bg-amber-500 text-slate-950">{exercise?.totalMarks ? ((answers.reduce((sum,a)=>sum+Number(marks[a.id]??0),0)/Number(exercise.totalMarks))*100).toFixed(1)+"%" : "—"}</Badge>
                </div>
                <Textarea disabled={!canEdit || selectedSubmission.status==="marked"} className="mt-4 min-h-28 w-full bg-white" value={overallComment} onChange={e=>setOverallComment(e.target.value)} placeholder="Final teacher comment for the whole exercise — celebrate strengths, explain the main improvement point, and encourage the learner." />
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-medium">
                      <Sparkles className="h-4 w-4" /> ELIDEMS AI marking
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      AI can propose marks and feedback, including partial marking. Teacher review and confirmation are always required before return.
                    </p>
                  </div>
                  <Button onClick={runAIMarking} disabled={!canEdit || aiBusy || !selected || selectedSubmission.status === "marked"} variant="outline">
                    <Sparkles className="mr-2 h-4 w-4" />
                    {aiBusy ? "Checking…" : "Ask ELIDEMS AI to mark"}
                  </Button>
                </div>
                {aiMessage && (
                  <div className="mt-3 flex gap-2 rounded-lg bg-background p-3 text-sm" role="status">
                    {aiMessage.toLowerCase().includes("partially") ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0" />
                    )}
                    <span>{aiMessage}</span>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2 text-xs" aria-label="AI marking workflow state"><Badge variant={aiState==="checking"?"default":"outline"}>Checking</Badge><Badge variant={aiState==="awaiting_teacher"?"default":"outline"}>Ready</Badge><Badge variant={aiState==="partially_marked"?"default":"outline"}>Partially marked</Badge><Badge variant={aiState==="awaiting_teacher"||aiState==="partially_marked"?"default":"outline"}>Awaiting teacher</Badge><Badge variant={selectedSubmission.status==="marked"?"default":"outline"}>Returned</Badge></div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t pt-4"><Button type="button" variant="outline" onClick={()=>setLearnerPreviewOpen(true)}>Preview as learner</Button>
                <Button onClick={save} disabled={!canEdit || !answers.length || selectedSubmission.status === "marked"}>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Save marks & return result
                </Button>
                {selectedSubmission.status === "marked" && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Review mode
                  </span>
                )}
                {message && <span className="text-sm text-muted-foreground">{message}</span>}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
