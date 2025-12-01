import { Text, View, StyleSheet } from "react-native";
import { theme } from "../app/theme";

export function Badge({ label, tone="primary" }: { label: string; tone?: "primary"|"yellow"|"muted"|"success"|"danger" }) {
  const map = {
    primary: { bg: theme.colors.primarySoft, fg: theme.colors.primary },
    yellow:  { bg: theme.colors.yellow, fg: "#6B4E00" },
    muted:   { bg: theme.colors.muted, fg: theme.colors.sub },
    success: { bg: "#E9FBF6", fg: theme.colors.success },
    danger:  { bg: "#FFE9ED", fg: theme.colors.danger },
  }[tone];
  return (
    <View style={[s.badge,{backgroundColor:map.bg}]}>
      <Text style={[s.txt,{color:map.fg}]}>{label}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  badge: { paddingVertical:4, paddingHorizontal:10, borderRadius:999 },
  txt: { fontWeight: "700", fontSize: 12 }
});
