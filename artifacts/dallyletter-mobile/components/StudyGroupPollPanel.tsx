import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, Vibration, View } from "react-native";
import { getApiUrl } from "@workspace/api-client-react";
import { UserProfileLink } from "@/components/UserProfileLink";

type Mark = { isCorrect?:boolean; correctLabel?:string|null; correctOptionId?:number|null; correctionNote?:string|null };
type Poll = {
  poll:{id:number;question:string;allowMultiple:boolean;closed:boolean;autoMark?:boolean;correctOptionId?:number|null;canDelete?:boolean;creatorId?:number;creatorName?:string;creatorAvatarUrl?:string|null;creatorRole?:string};
  options:Array<{id:number;label:string;voteCount:number;selected:boolean;correctionNote?:string|null}>;
  totalVotes:number;
  myMark?:Mark|null;
};
type LeaderboardEntry = {rank:number;userId:number|null;name:string;avatarUrl:string|null;answers:string[]};
type Palette = { background:string; card:string; border:string; foreground:string; mutedForeground:string; primary:string };

export function StudyGroupPollPanel({ groupId, token, colors, allowPolls, currentUserId }: { groupId:number|null; token:string|null; colors:Palette; allowPolls?:boolean; currentUserId?:number|null }) {
  const [polls,setPolls]=useState<Poll[]>([]);
  const [loading,setLoading]=useState(false);
  const [composer,setComposer]=useState(false);
  const [question,setQuestion]=useState("");
  const [optionsText,setOptionsText]=useState("Yes\nNo");
  const [autoMark,setAutoMark]=useState(false);
  const [correctOptionIndex,setCorrectOptionIndex]=useState(0);
  const [correctionNotes,setCorrectionNotes]=useState<string[]>([]);
  const [visibleCorrectionNoteIds,setVisibleCorrectionNoteIds]=useState<Record<number,number|null>>({});
  const [marks,setMarks]=useState<Record<number,Mark>>({});
  const [correctionNoteOpenIds,setCorrectionNoteOpenIds]=useState<Record<number,boolean>>({});
  const [selectedAnswers,setSelectedAnswers]=useState<Record<number,number>>({});
  const [votingIds,setVotingIds]=useState<Record<number,boolean>>({});
  const [leaderboardOpenId,setLeaderboardOpenId]=useState<number|null>(null);
  const [leaderboards,setLeaderboards]=useState<Record<number,LeaderboardEntry[]>>({});
  const [leaderboardLoadingId,setLeaderboardLoadingId]=useState<number|null>(null);
  const [error,setError]=useState("");
  const pollsEnabled=allowPolls !== false;
  const optionChoices=optionsText.split("\n").map(x=>x.trim()).filter(Boolean);

  const load=useCallback(async()=>{
    if(!groupId||!token||!pollsEnabled){setPolls([]);return;}
    setLoading(true);
    try{
      const r=await fetch(getApiUrl("/api/chat/groups/"+groupId+"/polls"),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      const data=await r.json().catch(()=>[]);
      if(!r.ok)throw new Error(data?.error||"Polls unavailable");
      setPolls(Array.isArray(data)?data:[]);
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Polls could not be loaded.");}
    finally{setLoading(false);}
  },[groupId,token,pollsEnabled]);

  useEffect(()=>{void load();if(!groupId||!token||!pollsEnabled)return;const timer=setInterval(()=>void load(),10000);return()=>clearInterval(timer);},[load,groupId,token,pollsEnabled]);

  const create=async()=>{
    if(!groupId||!token||!question.trim()||optionChoices.length<2){setError("Enter a question and at least two options.");return;}
    if(autoMark&&correctOptionIndex>=optionChoices.length){setError("Choose the correct answer before publishing.");return;}
    try{
      const r=await fetch(getApiUrl("/api/chat/groups/"+groupId+"/polls"),{
        method:"POST",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({question:question.trim(),options:optionChoices,correctionNotes:optionChoices.map((_,index)=>correctionNotes[index]?.trim()??""),autoMark,correctOption:autoMark?optionChoices[correctOptionIndex]:undefined})
      });
      const data=await r.json().catch(()=>null);
      if(!r.ok)throw new Error(data?.error||"Poll could not be created.");
      setQuestion("");setOptionsText("Yes\nNo");setAutoMark(false);setCorrectOptionIndex(0);setCorrectionNotes([]);setComposer(false);await load();
    }catch(e){setError(e instanceof Error?e.message:"Poll could not be created.");}
  };

  const vote=async(poll:Poll,optionId:number)=>{
    if(!token||votingIds[poll.poll.id])return;
    const selectedIds=poll.poll.allowMultiple
      ? [...poll.options.filter(option=>option.selected&&option.id!==optionId).map(option=>option.id),...(poll.options.some(option=>option.id===optionId&&option.selected)?[]:[optionId])]
      : [optionId];
    if(selectedIds.length===0)return;
    setSelectedAnswers(current=>({...current,[poll.poll.id]:optionId}));
    setMarks(current=>{const next={...current};delete next[poll.poll.id];return next;});
    setCorrectionNoteOpenIds(current=>({...current,[poll.poll.id]:false}));
    setVotingIds(current=>({...current,[poll.poll.id]:true}));
    try{
      const r=await fetch(getApiUrl("/api/chat/polls/"+poll.poll.id+"/vote"),{
        method:"POST",
        headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({optionIds:selectedIds})
      });
      const data=await r.json().catch(()=>null);
      if(!r.ok)throw new Error(data?.error||"Vote not saved");
      if(data?.isCorrect!==undefined || (typeof data?.correctionNote === "string" && data.correctionNote.trim().length > 0)){
        setMarks(current=>({...current,[poll.poll.id]:data}));
        try{Vibration.vibrate(data.isCorrect?[45,35,70]:[110,45,110]);}catch{/* Haptics are optional on unsupported devices. */}
      }
      await load();
    }catch(e){
      setSelectedAnswers(current=>{const next={...current};delete next[poll.poll.id];return next;});
      setMarks(current=>{const next={...current};delete next[poll.poll.id];return next;});
      setError(e instanceof Error?e.message:"Vote could not be saved.");
    }finally{setVotingIds(current=>{const next={...current};delete next[poll.poll.id];return next;});}
  };

  const removePoll=(poll:Poll)=>{
    if(!token||!poll.poll.canDelete)return;
    Alert.alert("Delete group poll","Permanently delete this poll and all submitted votes?",[
      {text:"Cancel",style:"cancel"},
      {text:"Delete",style:"destructive",onPress:()=>{void (async()=>{
        try{
          const r=await fetch(getApiUrl("/api/chat/polls/"+poll.poll.id),{method:"DELETE",headers:{Authorization:"Bearer "+token}});
          if(!r.ok){const data=await r.json().catch(()=>null);throw new Error(data?.error||"Poll deletion failed.");}
          setLeaderboardOpenId(current=>current===poll.poll.id?null:current);
          await load();
        }catch(e){setError(e instanceof Error?e.message:"Poll deletion failed.");}
      })();}}
    ]);
  };

  const toggleLeaderboard=async(pollId:number)=>{
    if(leaderboardOpenId===pollId){setLeaderboardOpenId(null);return;}
    setLeaderboardOpenId(pollId);
    setLeaderboardLoadingId(pollId);
    try{
      const r=await fetch(getApiUrl("/api/chat/polls/"+pollId+"/leaderboard"),{headers:{Authorization:"Bearer "+(token||"")},cache:"no-store"});
      const data=await r.json().catch(()=>null);
      if(!r.ok)throw new Error(data?.error||"Leaderboard could not be loaded.");
      setLeaderboards(current=>({...current,[pollId]:Array.isArray(data?.entries)?data.entries:[]}));
      setError("");
    }catch(e){setError(e instanceof Error?e.message:"Leaderboard could not be loaded.");}
    finally{setLeaderboardLoadingId(null);}
  };

  if(!groupId||!pollsEnabled)return null;
  return <View style={{borderTopWidth:1,borderTopColor:colors.border,paddingHorizontal:14,paddingVertical:10,gap:9,maxHeight:420}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
      <Text style={{fontSize:14,fontWeight:"900",color:colors.foreground}}>📊 Group polls</Text>
      <View style={{flexDirection:"row",gap:8}}>
        <TouchableOpacity onPress={()=>void load()} accessibilityLabel="Refresh polls"><Text style={{fontSize:12,color:colors.primary,fontWeight:"700"}}>Refresh</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setComposer(v=>!v)}><Text style={{fontSize:12,color:colors.primary,fontWeight:"800"}}>{composer?"Close":"Create poll"}</Text></TouchableOpacity>
      </View>
    </View>
    {composer&&<View style={{gap:7,backgroundColor:colors.card,borderWidth:1,borderColor:colors.border,borderRadius:12,padding:10}}>
      <TextInput value={question} onChangeText={setQuestion} placeholder="Ask your group a question" placeholderTextColor={colors.mutedForeground} style={{color:colors.foreground,borderWidth:1,borderColor:colors.border,borderRadius:8,padding:9}}/>
      <TextInput value={optionsText} onChangeText={value=>{setOptionsText(value);setCorrectOptionIndex(0);}} multiline placeholder="One option per line" placeholderTextColor={colors.mutedForeground} style={{color:colors.foreground,borderWidth:1,borderColor:colors.border,borderRadius:8,padding:9,minHeight:56}}/>
      <TouchableOpacity onPress={()=>setAutoMark(value=>!value)} style={{borderWidth:1,borderColor:autoMark?"#15803D":colors.border,borderRadius:8,padding:9}}>
        <Text style={{fontSize:12,fontWeight:"800",color:autoMark?"#15803D":colors.foreground}}>{autoMark?"✓ Automatic marking enabled":"Enable automatic marking"}</Text>
      </TouchableOpacity>
      {autoMark&&<View style={{gap:8,borderWidth:1,borderColor:"#D97706",backgroundColor:"#FFFBEB",borderRadius:9,padding:9}}><Text style={{fontSize:12,fontWeight:"900",color:"#92400E"}}>Optional correction note for each answer</Text>{optionChoices.map((option,index)=><View key={"note-"+index} style={{gap:4}}><Text style={{fontSize:11,fontWeight:"800",color:"#78350F"}}>{option}</Text><TextInput value={correctionNotes[index]??""} onChangeText={value=>setCorrectionNotes(current=>{const next=[...current];next[index]=value;return next;})} multiline placeholder={index===correctOptionIndex?"Enter correction note for a correct answer (optional)":"Type correction note for a wrong answer (optional)"} placeholderTextColor="#A16207" style={{color:"#451A03",backgroundColor:"#fff",borderWidth:1,borderColor:"#FCD34D",borderRadius:7,padding:8,minHeight:42}}/></View>)}</View>}
      {autoMark&&<View style={{gap:5}}><Text style={{fontSize:11,color:colors.mutedForeground}}>Tap the correct answer:</Text>{optionChoices.map((option,index)=><TouchableOpacity key={index+"-"+option} onPress={()=>setCorrectOptionIndex(index)} style={{borderWidth:1,borderColor:correctOptionIndex===index?"#15803D":colors.border,backgroundColor:correctOptionIndex===index?"#DCFCE7":colors.card,borderRadius:8,padding:8}}><Text style={{fontSize:12,color:correctOptionIndex===index?"#166534":colors.foreground,fontWeight:correctOptionIndex===index?"800":"500"}}>{correctOptionIndex===index?"✓ ":""}{option}</Text></TouchableOpacity>)}</View>}
      <TouchableOpacity onPress={()=>void create()} style={{backgroundColor:colors.primary,padding:10,borderRadius:9,alignItems:"center"}}><Text style={{color:"#fff",fontWeight:"800"}}>Publish poll</Text></TouchableOpacity>
    </View>}
    {error!==""&&<Text accessibilityRole="alert" style={{color:"#B91C1C",fontSize:11}}>{error}</Text>}
    {loading&&polls.length===0?<ActivityIndicator color={colors.primary}/>:polls.length===0?<Text style={{fontSize:11,color:colors.mutedForeground}}>No polls yet. Create one to get the group involved.</Text>:<ScrollView style={{maxHeight:320}} nestedScrollEnabled contentContainerStyle={{gap:8}}>{polls.map(item=>{
      const feedback=marks[item.poll.id]??item.myMark??null;
      const selectedId=selectedAnswers[item.poll.id]??item.options.find(option=>option.selected)?.id;
      const correctOptionId=feedback?.correctOptionId??item.poll.correctOptionId;
      const showMark=feedback?.isCorrect!==undefined||(Boolean(item.poll.autoMark)&&correctOptionId!=null&&selectedId!=null);
      const isCorrect=feedback?.isCorrect??selectedId===correctOptionId;
      const entries=leaderboards[item.poll.id]||[];
      return <View key={item.poll.id} style={{backgroundColor:colors.card,borderColor:currentUserId!=null&&Number(item.poll.creatorId)===Number(currentUserId)?"#D97706": "#0284C7",borderWidth:currentUserId!=null&&Number(item.poll.creatorId)===Number(currentUserId)?2:1,borderRadius:12,padding:10,gap:7}}>
        <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8}}><Text style={{fontWeight:"800",fontSize:13,color:colors.foreground,flex:1}}>{item.poll.question}</Text><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{fontSize:10,color:colors.mutedForeground}}>{item.poll.closed?"Closed":"Active"}</Text>{item.poll.canDelete&&<TouchableOpacity onPress={()=>removePoll(item)} accessibilityRole="button" accessibilityLabel="Delete poll"><Text style={{fontSize:10,fontWeight:"800",color:"#B91C1C"}}>Delete</Text></TouchableOpacity>}</View></View>
        {item.options.map(option=>{
          const isSelected=option.selected||selectedId===option.id;
          const isCorrectAnswer=Boolean(item.poll.autoMark)&&showMark&&correctOptionId===option.id;
          const isWrongSelected=Boolean(item.poll.autoMark)&&isSelected&&feedback?.isCorrect===false;
          const isCorrectSelected=Boolean(item.poll.autoMark)&&isSelected&&feedback?.isCorrect===true;
          const borderColor=isCorrectAnswer||isCorrectSelected?"#16A34A":isWrongSelected?"#DC2626":isSelected?colors.primary:colors.border;
          const backgroundColor=isCorrectAnswer||isCorrectSelected?"#DCFCE7":isWrongSelected?"#FEE2E2":colors.background;
          const answerColor=isCorrectAnswer||isCorrectSelected?"#166534":isWrongSelected?"#991B1B":colors.foreground;
          return <View key={option.id} style={{flexDirection:"row",alignItems:"center",gap:5}}><TouchableOpacity disabled={item.poll.closed||Boolean(votingIds[item.poll.id])} onPress={()=>void vote(item,option.id)} style={{flex:1,flexDirection:"row",justifyContent:"space-between",alignItems:"center",borderWidth:1,borderColor,backgroundColor,borderRadius:8,padding:9}}><Text style={{fontSize:12,color:answerColor,flex:1}}>{isSelected?"✓ ":""}{option.label}</Text><Text style={{fontSize:11,color:colors.mutedForeground}}>{option.voteCount}</Text></TouchableOpacity></View>;
        })}
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}><View style={{flex:1,gap:5}}><View style={{alignSelf:"flex-start",flexDirection:"row",alignItems:"center",gap:5,borderWidth:1,borderColor:item.poll.creatorId&&Number(item.poll.creatorId)===Number(currentUserId)?"#D97706":"#7DD3FC",backgroundColor:item.poll.creatorId&&Number(item.poll.creatorId)===Number(currentUserId)?"#FFFBEB":"#F0F9FF",borderRadius:18,paddingHorizontal:7,paddingVertical:4}}><UserProfileLink userId={item.poll.creatorId} name={item.poll.creatorName??"Group member"} avatarUrl={item.poll.creatorAvatarUrl} compact={false} size="sm"/><Text style={{fontSize:10,fontWeight:"800",color:"#334155"}}>’s poll</Text><Text style={{fontSize:9,fontWeight:"900",color:"#64748B",textTransform:"uppercase"}}>{item.poll.creatorRole??"Member"}</Text></View><Text style={{fontSize:10,color:colors.mutedForeground}}>{item.totalVotes} vote{item.totalVotes===1?"":"s"} · {item.poll.allowMultiple?"Multiple choices":"Choose one"}</Text></View><TouchableOpacity onPress={()=>void toggleLeaderboard(item.poll.id)}><Text style={{fontSize:11,fontWeight:"800",color:colors.primary}}>{leaderboardOpenId===item.poll.id?"Hide leaderboard":"Leaderboard"}</Text></TouchableOpacity></View>
        {votingIds[item.poll.id]&&item.poll.autoMark&&<View accessibilityLiveRegion="polite" style={{borderWidth:1,borderColor:"#93C5FD",backgroundColor:"#EFF6FF",borderRadius:8,padding:9}}><Text style={{fontSize:11,fontWeight:"800",color:"#1E40AF"}}>Answer received — checking your result…</Text></View>}
        {showMark&&<View style={{gap:5}}><View style={{borderWidth:1,borderColor:isCorrect?"#86EFAC":"#FDA4AF",backgroundColor:isCorrect?"#DCFCE7":"#FEE2E2",borderRadius:8,padding:9}}><Text style={{fontSize:11,fontWeight:"800",color:isCorrect?"#166534":"#991B1B"}}>{isCorrect?"✓ Correct answer!":"✕ Incorrect. Correct answer: "+(feedback?.correctLabel??item.options.find(option=>option.id===correctOptionId)?.label??"See teacher feedback")}</Text></View></View>}
        {typeof feedback?.correctionNote==="string"&&feedback.correctionNote.trim().length>0&&<View style={{gap:7}}><TouchableOpacity accessibilityRole="button" accessibilityLabel={correctionNoteOpenIds[item.poll.id]?"Hide correction note":"Show correction note"} accessibilityState={{expanded:Boolean(correctionNoteOpenIds[item.poll.id])}} onPress={()=>setCorrectionNoteOpenIds(current=>({...current,[item.poll.id]:!current[item.poll.id]}))} style={{alignSelf:"flex-start",flexDirection:"row",alignItems:"center",borderWidth:2,borderColor:"#D97706",backgroundColor:"#FEF3C7",borderRadius:9,paddingHorizontal:12,paddingVertical:9}}><Text style={{fontSize:17,color:"#92400E",fontWeight:"900",marginRight:7}}>✦</Text><Text style={{fontSize:12,color:"#78350F",fontWeight:"900"}}>{correctionNoteOpenIds[item.poll.id]?"Hide correction note":"Show correction note"}</Text></TouchableOpacity>{correctionNoteOpenIds[item.poll.id]&&<View accessibilityLiveRegion="polite" style={{borderWidth:2,borderColor:"#F59E0B",backgroundColor:"#FFFBEB",borderRadius:9,padding:11}}><Text style={{fontSize:10,fontWeight:"900",letterSpacing:0.7,color:"#92400E",marginBottom:5}}>CORRECTION NOTE</Text><Text selectable style={{fontSize:13,lineHeight:19,color:"#78350F"}}>{feedback.correctionNote}</Text></View>}</View>}
        {leaderboardOpenId===item.poll.id&&<View style={{borderWidth:1,borderColor:colors.border,borderRadius:9,padding:8,gap:7}}><Text style={{fontSize:11,fontWeight:"900",color:colors.foreground}}>🏆 Poll leaderboard</Text>
          {leaderboardLoadingId===item.poll.id?<ActivityIndicator color={colors.primary}/>:entries.length===0?<Text style={{fontSize:10,color:colors.mutedForeground}}>No answers have been submitted yet.</Text>:<ScrollView style={{maxHeight:170}} nestedScrollEnabled contentContainerStyle={{gap:6}}>{entries.map(entry=><View key={entry.rank+"-"+(entry.userId??entry.rank)} style={{borderRadius:8,backgroundColor:colors.background,padding:9,gap:6}}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{fontSize:11,fontWeight:"900",color:"#92400E"}}>#{entry.rank}</Text>{entry.userId?<UserProfileLink userId={entry.userId} name={entry.name} avatarUrl={entry.avatarUrl}/>:<Text style={{fontSize:12,color:colors.foreground,flex:1}}>◉ Anonymous learner</Text>}</View><View style={{borderTopWidth:1,borderTopColor:colors.border,paddingTop:6}}><Text style={{fontSize:9,fontWeight:"900",color:colors.mutedForeground,marginBottom:4}}>SELECTED ANSWERS</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>{entry.answers.map((answer,index)=><Text key={index} style={{fontSize:10,color:colors.foreground,backgroundColor:colors.card,borderWidth:1,borderColor:colors.border,borderRadius:6,paddingHorizontal:7,paddingVertical:4}}>{answer}</Text>)}</View></View></View>)}</ScrollView>}
        </View>}
      </View>;
    })}</ScrollView>}
  </View>;
}
