import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useGetDashboardStats, useGetRecentActivity } from "@workspace/api-client-react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { ExperienceSurface } from "@/components/ExperienceSurface";

export default function TeacherHome() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { data: stats } = useGetDashboardStats();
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
    greeting: { fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" },
    name: { fontSize: 22, color: "#ffffff", fontFamily: "Inter_700Bold", marginTop: 2 },
    badge: {
      backgroundColor: "rgba(255,255,255,0.15)",
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 4,
      alignSelf: "flex-start",
      marginTop: 8,
    },
    badgeText: { color: colors.accent, fontSize: 12, fontFamily: "Inter_600SemiBold" },
    scroll: { flex: 1 },
    content: { padding: 14, paddingBottom: 100, width: "100%", maxWidth: 1180, alignSelf: "center" },
    sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: colors.foreground, marginBottom: 12 },
    statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
    statCard: {
      width: "47%",
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statNum: { fontSize: 28, fontFamily: "Inter_700Bold", color: colors.primary },
    statLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: colors.mutedForeground, marginTop: 2 },
    statIcon: { marginBottom: 8 },
    activityCard: {
      backgroundColor: colors.card,
      borderRadius: colors.radius,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    activityRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 10,
    },
    activityText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: colors.foreground },
    activityTime: { fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
    emptyText: { fontSize: 13, color: colors.mutedForeground, textAlign: "center", padding: 20, fontFamily: "Inter_400Regular" },
  });

  const statsData = [
    { icon: "users" as const, label: "Students", value: stats?.totalStudents },
    { icon: "book" as const, label: "Lessons", value: stats?.totalLessons },
    { icon: "video" as const, label: "Live Classes", value: stats?.totalClasses },
    { icon: "message-circle" as const, label: "Messages", value: stats?.recentMessages },
  ];

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.greeting}>Teacher Dashboard</Text>
        <Text style={s.name}>{user?.name}</Text>
        {user?.subject && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{user.subject}</Text>
          </View>
        )}
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Explore all features" onPress={() => router.push("/(teacher)/more" as any)} style={{ padding: 14, marginBottom: 18, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Feather name="grid" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontFamily: "Inter_700Bold", color: colors.foreground }}>Explore all features</Text><Text style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 3 }}>Assignments, exercises, polls, groups, messages, payments and more</Text></View>
          <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
        <Text style={s.sectionTitle}>Overview</Text>
        <View style={s.statsGrid}>
          {statsData.map((item) => (
            <ExperienceSurface key={item.label} style={[s.statCard, { width: "47%" }]} variant="standard">
              <Feather name={item.icon} size={20} color={colors.primary} style={s.statIcon} />
              <Text style={s.statNum}>{item.value ?? "—"}</Text>
              <Text style={s.statLabel}>{item.label}</Text>
            </ExperienceSurface>
          ))}
        </View>

        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Build academic reports" onPress={() => router.push("/(teacher)/reports" as any)} style={{ padding: 15, marginBottom: 20, borderRadius: 12, borderWidth: 1, borderColor: "#A87919", backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Feather name="file-text" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontFamily: "Inter_700Bold", color: colors.foreground }}>Academic report builder</Text><Text style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 3 }}>Create reports from saved attendance and marked work; send them for Senior Manager / Owner review.</Text></View>
          <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
        <Text style={s.sectionTitle}>Recent Activity</Text>
        <ExperienceSurface style={s.activityCard}>
          {activity && activity.length > 0 ? (
            activity.slice(0, 8).map((a: any) => (
              <View key={a.id} style={s.activityRow}>
                <Feather name="activity" size={14} color={colors.primary} />
                <Text style={s.activityText} numberOfLines={2}>{a.description}</Text>
                <Text style={s.activityTime}>
                  {new Date(a.createdAt).toLocaleDateString()}
                </Text>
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
