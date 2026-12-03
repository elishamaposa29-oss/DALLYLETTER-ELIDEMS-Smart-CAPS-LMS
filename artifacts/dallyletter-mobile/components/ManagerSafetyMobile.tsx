import { Feather } from "@expo/vector-icons";
import { getApiUrl } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

type Flag = { id:number; contentType:string; contentId:number; contentText?:string|null; reason:string; severity:string; status:string; detectedBy?:string; createdAt?:string; reviewerName?:string|null; reviewNote?:string|null };
type Filter = "all"|"pending"|"reviewed"|"actioned"|"dismissed";
export default function ManagerSafetyMobile(){
 const colors=useColors(); const {user,token}=useAuth();
 const role=String(user?.role||"").toLowerCase().replace(/[ -]+/g,"_");
 const owner=["owner","platform_owner"].includes(role);
 const [permissions,setPermissions]=useState<Record<string,boolean>>({});
 const [permissionReady,setPermissionReady]=useState(owner);
 const [flags,setFlags]=useState<Flag[]>([]);
 const [filter,setFilter]=useState<Filter>("all");
 const [selected,setSelected]=useState<Flag|null>(null);
 const [note,setNote]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const canView=owner||permissions["moderation.view"]===true;
 const canAct=owner||permissions["moderation.action"]===true;
 const canDelete=owner;
 const request=useCallback(async(path:string,init:RequestInit={})=>{
  const headers=new Headers(init.headers); if(token)headers.set("Authorization","Bearer "+token);
  if(init.body&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
  const response=await fetch(getApiUrl(path),{...init,headers,cache:"no-store"});
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body?.error||("Request failed ("+response.status+")"));
  return body;
 },[token]);
 const load=useCallback(async()=>{
  if(!token){setLoading(false);return;}
  setLoading(true);setError("");
  try{
   let grants:Record<string,boolean>={};
   if(!owner){const access=await request("/api/manager-permissions/me");grants=access?.permissions||{};setPermissions(grants);}
   setPermissionReady(true);
   if(owner||grants["moderation.view"]===true){const rows=await request("/api/content-flags");setFlags(Array.isArray(rows)?rows:[]);}
   else setFlags([]);
  }catch(e){setError(e instanceof Error?e.message:"Could not load content safety records.");}
  finally{setLoading(false);}
 },[token,owner,request]);
 useEffect(()=>{void load();},[load]);
 const filtered=useMemo(()=>filter==="all"?flags:flags.filter(flag=>flag.status===filter),[flags,filter]);
 const counts=useMemo(()=>({total:flags.length,pending:flags.filter(f=>f.status==="pending").length,critical:flags.filter(f=>f.severity==="critical").length,high:flags.filter(f=>f.severity==="high").length}),[flags]);
 const review=async(status:"reviewed"|"dismissed"|"actioned")=>{
  if(!selected||!canAct)return;
  setBusy(true);setError("");setNotice("");
  try{await request("/api/content-flags/"+selected.id,{method:"PATCH",body:JSON.stringify({status,reviewNote:note})});setNotice("Flag marked as "+status+".");setSelected(null);setNote("");await load();}
  catch(e){setError(e instanceof Error?e.message:"Could not save moderation decision.");}
  finally{setBusy(false);}
 };
 const remove=(id:number)=>{
  Alert.alert("Delete content flag?","This permanently removes the moderation flag. The original content is not deleted.",[
   {text:"Cancel",style:"cancel"},
   {text:"Delete flag",style:"destructive",onPress:()=>{void (async()=>{
    setBusy(true);setError("");setNotice("");
    try{await request("/api/content-flags/"+id,{method:"DELETE"});setNotice("Flag deleted.");await load();}
    catch(e){setError(e instanceof Error?e.message:"Could not delete flag.");}
    finally{setBusy(false);}
   })();}}
  ]);
 };
 const card={backgroundColor:colors.card,borderColor:colors.border,borderWidth:1,borderRadius:13,padding:13,gap:8} as const;
 const button=(label:string,onPress:()=>void,active=false,disabled=false)=><TouchableOpacity disabled={disabled} onPress={onPress} style={{paddingVertical:9,paddingHorizontal:11,borderRadius:9,borderWidth:1,borderColor:active?colors.primary:colors.border,backgroundColor:active?colors.primary:colors.background,opacity:disabled?0.5:1}}><Text style={{color:active?"#fff":colors.foreground,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
 return <View style={{flex:1,backgroundColor:colors.background}}>
  <View style={{backgroundColor:"#0B1E3A",padding:18,paddingTop:22,borderBottomWidth:1,borderBottomColor:"rgba(231,198,108,.35)"}}><Text style={{color:"#E7C66C",fontSize:11,fontWeight:"900",letterSpacing:1}}>DALLYLETTER ELIDEMS</Text><Text style={{color:"#fff",fontSize:23,fontWeight:"900",marginTop:4}}>Content Safety</Text><Text style={{color:"rgba(255,255,255,.75)",fontSize:12,marginTop:5}}>Review flagged content using the same moderation records and decisions as the web workspace.</Text></View>
  <ScrollView contentContainerStyle={{padding:14,paddingBottom:100,gap:10}}>
   {!!error&&<View style={[card,{borderColor:colors.destructive}]}><Text style={{color:colors.destructive}}>{error}</Text></View>}
   {!!notice&&<View style={card}><Text style={{color:colors.success,fontWeight:"700"}}>{notice}</Text></View>}
   {loading?<View style={card}><ActivityIndicator color={colors.primary}/><Text style={{color:colors.mutedForeground}}>Loading moderation records…</Text></View>:null}
   {permissionReady&&!canView&&!loading?<View style={card}><Text style={{color:colors.foreground,fontWeight:"800"}}>Access not granted</Text><Text style={{color:colors.mutedForeground}}>The Owner must grant Moderation → View flags before this workspace can display reports.</Text></View>:null}
   {canView&&!loading&&<>
    <View style={[card,{flexDirection:"row",flexWrap:"wrap"}]}>
     {([["Total flags",counts.total],["Pending",counts.pending],["Critical",counts.critical],["High severity",counts.high]] as const).map(([label,value])=><View key={label} style={{flexGrow:1,minWidth:"42%",padding:9,backgroundColor:colors.surfaceRaised,borderRadius:9}}><Text style={{fontSize:21,fontWeight:"900",color:colors.primary}}>{value}</Text><Text style={{fontSize:11,color:colors.mutedForeground}}>{label}</Text></View>)}
    </View>
    <View style={[card,{flexDirection:"row",flexWrap:"wrap"}]}>{(["all","pending","reviewed","actioned","dismissed"] as Filter[]).map(item=>button(item==="all"?"All flags":item[0].toUpperCase()+item.slice(1),()=>setFilter(item),filter===item))}{button("Refresh",()=>void load(),false,loading||busy)}</View>
    {filtered.length===0?<View style={card}><Feather name="check-circle" size={25} color={colors.success}/><Text style={{color:colors.foreground,fontWeight:"800"}}>No flagged content</Text><Text style={{color:colors.mutedForeground}}>No items match this filter.</Text></View>:filtered.map(flag=><View key={flag.id} style={[card,{borderColor:flag.severity==="critical"?colors.destructive:flag.severity==="high"?"#d97706":colors.border}]}>
     <View style={{flexDirection:"row",flexWrap:"wrap",gap:7}}><Text style={{color:flag.severity==="critical"?colors.destructive:flag.severity==="high"?"#d97706":colors.primary,fontWeight:"900",fontSize:11}}>{flag.severity.toUpperCase()}</Text><Text style={{color:colors.mutedForeground,fontSize:11}}>· {flag.status} · {flag.contentType} #{flag.contentId}</Text></View>
     <Text style={{color:colors.foreground,fontWeight:"800"}}>{flag.reason}</Text>
     {!!flag.contentText&&<Text style={{color:colors.mutedForeground,fontSize:12,lineHeight:18}}>{flag.contentText.slice(0,500)}</Text>}
     <Text style={{color:colors.mutedForeground,fontSize:11}}>{flag.detectedBy||"Detection source"} · {flag.createdAt?new Date(flag.createdAt).toLocaleString():"Date unavailable"}</Text>
     {!!flag.reviewNote&&<Text style={{color:colors.mutedForeground,fontSize:12}}>Previous note: {flag.reviewNote}</Text>}
     <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
      {flag.status==="pending"&&canAct?button("Review",()=>{setSelected(flag);setNote(flag.reviewNote||"");},true):null}
      {canDelete?button("Delete flag",()=>void remove(flag.id),false,busy):null}
     </View>
    </View>)}
   </>}
   {selected&&<View style={[card,{borderColor:colors.primary}]}>
    <Text style={{color:colors.foreground,fontWeight:"900",fontSize:16}}>Review flag #{selected.id}</Text><Text style={{color:colors.mutedForeground}}>{selected.reason}</Text>
    <TextInput value={note} onChangeText={setNote} multiline placeholder="Optional review note" placeholderTextColor={colors.mutedForeground} style={{minHeight:90,borderWidth:1,borderColor:colors.border,borderRadius:9,padding:11,color:colors.foreground,textAlignVertical:"top"}}/>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{button("Dismiss",()=>void review("dismissed"),false,busy)}{button("Mark reviewed",()=>void review("reviewed"),false,busy)}{button("Take action",()=>void review("actioned"),true,busy)}{button("Cancel",()=>{setSelected(null);setNote("");})}</View>
   </View>}
   {!canAct&&canView?<Text style={{color:colors.mutedForeground,fontSize:12}}>Read-only moderation access. Ask the Owner for Moderation → Action to record a decision.</Text>:null}
  </ScrollView>
 </View>;
}
