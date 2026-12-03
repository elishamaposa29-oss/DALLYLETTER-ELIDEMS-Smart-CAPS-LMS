import { Feather } from "@expo/vector-icons";
import { useGetDashboardStats, useGetPaymentSummary, useGetRecentActivity } from "@workspace/api-client-react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { ExperienceSurface } from "@/components/ExperienceSurface";

export default function AdminHome() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const roleLabel = String(user?.role || "admin").toLowerCase().replace(/[ -]+/g, "_");
  const dashboardBadge = roleLabel === "owner" || roleLabel === "platform_owner" ? (roleLabel === "platform_owner" ? "PLATFORM OWNER" : "OWNER") : "ADMIN";
  const { data: stats } = useGetDashboardStats();
  const { data: paymentSummary } = useGetPaymentSummary();
  const { data: activity } = useGetRecentActivity();

  const top = insets.top + (Platform.OS === "web" ? 67 : 0);

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      backgroundColor: "#0B1E3A",
      borderBottomWidth: 1,
      borderBottomColor: "rgba(231,198,108,0.32)",
      paddingTop: top + 16,
      paddingBottom: 20,
      paddingHorizontal: 16,
    },
    ownerBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: colors.accent,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 4,
      alignSelf: "flex-start",
      marginBottom: 10,
    },
    ownerBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: colors.primaryForeground },
    greeting: { fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" },
    name: { fontSize: 22, color: "#ffffff", fontFamily: "Inter_700Bold", marginTop: 2 },
    scroll: { flex: 1 },
    content: { padding: 14, paddingBottom: 100, width: "100%", maxWidth: 1180, alignSelf: "center" },
    sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: colors.foreground, marginBottom: 12 },
    statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
    statCard: {
      width: "47%",
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 1,
    },
    statIconWrap: { width: 36, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center", marginBottom: 10 },
    statNum: { fontSize: 28, fontFamily: "Inter_700Bold", color: colors.primary },
    statLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: colors.mutedForeground, marginTop: 2 },
    payRow: { flexDirection: "row", gap: 10, marginBottom: 24 },
    payCard: { flex: 1, borderRadius: colors.radius, padding: 14, alignItems: "center", borderWidth: 1 },
    payNum: { fontSize: 24, fontFamily: "Inter_700Bold" },
    payLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: colors.mutedForeground, marginTop: 2 },
    actCard: {
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    actRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 10,
    },
    actText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: colors.foreground },
    actTime: { fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    emptyText: { fontSize: 13, color: colors.mutedForeground, textAlign: "center", padding: 20, fontFamily: "Inter_400Regular" },
  });

  const statsData = [
    { icon: "users" as const, label: "Total Students", value: stats?.totalStudents, color: "#3b82f6" },
    { icon: "briefcase" as const, label: "Teachers", value: stats?.totalTeachers, color: "#8b5cf6" },
    { icon: "book" as const, label: "Lessons", value: stats?.totalLessons, color: "#10b981" },
    { icon: "video" as const, label: "Active Classes", value: stats?.totalClasses, color: "#f59e0b" },
  ];

  return (
    <View style={s.container}>
      <View style={s.header}>
        <View style={s.ownerBadge}>
          <Feather name="shield" size={11} color={colors.primary} />
          <Text style={s.ownerBadgeText}>{dashboardBadge}</Text>
        </View>
        <Text style={s.greeting}>Admin Dashboard</Text>
        <Text style={s.name}>{user?.name}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Explore all features" onPress={() => router.push("/(admin)/more" as any)} style={{padding:14,marginBottom:18,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,flexDirection:"row",alignItems:"center",gap:12}}><Feather name="grid" size={22} color={colors.primary}/><View style={{flex:1}}><Text style={{fontSize:15,fontFamily:"Inter_700Bold",color:colors.foreground}}>Explore all features</Text><Text style={{fontSize:12,color:colors.mutedForeground,marginTop:3}}>Open platform tools, notifications, safety, audit and account options</Text></View><Feather name="chevron-right" size={18} color={colors.mutedForeground}/></TouchableOpacity>
        {["owner","platform_owner"].includes(String(user?.role||"").toLowerCase().replace(/[ -]+/g,"_")) ? <TouchableOpacity onPress={()=>router.push({pathname:"/(admin)/tools",params:{section:"command-center"}} as any)} style={{padding:14,marginBottom:18,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,flexDirection:"row",alignItems:"center",gap:12}}><Feather name="activity" size={22} color={colors.primary}/><View style={{flex:1}}><Text style={{fontSize:15,fontFamily:"Inter_700Bold",color:colors.foreground}}>Open Owner Command Centre</Text><Text style={{fontSize:12,color:colors.mutedForeground,marginTop:3}}>Live service health, safety alerts, AI and financial controls</Text></View><Feather name="chevron-right" size={18} color={colors.mutedForeground}/></TouchableOpacity> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open study groups and group chat" onPress={()=>router.push("/(admin)/group-chat" as any)} style={{padding:14,marginBottom:18,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,flexDirection:"row",alignItems:"center",gap:12}}><Feather name="message-circle" size={22} color={colors.primary}/><View style={{flex:1}}><Text style={{fontSize:15,fontFamily:"Inter_700Bold",color:colors.foreground}}>Study Groups & Chat</Text><Text style={{fontSize:12,color:colors.mutedForeground,marginTop:3}}>Open your authorized study groups, polls, messages and voice announcements</Text></View><Feather name="chevron-right" size={18} color={colors.mutedForeground}/></TouchableOpacity>
        <TouchableOpacity onPress={()=>router.push("/(admin)/academic" as any)} style={{padding:14,marginBottom:18,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,flexDirection:"row",alignItems:"center",gap:12}}><Feather name="book-open" size={22} color={colors.primary}/><View style={{flex:1}}><Text style={{fontSize:15,fontFamily:"Inter_700Bold",color:colors.foreground}}>Manage lessons & classes</Text><Text style={{fontSize:12,color:colors.mutedForeground,marginTop:3}}>Search, preview, download or remove academic content</Text></View><Feather name="chevron-right" size={18} color={colors.mutedForeground}/></TouchableOpacity>
        <Text style={s.sectionTitle}>Platform Stats</Text>
        <View style={s.statsGrid}>
          {statsData.map((item) => (
            <ExperienceSurface key={item.label} style={[s.statCard, { width: "47%" }]} variant="standard">
              <View style={[s.statIconWrap, { backgroundColor: item.color + "20" }]}>
                <Feather name={item.icon} size={18} color={item.color} />
              </View>
              <Text style={s.statNum}>{item.value ?? "—"}</Text>
              <Text style={s.statLabel}>{item.label}</Text>
            </ExperienceSurface>
          ))}
        </View>

        <Text style={s.sectionTitle}>Fee Overview</Text>
        <View style={s.payRow}>
          <View style={[s.payCard, { backgroundColor: "#102B2B", borderColor: "#276B58" }]}>
            <Text style={[s.payNum, { color: "#22c55e" }]}>{paymentSummary?.paidCount ?? "—"}</Text>
            <Text style={s.payLabel}>Paid</Text>
          </View>
          <View style={[s.payCard, { backgroundColor: "#2B1A27", borderColor: "#75404F" }]}>
            <Text style={[s.payNum, { color: "#ef4444" }]}>{paymentSummary?.overdueCount ?? "—"}</Text>
            <Text style={s.payLabel}>Overdue</Text>
          </View>
          <View style={[s.payCard, { backgroundColor: "#17304E", borderColor: "rgba(231,198,108,0.42)" }]}>
            <Text style={[s.payNum, { color: "#f59e0b" }]}>{paymentSummary?.pendingCount ?? "—"}</Text>
            <Text style={s.payLabel}>Pending</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>Recent Activity</Text>
        <ExperienceSurface style={s.actCard}>
          {activity && activity.length > 0 ? (
            activity.slice(0, 10).map((a: any) => (
              <View key={a.id} style={s.actRow}>
                <Feather name="activity" size={14} color={colors.primary} />
                <Text style={s.actText} numberOfLines={2}>{a.description}</Text>
                <Text style={s.actTime}>{new Date(a.createdAt).toLocaleDateString()}</Text>
              </View>
            ))
          ) : (
            <Text style={s.emptyText}>No recent activity</Text>
          )}
        </ExperienceSurface>
      </ScrollView>
    </View>
  );
}
