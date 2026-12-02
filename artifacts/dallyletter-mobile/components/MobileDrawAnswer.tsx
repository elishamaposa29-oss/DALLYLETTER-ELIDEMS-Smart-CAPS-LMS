import Svg, { Path, Text as SvgText } from "react-native-svg";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useColors } from "@/hooks/useColors";

type Segment = { x: number; y: number; px: number; py: number; color?: string; width?: number; opacity?: number; tool?: string; strokeId?: string };
type PointerMark = { id: string; x: number; y: number; length: number; angle: number; color?: string; opacity?: number; thickness?: number };
type LabelMark = { id: string; text: string; x: number; y: number; color?: string; opacity?: number; fontSize?: number };
type Drawing = Record<string, any> & { strokes?: Segment[]; paintStrokes?: Segment[]; mediaStrokes?: Segment[]; ticks?: Array<{x:number;y:number;size?:number;color?:string;opacity?:number;mark?:number|string}>; pointers?: PointerMark[]; labels?: LabelMark[]; teacherDrawing?: { strokes?: Segment[]; paintStrokes?: Segment[]; pointers?: PointerMark[]; labels?: LabelMark[] } };
type Tool = "pen" | "paint" | "eraser" | "pointer" | "text" | "tick" | "select";
const PALETTE = ["#111827", "#dc2626", "#2563eb", "#15803d", "#9333ea", "#d97706"];
const cloneDrawing = (drawing: Drawing): Drawing => ({ ...drawing, strokes: [...(drawing.strokes ?? [])], paintStrokes: [...(drawing.paintStrokes ?? [])], mediaStrokes:[...(drawing.mediaStrokes??[])],ticks:[...(drawing.ticks??[])], pointers: [...(drawing.pointers ?? [])], labels: [...(drawing.labels ?? [])] });

export default function MobileDrawAnswer({ value, onChange, disabled = false, backgroundDrawing, label, defaultColor, editableTickMarks = false }: { value?: Drawing; onChange: (value: Drawing) => void; disabled?: boolean; backgroundDrawing?: Drawing; label?: string; defaultColor?: string; editableTickMarks?: boolean }) {
  const colors = useColors();
  const valueRef = useRef<Drawing>(value ?? {});
  const onChangeRef = useRef(onChange);
  const emit = (drawing: Drawing) => {
    const coordinateMarks:Array<{x:number;y:number;px?:number;py?:number}>=[...(drawing.strokes??[]),...(drawing.paintStrokes??[]),...(drawing.mediaStrokes??[]),...(drawing.pointers??[]),...(drawing.labels??[]),...(drawing.ticks??[])];
    const webOrigin = drawing.coordinateSpace === "web-1200x700" || coordinateMarks.some(segment => Number(segment.x)>320 || Number(segment.y)>220 || Number(segment.px)>320 || Number(segment.py)>220);
    if (!webOrigin) { onChangeRef.current({ ...drawing, coordinateSpace: "mobile-320x220" }); return; }
    const segment = (item: Segment): Segment => ({...item,x:Number(item.x)*320/1200,y:Number(item.y)*220/700,px:Number(item.px??item.x)*320/1200,py:Number(item.py??item.y)*220/700,width:Number(item.width??3)*0.29});
    const pointer = (item: PointerMark): PointerMark => ({...item,x:Number(item.x)*320/1200,y:Number(item.y)*220/700,length:Number(item.length??45)*0.29,thickness:Number(item.thickness??3)*0.29});
    const label = (item: LabelMark): LabelMark => ({...item,x:Number(item.x)*320/1200,y:Number(item.y)*220/700,fontSize:Number(item.fontSize??16)*0.29});
    onChangeRef.current({...drawing,coordinateSpace:"mobile-320x220",strokes:(drawing.strokes??[]).map(segment),paintStrokes:(drawing.paintStrokes??[]).map(segment),mediaStrokes:(drawing.mediaStrokes??[]).map(segment),pointers:(drawing.pointers??[]).map(pointer),labels:(drawing.labels??[]).map(label),ticks:(drawing.ticks??[]).map(tick=>({...tick,x:Number(tick.x)*320/1200,y:Number(tick.y)*220/700,size:Number(tick.size??28)*0.29}))});
  };
  const pending = useRef<Segment[]>([]);
  const undoStack = useRef<Drawing[]>([]);
  const redoStack = useRef<Drawing[]>([]);
  const pointerStart = useRef<{ x: number; y: number; id: string } | null>(null);
  const panStart = useRef<{x:number;y:number}|null>(null);
  const [panOffset,setPanOffset] = useState({x:0,y:0});
  const [magnifierOpen,setMagnifierOpen] = useState(false);
  const [liveSegments, setLiveSegments] = useState<Segment[]>([]);
  const [canvasWidth, setCanvasWidth] = useState(320);
  const [penColor, setPenColor] = useState(defaultColor??"#111827");
  const [penWidth, setPenWidth] = useState(3);
  const [penOpacity, setPenOpacity] = useState(1);
  const [magnify, setMagnify] = useState(1);
  const [eraseTarget, setEraseTarget] = useState<"pen" | "paint" | "both">("both");
  const [tool, setTool] = useState<Tool>("pen");
  const [labelText, setLabelText] = useState("");
  const actionZoomLimit = tool === "pointer" ? 6 : tool === "text" ? 4 : 8;
  useEffect(() => setMagnify(current => Math.min(current, actionZoomLimit)), [actionZoomLimit]);
  valueRef.current = value ?? {};
  onChangeRef.current = onChange;

  const remember = () => {
    undoStack.current.push(cloneDrawing(valueRef.current));
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
  };
  const viewWidth = 320 / magnify;
  const viewHeight = 220 / magnify;
  const viewX = (320 - viewWidth) / 2 + panOffset.x;
  const viewY = (220 - viewHeight) / 2 + panOffset.y;
  const panOffsetRef = useRef(panOffset);
  panOffsetRef.current = panOffset;
  const viewDimensionsRef = useRef({ width: viewWidth, height: viewHeight });
  viewDimensionsRef.current = { width: viewWidth, height: viewHeight };
  const point = (event: any) => ({
    x: Math.max(viewX, Math.min(viewX + viewWidth, viewX + event.nativeEvent.locationX * viewWidth / Math.max(1, canvasWidth))),
    y: Math.max(viewY, Math.min(viewY + viewHeight, viewY + event.nativeEvent.locationY * viewHeight / 220)),
  });
  const distance = (p: {x:number;y:number}, segment: Segment) => {
    const dx=segment.x-segment.px, dy=segment.y-segment.py, len=dx*dx+dy*dy;
    const t=len===0?0:Math.max(0,Math.min(1,((p.x-segment.px)*dx+(p.y-segment.py)*dy)/len));
    return Math.hypot(p.x-(segment.px+t*dx),p.y-(segment.py+t*dy));
  };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled && (tool !== "select" || magnify > 1),
    onMoveShouldSetPanResponder: () => !disabled && (tool !== "select" || magnify > 1),
    onPanResponderGrant: event => {
      if (tool === "select" && magnify > 1) { panStart.current = panOffsetRef.current; return; }
      const { x, y } = point(event);
      if (tool === "select") return;
      if (tool === "text") {
        if (!labelText.trim()) return;
        remember();
        const current = valueRef.current;
        emit({ ...current, labels: [...(current.labels ?? []), { id: String(Date.now()), text: labelText.trim(), x, y, color: penColor, opacity: penOpacity, fontSize: Math.max(12, penWidth * 5) }] });
        return;
      }
      if (tool === "tick") {
        remember();
        const current = valueRef.current;
        emit({ ...current, ticks: [...(current.ticks ?? []), { x, y, size: Math.max(22, penWidth * 8), color: "#16a34a", opacity: 0.95, mark: 1 }] });
        return;
      }
      if (tool === "pointer") {
        remember();
        const id = String(Date.now());
        pointerStart.current = { x, y, id };
        const current = valueRef.current;
        emit({ ...current, pointers: [...(current.pointers ?? []), { id, x, y, length: 0, angle: 0, color: penColor, opacity: penOpacity, thickness: penWidth }] });
        return;
      }
      remember();
      const strokeId = String(Date.now());
      const strokeTool = tool;
      pending.current = [{ x, y, px: x, py: y, color: penColor, width: strokeTool === "eraser" ? 18 : strokeTool === "paint" ? Math.max(penWidth * 2, penWidth + 8) : penWidth, opacity: strokeTool === "eraser" ? 1 : strokeTool === "paint" ? Math.min(penOpacity, 0.45) : penOpacity, tool: strokeTool, strokeId }];
      setLiveSegments([...pending.current]);
    },
    onPanResponderMove: (event, gestureState) => {
      if (tool === "select") {
        if (magnify > 1 && panStart.current) setPanOffset({ x: panStart.current.x - gestureState.dx * viewDimensionsRef.current.width / Math.max(1, canvasWidth), y: panStart.current.y - gestureState.dy * viewDimensionsRef.current.height / 220 });
        return;
      }
      const { x, y } = point(event);
      if (pointerStart.current) {
        const start = pointerStart.current;
        const current = valueRef.current;
        const pointers = (current.pointers ?? []).map(item => item.id === start.id ? { ...item, length: Math.max(1, Math.hypot(x - start.x, y - start.y)), angle: Math.atan2(y - start.y, x - start.x) } : item);
        emit({ ...current, pointers });
        return;
      }
      const previous = pending.current[pending.current.length - 1];
      if (!previous) return;
      const distance = Math.hypot(x-previous.x,y-previous.y);
      const steps = Math.max(1,Math.min(48,Math.ceil(distance/2.5)));
      const additions: Segment[] = Array.from({length:steps},(_,index)=>{const t=(index+1)/steps;const px=previous.x+(x-previous.x)*index/steps;const py=previous.y+(y-previous.y)*index/steps;return {x:previous.x+(x-previous.x)*t,y:previous.y+(y-previous.y)*t,px,py,color:previous.color,width:previous.width,opacity:previous.opacity,tool:previous.tool,strokeId:previous.strokeId};});
      pending.current = [...pending.current, ...additions];
      setLiveSegments([...pending.current]);
    },
    onPanResponderRelease: () => {
      if (tool === "select") { panStart.current = null; return; }
      if (pointerStart.current) {
        pointerStart.current = null;
        return;
      }
      if (pending.current.length) {
        const current = valueRef.current;
        if (tool === "eraser") {
          const radius = Math.max(10, penWidth * 3);
          const near = (segment: Segment) => pending.current.some(p => distance(p, segment) <= radius);
          const strokes = (current.strokes ?? []).filter(segment => {
            const isPaint = segment.tool === "paint";
            const shouldErase = eraseTarget === "both" || (eraseTarget === "paint" && isPaint) || (eraseTarget === "pen" && !isPaint);
            return !shouldErase || !near(segment);
          });
          const paintStrokes = eraseTarget === "pen" ? (current.paintStrokes ?? []) : (current.paintStrokes ?? []).filter((segment: Segment) => !near(segment));
          emit({ ...current, strokes, paintStrokes });
        } else if (tool === "paint") {
          const paintStrokes = [...(current.paintStrokes ?? []), ...pending.current];
          emit({ ...current, paintStrokes });
        } else {
          const next = [...(current.strokes ?? []), ...pending.current];
          emit({ ...current, strokes: next });
        }
      }
      pending.current = [];
      setLiveSegments([]);
    },
    onPanResponderTerminate: () => { pending.current = []; pointerStart.current = null; panStart.current = null; setLiveSegments([]); },
  }), [disabled, canvasWidth, penColor, penWidth, penOpacity, tool, labelText, magnify, eraseTarget]);

  const isWebDrawing=(drawing:any)=>drawing?.coordinateSpace==="web-1200x700"||[...(drawing?.strokes??[]),...(drawing?.paintStrokes??[]),...(drawing?.mediaStrokes??[]),...(drawing?.pointers??[]),...(drawing?.labels??[]),...(drawing?.ticks??[])].some((segment:any)=>Number(segment.x)>320||Number(segment.y)>220||Number(segment.px)>320||Number(segment.py)>220);
  const scaleSegment=(segment:Segment,enabled:boolean):Segment=>enabled?({...segment,x:Number(segment.x)*320/1200,y:Number(segment.y)*220/700,px:Number(segment.px??segment.x)*320/1200,py:Number(segment.py??segment.y)*220/700,width:Number(segment.width??3)*0.29}):segment;
  const scalePointer=(item:PointerMark,enabled:boolean):PointerMark=>enabled?({...item,x:Number(item.x)*320/1200,y:Number(item.y)*220/700,length:Number(item.length??45)*0.29,thickness:Number(item.thickness??3)*0.29}):item;
  const scaleLabel=(item:LabelMark,enabled:boolean):LabelMark=>enabled?({...item,x:Number(item.x)*320/1200,y:Number(item.y)*220/700,fontSize:Number(item.fontSize??16)*0.29}):item;
  const backgroundScale=isWebDrawing(backgroundDrawing);
  const backgroundTeacherScale=isWebDrawing(backgroundDrawing?.teacherDrawing);
  const teacherScale=isWebDrawing(value?.teacherDrawing);
  const backgroundAllSegments=backgroundDrawing?.strokes??[];
  const backgroundSegments=backgroundAllSegments.filter(segment=>segment.tool!=="paint").map(segment=>scaleSegment(segment,backgroundScale));
  const backgroundPaintSegments=[...(backgroundDrawing?.paintStrokes??[]),...backgroundAllSegments.filter(segment=>segment.tool==="paint")].map(segment=>scaleSegment(segment,backgroundScale));
  const backgroundPointers=(backgroundDrawing?.pointers??[]).map(item=>scalePointer(item,backgroundScale));
  const backgroundLabels=(backgroundDrawing?.labels??[]).map(item=>scaleLabel(item,backgroundScale));
  const backgroundTeacherAll=backgroundDrawing?.teacherDrawing?.strokes??[];
  const backgroundTeacherSegments=backgroundTeacherAll.filter(segment=>segment.tool!=="paint").map(segment=>scaleSegment(segment,backgroundTeacherScale));
  const backgroundTeacherPaint=[...(backgroundDrawing?.teacherDrawing?.paintStrokes??[]),...backgroundTeacherAll.filter(segment=>segment.tool==="paint")].map(segment=>scaleSegment(segment,backgroundTeacherScale));
  const backgroundTeacherPointers=(backgroundDrawing?.teacherDrawing?.pointers??[]).map(item=>scalePointer(item,backgroundTeacherScale));
  const backgroundTeacherLabels=(backgroundDrawing?.teacherDrawing?.labels??[]).map(item=>scaleLabel(item,backgroundTeacherScale));
  const teacherAllSegments = value?.teacherDrawing?.strokes ?? [];
  const teacherSegments = teacherAllSegments.filter(segment => segment.tool !== "paint").map(segment=>scaleSegment(segment,teacherScale));
  const teacherPaintSegments = [...(value?.teacherDrawing?.paintStrokes ?? []), ...teacherAllSegments.filter(segment => segment.tool === "paint")].map(segment=>scaleSegment(segment,teacherScale));
  const savedAllSegments = value?.strokes ?? [];
  const savedSegments = savedAllSegments.filter(segment => segment.tool !== "paint");
  const savedPaintSegments = [...(value?.paintStrokes ?? []), ...savedAllSegments.filter(segment => segment.tool === "paint")];
  const savedPointers = value?.pointers ?? [];
  const savedLabels = value?.labels ?? [];
  const savedMediaStrokes=value?.mediaStrokes??[];
  const savedTicks=value?.ticks??[];
  const pathFor = (segment: Segment) => `M ${segment.px} ${segment.py} L ${segment.x} ${segment.y}`;
  const pointerPath = (item: PointerMark) => {
    const x=Number(item.x), y=Number(item.y), length=Number(item.length||45), angle=Number(item.angle||0);
    const ex=x+Math.cos(angle)*length, ey=y+Math.sin(angle)*length, head=10;
    return `M ${x} ${y} L ${ex} ${ey} M ${ex} ${ey} L ${ex-Math.cos(angle-0.55)*head} ${ey-Math.sin(angle-0.55)*head} M ${ex} ${ey} L ${ex-Math.cos(angle+0.55)*head} ${ey-Math.sin(angle+0.55)*head}`;
  };
  const undo = () => {
    if (disabled || !undoStack.current.length) return;
    redoStack.current.push(cloneDrawing(valueRef.current));
    const previous = undoStack.current.pop()!;
    onChange(previous);
  };
  const redo = () => {
    if (disabled || !redoStack.current.length) return;
    undoStack.current.push(cloneDrawing(valueRef.current));
    const next = redoStack.current.pop()!;
    onChange(next);
  };
  const clearDrawing = () => {
    if (disabled || (!savedSegments.length && !savedPaintSegments.length && !savedMediaStrokes.length && !savedTicks.length && !savedPointers.length && !savedLabels.length)) return;
    remember();
    onChange({ ...(value ?? {}), strokes: [], paintStrokes: [], mediaStrokes: [], ticks: [], pointers: [], labels: [] });
  };
  const chooseTool = (next: Tool) => setTool(next);

  return <View style={{ marginTop: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: "hidden", backgroundColor: "#fff" }}>
    <View style={{ padding: 10, backgroundColor: "#f8fafc" }}><Text style={{ color: "#334155", fontSize: 12, fontWeight: "600" }}>{label||"Drawing answer · Finger or stylus"}</Text></View>
    {!disabled && <View style={{ paddingHorizontal: 10, paddingTop: 10, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        {PALETTE.map(color => <TouchableOpacity key={color} accessibilityRole="button" accessibilityLabel={`Pen color ${color}`} onPress={() => setPenColor(color)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, borderWidth: penColor === color ? 3 : 1, borderColor: penColor === color ? "#0f172a" : "#cbd5e1" }} />)}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
        {([{id:"pen",label:"Pen"},{id:"paint",label:"Paint"},{id:"eraser",label:"Eraser"},{id:"pointer",label:"Arrow"},{id:"text",label:"Text"},{id:"tick",label:"✓ +1 mark"},{id:"select",label:"Stop tool"}] as {id:Tool;label:string}[]).map(item => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={item.label+" drawing tool"} onPress={() => chooseTool(item.id)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: tool === item.id ? colors.primary : "#e2e8f0" }}><Text style={{ color: tool === item.id ? "#fff" : "#334155", fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}
      </View>
      {tool === "eraser" && <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}><Text style={{ color: "#64748b", fontSize: 12 }}>Erase</Text>{([{value:"both",label:"Both"},{value:"pen",label:"Pen only"},{value:"paint",label:"Paint only"}] as const).map(item => <TouchableOpacity key={item.value} onPress={() => setEraseTarget(item.value)} style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: eraseTarget === item.value ? colors.primary : "#e2e8f0" }}><Text style={{ color: eraseTarget === item.value ? "#fff" : "#334155", fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}</View>}
      {tool === "text" && <TextInput accessibilityLabel="Drawing text label" value={labelText} onChangeText={setLabelText} placeholder="Enter label, then tap the drawing" placeholderTextColor="#64748b" style={{ borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 8, color: "#111827" }} />}
      {editableTickMarks && savedTicks.length > 0 && <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, padding: 8, borderRadius: 8, backgroundColor: "#ecfdf5" }}><Text style={{ color: "#166534", fontSize: 12, fontWeight: "700" }}>Green tick marks</Text>{savedTicks.map((tick,index)=><View key={"tick-mark-"+index} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ color: "#16a34a", fontSize: 20, fontWeight: "900" }}>✓</Text><TextInput accessibilityLabel={"Mark value for tick "+(index+1)} editable={!disabled} keyboardType="decimal-pad" value={String(tick.mark??1)} onChangeText={raw=>{const mark=Number(raw);if(raw!==""&&(!Number.isFinite(mark)||mark<0||mark>10000))return;const current=valueRef.current;emit({...current,ticks:(current.ticks??[]).map((item,itemIndex)=>itemIndex===index?{...item,mark:raw}:item)});}} style={{ width: 54, borderWidth: 1, borderColor: "#86efac", borderRadius: 6, padding: 5, color: "#14532d", backgroundColor: "#fff", textAlign: "center" }}/></View>)}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <Text style={{ color: "#64748b", fontSize: 12 }}>Size</Text>
        {[2, 4, 7].map(width => <TouchableOpacity key={width} onPress={() => setPenWidth(width)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: penWidth === width ? colors.primary : "#e2e8f0" }}><Text style={{ color: penWidth === width ? "#fff" : "#334155", fontSize: 12 }}>{width}px</Text></TouchableOpacity>)}
        <Text style={{ color: "#64748b", fontSize: 12 }}>Opacity</Text>
        {([{value:0.5,label:"50%"},{value:0.75,label:"75%"},{value:1,label:"100%"}]).map(item => <TouchableOpacity key={item.value} onPress={() => setPenOpacity(item.value)} style={{ paddingHorizontal: 8, paddingVertical: 7, borderRadius: 8, backgroundColor: penOpacity === item.value ? colors.primary : "#e2e8f0" }}><Text style={{ color: penOpacity === item.value ? "#fff" : "#334155", fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open magnifier controls" onPress={()=>setMagnifierOpen(open=>!open)} style={{width:42,height:42,minWidth:42,minHeight:42,borderRadius:21,backgroundColor:"transparent",borderWidth:0,alignItems:"center",justifyContent:"center"}}><View style={{width:2,height:2,borderRadius:1,backgroundColor:"transparent"}} /></TouchableOpacity>{magnifierOpen&&<View style={{flexDirection:"row",alignItems:"center",gap:7,paddingHorizontal:9,paddingVertical:7,borderRadius:24,backgroundColor:"#fff",borderWidth:1,borderColor:"#cbd5e1"}}><View style={{width:42,height:42,borderRadius:21,backgroundColor:"#f1f5f9",borderWidth:1,borderColor:"#cbd5e1",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:11,fontWeight:"700",color:"#334155"}}>{magnify.toFixed(1)}×</Text></View><TouchableOpacity accessibilityLabel="Decrease magnification" onPress={()=>setMagnify(v=>Math.max(1,Math.round((v-.25)*100)/100))} style={{padding:7}}><Text style={{fontSize:17,color:"#334155"}}>−</Text></TouchableOpacity><TouchableOpacity accessibilityLabel="Increase magnification" onPress={()=>setMagnify(v=>Math.min(actionZoomLimit,Math.round((v+.25)*100)/100))} style={{padding:7}}><Text style={{fontSize:17,color:"#334155"}}>+</Text></TouchableOpacity><TouchableOpacity onPress={()=>setMagnify(1)}><Text style={{fontSize:11,color:"#334155"}}>Reset</Text></TouchableOpacity></View>}
        <TouchableOpacity accessibilityRole="button" onPress={undo} disabled={!undoStack.current.length} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: undoStack.current.length ? 1 : 0.5 }}><Text style={{ color: "#334155", fontSize: 12 }}>Undo</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={redo} disabled={!redoStack.current.length} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: redoStack.current.length ? 1 : 0.5 }}><Text style={{ color: "#334155", fontSize: 12 }}>Redo</Text></TouchableOpacity>
      </View>
    </View>}
    <View style={{ height: 220 }} onLayout={event => setCanvasWidth(Math.max(1,event.nativeEvent.layout.width))} {...responder.panHandlers}>
      <Svg width="100%" height="220" viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}>
        {backgroundTeacherPaint.map((segment,index)=><Path key={`bgtpnt${index}`} d={pathFor(segment)} stroke={segment.color||"#64748b"} strokeWidth={segment.width||10} strokeLinecap="round" opacity={segment.opacity??0.4} fill="none"/>)}
        {backgroundTeacherSegments.map((segment,index)=><Path key={`bgt${index}`} d={pathFor(segment)} stroke={segment.color||"#64748b"} strokeWidth={segment.width||2} strokeLinecap="round" opacity={segment.opacity??0.65} fill="none"/>)}
        {backgroundTeacherPointers.map((item,index)=><Path key={`bgtp${index}`} d={pointerPath(item)} stroke={item.color||"#64748b"} strokeWidth={item.thickness||2} opacity={0.65} fill="none"/>)}
        {backgroundTeacherLabels.map((item,index)=><SvgText key={`bgtl${index}`} x={item.x} y={item.y} fill={item.color||"#64748b"} opacity={0.65} fontSize={item.fontSize||14}>{item.text}</SvgText>)}
        {backgroundPaintSegments.map((segment,index)=><Path key={`bgpnt${index}`} d={pathFor(segment)} stroke={segment.color||"#d97706"} strokeWidth={segment.width||10} strokeLinecap="round" opacity={segment.opacity??0.4} fill="none"/>)}
        {backgroundSegments.map((segment,index)=><Path key={`bg${index}`} d={pathFor(segment)} stroke={segment.color||"#111827"} strokeWidth={segment.width||3} strokeLinecap="round" opacity={segment.opacity??1} fill="none"/>)}
        {backgroundPointers.map((item,index)=><Path key={`bgp${index}`} d={pointerPath(item)} stroke={item.color||"#111827"} strokeWidth={item.thickness||3} opacity={item.opacity??1} fill="none"/>)}
        {backgroundLabels.map((item,index)=><SvgText key={`bgl${index}`} x={item.x} y={item.y} fill={item.color||"#111827"} opacity={item.opacity??1} fontSize={item.fontSize||16}>{item.text}</SvgText>)}
        {teacherPaintSegments.map((segment, index) => <Path key={`tpnt${index}`} d={pathFor(segment)} stroke={segment.color || "#d97706"} strokeWidth={segment.width || 10} strokeLinecap="round" opacity={segment.opacity ?? 0.4} fill="none" />)}
        {teacherSegments.map((segment, index) => <Path key={`t${index}`} d={pathFor(segment)} stroke={segment.color || "#64748b"} strokeWidth={segment.width || 2} strokeLinecap="round" fill="none" opacity={0.65} />)}
        {(value?.teacherDrawing?.pointers ?? []).map((item, index) => <Path key={`tp${index}`} d={pointerPath(scalePointer(item,teacherScale))} stroke={item.color || "#64748b"} strokeWidth={item.thickness || 2} opacity={0.65} fill="none" />)}
        {(value?.teacherDrawing?.labels ?? []).map((item, index) => <SvgText key={`tl${index}`} x={scaleLabel(item,teacherScale).x} y={scaleLabel(item,teacherScale).y} fill={item.color || "#64748b"} opacity={0.65} fontSize={scaleLabel(item,teacherScale).fontSize || 14}>{item.text}</SvgText>)}
        {savedMediaStrokes.map((segment,index)=><Path key={`media${index}`} d={pathFor(segment)} stroke={segment.color||"#dc2626"} strokeWidth={segment.width||4} strokeLinecap="round" opacity={segment.opacity??0.95} fill="none"/>)}
        {savedTicks.map((tick,index)=><SvgText key={`tick${index}`} x={Math.max(0,Math.min(320,(tick.x/1200)*320))} y={Math.max(0,Math.min(220,(tick.y/700)*220))} fill={tick.color||"#16a34a"} opacity={tick.opacity??0.9} fontSize={Math.max(18,tick.size??28)} fontWeight="bold">✓ {tick.mark??1}</SvgText>)}
        {savedPaintSegments.map((segment, index) => <Path key={`pnt${index}`} d={pathFor(segment)} stroke={segment.color || "#d97706"} strokeWidth={segment.width || 10} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 0.4} fill="none" />)}
        {savedSegments.map((segment, index) => <Path key={`s${index}`} d={pathFor(segment)} stroke={segment.color || "#111827"} strokeWidth={segment.width || 3} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 1} fill="none" />)}
        {savedPointers.map(item => <Path key={item.id} d={pointerPath(item)} stroke={item.color || "#111827"} strokeWidth={item.thickness || 3} opacity={item.opacity ?? 1} fill="none" />)}
        {savedLabels.map(item => <SvgText key={item.id} x={item.x} y={item.y} fill={item.color || "#111827"} opacity={item.opacity ?? 1} fontSize={item.fontSize || 16}>{item.text}</SvgText>)}
        {liveSegments.map((segment, index) => <Path key={`l${index}`} d={pathFor(segment)} stroke={segment.color || "#111827"} strokeWidth={segment.width || 3} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 1} fill="none" />)}
      </Svg>
    </View>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 10, borderTopWidth: 1, borderTopColor: "#e2e8f0", gap: 8 }}>
      <Text style={{ color: "#64748b", fontSize: 11, flex: 1 }}>{savedSegments.length + savedPaintSegments.length + savedMediaStrokes.length ? `${savedSegments.length + savedPaintSegments.length + savedMediaStrokes.length} stroke segments saved` : savedPointers.length || savedLabels.length || savedTicks.length ? `${savedPointers.length} arrows · ${savedLabels.length} labels · ${savedTicks.length} checks` : "No drawing yet"}</Text>
      <TouchableOpacity disabled={disabled || (!savedSegments.length && !savedPaintSegments.length && !savedMediaStrokes.length && !savedTicks.length && !savedPointers.length && !savedLabels.length)} onPress={clearDrawing} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: disabled || (!savedSegments.length && !savedPaintSegments.length && !savedMediaStrokes.length && !savedTicks.length && !savedPointers.length && !savedLabels.length) ? 0.5 : 1 }}>
        <Text style={{ color: "#334155", fontSize: 12, fontWeight: "600" }}>Clear drawing</Text>
      </TouchableOpacity>
    </View>
  </View>;
}</TouchableOpacity>)}
      </View>
      {tool === "eraser" && <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}><Text style={{ color: "#64748b", fontSize: 12 }}>Erase</Text>{([{value:"both",label:"Both"},{value:"pen",label:"Pen only"},{value:"paint",label:"Paint only"}] as const).map(item => <TouchableOpacity key={item.value} onPress={() => setEraseTarget(item.value)} style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: eraseTarget === item.value ? colors.primary : "#e2e8f0" }}><Text style={{ color: eraseTarget === item.value ? "#fff" : "#334155", fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}</View>}
      {tool === "text" && <TextInput accessibilityLabel="Drawing text label" value={labelText} onChangeText={setLabelText} placeholder="Enter label, then tap the drawing" placeholderTextColor="#64748b" style={{ borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 8, color: "#111827" }} />}
      {editableTickMarks && savedTicks.length > 0 && <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, padding: 8, borderRadius: 8, backgroundColor: "#ecfdf5" }}><Text style={{ color: "#166534", fontSize: 12, fontWeight: "700" }}>Green tick marks</Text>{savedTicks.map((tick,index)=><View key={"tick-mark-"+index} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ color: "#16a34a", fontSize: 20, fontWeight: "900" }}>✓</Text><TextInput accessibilityLabel={"Mark value for tick "+(index+1)} editable={!disabled} keyboardType="decimal-pad" value={String(tick.mark??1)} onChangeText={raw=>{const mark=Number(raw);if(raw!==""&&(!Number.isFinite(mark)||mark<0||mark>10000))return;const current=valueRef.current;emit({...current,ticks:(current.ticks??[]).map((item,itemIndex)=>itemIndex===index?{...item,mark:raw}:item)});}} style={{ width: 54, borderWidth: 1, borderColor: "#86efac", borderRadius: 6, padding: 5, color: "#14532d", backgroundColor: "#fff", textAlign: "center" }}/></View>)}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <Text style={{ color: "#64748b", fontSize: 12 }}>Size</Text>
        {[2, 4, 7].map(width => <TouchableOpacity key={width} onPress={() => setPenWidth(width)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: penWidth === width ? colors.primary : "#e2e8f0" }}><Text style={{ color: penWidth === width ? "#fff" : "#334155", fontSize: 12 }}>{width}px</Text></TouchableOpacity>)}
        <Text style={{ color: "#64748b", fontSize: 12 }}>Opacity</Text>
        {([{value:0.5,label:"50%"},{value:0.75,label:"75%"},{value:1,label:"100%"}]).map(item => <TouchableOpacity key={item.value} onPress={() => setPenOpacity(item.value)} style={{ paddingHorizontal: 8, paddingVertical: 7, borderRadius: 8, backgroundColor: penOpacity === item.value ? colors.primary : "#e2e8f0" }}><Text style={{ color: penOpacity === item.value ? "#fff" : "#334155", fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open magnifier controls" onPress={()=>setMagnifierOpen(open=>!open)} style={{width:42,height:42,minWidth:42,minHeight:42,borderRadius:21,backgroundColor:"#f1f5f9",borderWidth:1,borderColor:"#cbd5e1",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:20,color:"#334155"}}>⌕</Text></TouchableOpacity>{magnifierOpen&&<View style={{flexDirection:"row",alignItems:"center",gap:7,paddingHorizontal:9,paddingVertical:7,borderRadius:24,backgroundColor:"#fff",borderWidth:1,borderColor:"#cbd5e1"}}><View style={{width:42,height:42,borderRadius:21,backgroundColor:"#f1f5f9",borderWidth:1,borderColor:"#cbd5e1",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:11,fontWeight:"700",color:"#334155"}}>{magnify.toFixed(1)}×</Text></View><TouchableOpacity accessibilityLabel="Decrease magnification" onPress={()=>setMagnify(v=>Math.max(1,Math.round((v-.25)*100)/100))} style={{padding:7}}><Text style={{fontSize:17,color:"#334155"}}>−</Text></TouchableOpacity><TouchableOpacity accessibilityLabel="Increase magnification" onPress={()=>setMagnify(v=>Math.min(actionZoomLimit,Math.round((v+.25)*100)/100))} style={{padding:7}}><Text style={{fontSize:17,color:"#334155"}}>+</Text></TouchableOpacity><TouchableOpacity onPress={()=>setMagnify(1)}><Text style={{fontSize:11,color:"#334155"}}>Reset</Text></TouchableOpacity></View>}
        <TouchableOpacity accessibilityRole="button" onPress={undo} disabled={!undoStack.current.length} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: undoStack.current.length ? 1 : 0.5 }}><Text style={{ color: "#334155", fontSize: 12 }}>Undo</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={redo} disabled={!redoStack.current.length} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: redoStack.current.length ? 1 : 0.5 }}><Text style={{ color: "#334155", fontSize: 12 }}>Redo</Text></TouchableOpacity>
      </View>
    </View>}
    <View style={{ height: 220 }} onLayout={event => setCanvasWidth(Math.max(1,event.nativeEvent.layout.width))} {...responder.panHandlers}>
      <Svg width="100%" height="220" viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}>
        {backgroundTeacherPaint.map((segment,index)=><Path key={`bgtpnt${index}`} d={pathFor(segment)} stroke={segment.color||"#64748b"} strokeWidth={segment.width||10} strokeLinecap="round" opacity={segment.opacity??0.4} fill="none"/>)}
        {backgroundTeacherSegments.map((segment,index)=><Path key={`bgt${index}`} d={pathFor(segment)} stroke={segment.color||"#64748b"} strokeWidth={segment.width||2} strokeLinecap="round" opacity={segment.opacity??0.65} fill="none"/>)}
        {backgroundTeacherPointers.map((item,index)=><Path key={`bgtp${index}`} d={pointerPath(item)} stroke={item.color||"#64748b"} strokeWidth={item.thickness||2} opacity={0.65} fill="none"/>)}
        {backgroundTeacherLabels.map((item,index)=><SvgText key={`bgtl${index}`} x={item.x} y={item.y} fill={item.color||"#64748b"} opacity={0.65} fontSize={item.fontSize||14}>{item.text}</SvgText>)}
        {backgroundPaintSegments.map((segment,index)=><Path key={`bgpnt${index}`} d={pathFor(segment)} stroke={segment.color||"#d97706"} strokeWidth={segment.width||10} strokeLinecap="round" opacity={segment.opacity??0.4} fill="none"/>)}
        {backgroundSegments.map((segment,index)=><Path key={`bg${index}`} d={pathFor(segment)} stroke={segment.color||"#111827"} strokeWidth={segment.width||3} strokeLinecap="round" opacity={segment.opacity??1} fill="none"/>)}
        {backgroundPointers.map((item,index)=><Path key={`bgp${index}`} d={pointerPath(item)} stroke={item.color||"#111827"} strokeWidth={item.thickness||3} opacity={item.opacity??1} fill="none"/>)}
        {backgroundLabels.map((item,index)=><SvgText key={`bgl${index}`} x={item.x} y={item.y} fill={item.color||"#111827"} opacity={item.opacity??1} fontSize={item.fontSize||16}>{item.text}</SvgText>)}
        {teacherPaintSegments.map((segment, index) => <Path key={`tpnt${index}`} d={pathFor(segment)} stroke={segment.color || "#d97706"} strokeWidth={segment.width || 10} strokeLinecap="round" opacity={segment.opacity ?? 0.4} fill="none" />)}
        {teacherSegments.map((segment, index) => <Path key={`t${index}`} d={pathFor(segment)} stroke={segment.color || "#64748b"} strokeWidth={segment.width || 2} strokeLinecap="round" fill="none" opacity={0.65} />)}
        {(value?.teacherDrawing?.pointers ?? []).map((item, index) => <Path key={`tp${index}`} d={pointerPath(scalePointer(item,teacherScale))} stroke={item.color || "#64748b"} strokeWidth={item.thickness || 2} opacity={0.65} fill="none" />)}
        {(value?.teacherDrawing?.labels ?? []).map((item, index) => <SvgText key={`tl${index}`} x={scaleLabel(item,teacherScale).x} y={scaleLabel(item,teacherScale).y} fill={item.color || "#64748b"} opacity={0.65} fontSize={scaleLabel(item,teacherScale).fontSize || 14}>{item.text}</SvgText>)}
        {savedMediaStrokes.map((segment,index)=><Path key={`media${index}`} d={pathFor(segment)} stroke={segment.color||"#dc2626"} strokeWidth={segment.width||4} strokeLinecap="round" opacity={segment.opacity??0.95} fill="none"/>)}
        {savedTicks.map((tick,index)=><SvgText key={`tick${index}`} x={Math.max(0,Math.min(320,(tick.x/1200)*320))} y={Math.max(0,Math.min(220,(tick.y/700)*220))} fill={tick.color||"#16a34a"} opacity={tick.opacity??0.9} fontSize={Math.max(18,tick.size??28)} fontWeight="bold">✓ {tick.mark??1}</SvgText>)}
        {savedPaintSegments.map((segment, index) => <Path key={`pnt${index}`} d={pathFor(segment)} stroke={segment.color || "#d97706"} strokeWidth={segment.width || 10} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 0.4} fill="none" />)}
        {savedSegments.map((segment, index) => <Path key={`s${index}`} d={pathFor(segment)} stroke={segment.color || "#111827"} strokeWidth={segment.width || 3} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 1} fill="none" />)}
        {savedPointers.map(item => <Path key={item.id} d={pointerPath(item)} stroke={item.color || "#111827"} strokeWidth={item.thickness || 3} opacity={item.opacity ?? 1} fill="none" />)}
        {savedLabels.map(item => <SvgText key={item.id} x={item.x} y={item.y} fill={item.color || "#111827"} opacity={item.opacity ?? 1} fontSize={item.fontSize || 16}>{item.text}</SvgText>)}
        {liveSegments.map((segment, index) => <Path key={`l${index}`} d={pathFor(segment)} stroke={segment.color || "#111827"} strokeWidth={segment.width || 3} strokeLinecap="round" strokeLinejoin="round" opacity={segment.opacity ?? 1} fill="none" />)}
      </Svg>
    </View>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 10, borderTopWidth: 1, borderTopColor: "#e2e8f0", gap: 8 }}>
      <Text style={{ color: "#64748b", fontSize: 11, flex: 1 }}>{savedSegments.length + savedPaintSegments.length + savedMediaStrokes.length ? `${savedSegments.length + savedPaintSegments.length + savedMediaStrokes.length} stroke segments saved` : savedPointers.length || savedLabels.length || savedTicks.length ? `${savedPointers.length} arrows · ${savedLabels.length} labels · ${savedTicks.length} checks` : "No drawing yet"}</Text>
      <TouchableOpacity disabled={disabled || (!savedSegments.length && !savedPaintSegments.length && !savedMediaStrokes.length && !savedTicks.length && !savedPointers.length && !savedLabels.length)} onPress={clearDrawing} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: "#e2e8f0", opacity: disabled || (!savedSegments.length && !savedPaintSegments.length && !savedMediaStrokes.length && !savedTicks.length && !savedPointers.length && !savedLabels.length) ? 0.5 : 1 }}>
        <Text style={{ color: "#334155", fontSize: 12, fontWeight: "600" }}>Clear drawing</Text>
      </TouchableOpacity>
    </View>
  </View>;
}
