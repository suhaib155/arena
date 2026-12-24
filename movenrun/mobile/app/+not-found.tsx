import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { Screen } from "@/components/Screen";

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <View style={styles.center}>
        <EmptyState
          icon="compass-outline"
          title="Lost the trail"
          message="This page isn't here. The map still is."
          actionLabel="Back to Today"
          onAction={() => router.replace("/")}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, justifyContent: "center" } });
