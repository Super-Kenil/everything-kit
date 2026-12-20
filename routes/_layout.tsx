import "../src/styles/native.css";
import { Stack } from "one";

export default function RootNativeLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="[category]" options={{ title: "Category" }} />
      <Stack.Screen name="tools/[slug]" options={{ title: "Tool" }} />
      <Stack.Screen name="privacy" options={{ title: "Privacy" }} />
      <Stack.Screen name="contact" options={{ title: "Contact" }} />
    </Stack>
  );
}
