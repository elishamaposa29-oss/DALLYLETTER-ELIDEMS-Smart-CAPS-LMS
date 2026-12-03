import { Feather } from "@expo/vector-icons";
import { getApiUrl } from "@workspace/api-client-react";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
type QueueItem=Record<string,any>&{id:number;type?:string;title?:string;href?:string};
export default function ManagerReviewQueueMobile(){
 const colors=useColors();const {token}=useAuth();
 const [data,setData]=useState<any>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 const load=useCallback(async()=>{if(!token){setLoading(false);return;}setLoading(true);setError("");try{const response=await fetch(getApiUrl("/api/manager/dashboard"),{headers:{Authorization:"Bearer "+token},cache:"no-store"});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||"Could not load review queue.");setData(body);}catch(e){setError(e instanceof Error?e.message:"Could not load review queue.");}finally{setLoading(false);}},[token]);
 useEffect(()=>{void load();},[load]);
 const rows:QueueItem[]=Array.isArray(data?.reviewQueue)?data.reviewQueue:[];
 const counts=data?.reviewCounts||{};
 const open=(row:QueueItem)=>{
  const target=String(row.href||"").toLowerCase(),type=String(row.type||"").toLowerCase();
  if(type==="teacher_application"||target.includes("teacher-cv")){
    const match=String(row.href||"").match(/[?&]teacherId=([0-9]+)/i);
    router.push({pathname:"/(manager)/teacher-cv-workspace",params:match?{teacherId:match[1]}:{}} as any);
  } else if(type==="transfer_request"||target.includes("transfer"))router.push("/(manager)/transfer-requests" as any);
  else if(type==="academic_report"||target.includes("reports/review"))router.push("/(manager)/academic-reports" as any);
  else if(type==="achievement_award"||type.includes("award")||target.includes("achievement"))router.push("/(manager)/achievement-recommendations" as any);
  else if(type==="qualification_verification"||target.includes("qualifications"))router.push("/(manager)/qualifications" as any);
  else if(type==="content_moderation"||type.includes("moderation")||target.includes("safety"))router.push("/(manager)/safety" as any);
  else router.push({pathname:"/operations",params:{tab:"notifications"}} as any);
 };
 const card={backgroundColor:colors.card,borderColor:colors.border,borderWidth:1,borderRadius:13,padding:13,gap:7} as const;
 return <View style={{flex:1,backgroundColor:colors.background}}>
  <View style={{backgroundColor:"#0B1E3A",padding:18,paddingTop:22,borderBottomWidth:1,borderBottomColor:"rgba(231,198,108,.35)"}}><Text style={{color:"#E7C66C",fontSize:11,fontWeight:"900",letterSpacing:1}}>MANAGEMENT WORKSPACE</Text><Text style={{color:"#fff",fontSize:23,fontWeight:"900",marginTop:4}}>Review Queue</Text><Text style={{color:"rgba(255,255,255,.75)",fontSize:12,marginTop:5}}>Alerts, transfer requests, reports, awards, moderation and staff applications assigned to your role.</Text></View>
  <ScrollView contentContainerStyle={{padding:14,paddingBottom:100,gap:10}}>
   <View style={[card,{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}]}><Text style={{color:colors.foreground,fontWeight:"800"}}>{rows.length} items requiring attention</Text><TouchableOpacity disabled={loading} onPress={()=>void load()} style={{padding:9,borderRadius:8,backgroundColor:colors.primary}}><Text style={{color:"#fff",fontWeight:"800"}}>{loading?"Loading…":"Refresh"}</Text></TouchableOpacity></View>
   {!!error&&<View style={[card,{borderColor:colors.destructive}]}><Text style={{color:colors.destructive}}>{error}</Text></View>}
   <View style={[card,{flexDirection:"row",flexWrap:"wrap"}]}>{[["All items",rows.length],["Transfers",counts.transferRequests??0],["Report reviews",counts.performanceReports??0],["Award recommendations",counts.awardRecommendations??0],["Qualification reviews",counts.qualificationVerifications??0],["Open alerts",counts.alerts??0],["Content moderation",counts.contentFlags??0],["Teacher applications",counts.teacherApplications??0]].map(([label,value])=><View key={String(label)} style={{minWidth:"42%",flexGrow:1,padding:9,borderRadius:9,backgroundColor:colors.surfaceRaised}}><Text style={{fontSize:20,fontWeight:"900",color:colors.primary}}>{String(value)}</Text><Text style={{fontSize:11,color:colors.mutedForeground}}>{String(label)}</Text></View>)}</View>
   {loading?<View style={card}><ActivityIndicator color={colors.primary}/><Text style={{color:colors.mutedForeground}}>Loading assigned reviews…</Text></View>:rows.length===0?<View style={card}><Feather name="check-circle" size={26} color={colors.success}/><Text style={{color:colors.foreground,fontWeight:"800"}}>Nothing waiting for review</Text><Text style={{color:colors.mutedForeground}}>No open alerts or pending reviews are currently assigned to your account.</Text></View>:rows.map((row,index)=><View key={String(row.id||index)} style={card}>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:7,alignItems:"center"}}><Text style={{color:colors.foreground,fontWeight:"900",flex:1}}>{row.title||"Review item"}</Text><Text style={{fontSize:10,color:colors.primary,fontWeight:"900",textTransform:"uppercase"}}>{String(row.type||"review").replace(/_/g," ")}</Text></View>
    <Text style={{color:colors.mutedForeground,fontSize:12}}>{row.learnerName||"Platform"} · {row.description||"No additional description"}</Text>
    {row.type==="teacher_application"?<Text style={{color:colors.mutedForeground,fontSize:11}}>{row.hasCvSubmission?"CV file/form submitted":"Survey-only submission"} · {row.documentCount??0} supporting files · Survey: {row.surveyReviewStatus||"pending"}</Text>:null}
    <Text style={{color:colors.mutedForeground,fontSize:11}}>Created {row.createdAt?new Date(row.createdAt).toLocaleString():"date not recorded"} · Status: {row.status||"pending"}</Text>
    <TouchableOpacity onPress={()=>open(row)} style={{padding:11,borderRadius:9,backgroundColor:colors.primary,alignItems:"center"}}><Text style={{color:"#fff",fontWeight:"800"}}>{row.type==="teacher_application"?"Open full CV & survey":"Open review"}</Text></TouchableOpacity>
   </View>)}
  </ScrollView>
 </View>;
}
