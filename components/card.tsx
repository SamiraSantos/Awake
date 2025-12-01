import { View, StyleSheet, ViewProps } from "react-native";
import { theme } from "../app/theme";

export default function Card({ style, ...props }: ViewProps) {
  return <View style={[s.card, style]} {...props} />;
}
const s = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing(2),
    ...theme.shadow,
  },
});
