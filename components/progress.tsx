import { View, StyleSheet } from "react-native";
import { theme } from "../app/theme";

export function Progress({ value=0 }: { value: number }) {
  return (
    <View style={s.wrap}>
      <View style={[s.fill,{width: `${Math.min(100, Math.max(0,value))}%`}]} />
    </View>
  );
}
const s = StyleSheet.create({
  wrap: {
    height: 10, backgroundColor: theme.colors.muted,
    borderRadius: 999, overflow: "hidden",
  },
  fill: { flex:1, backgroundColor: theme.colors.primary }
});
