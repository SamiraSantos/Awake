import { View, ViewProps } from "react-native";
export function Row({ style, ...p }: ViewProps) {
  return <View style={[{ flexDirection:"row", alignItems:"center" }, style]} {...p} />;
}
