import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { TouchableOpacity, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

export default function RecordBookShortcut() {
  const colors = useColors();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open RecordBook" onPress={() => router.push("/record-book" as any)} style={{marginHorizontal:14,marginTop:8,marginBottom:2,padding:13,borderRadius:12,backgroundColor:colors.card,borderWidth:1,borderColor:colors.border,flexDirection:"row",alignItems:"center",gap:12}}>
    <View style={{width:42,height:42,borderRadius:10,alignItems:"center",justifyContent:"center",backgroundColor:colors.primary+"18"}}><Feather name="book-open" size={21} color={colors.primary}/></View>
    <View style={{flex:1}}><Text style={{fontSize:15,fontWeight:"700",color:colors.foreground}}>RecordBook</Text><Text style={{fontSize:12,color:colors.mutedForeground,marginTop:3}}>Saved academic results, attendance and report drafts</Text></View>
    <Feather name="chevron-right" size={18} color={colors.mutedForeground}/>
  </TouchableOpacity>;
}
