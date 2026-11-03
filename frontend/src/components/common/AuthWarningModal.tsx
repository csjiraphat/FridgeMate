import { ColorTheme } from "@/constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

interface AuthWarningModalProps {
  visible: boolean;
  onClose: () => void;
  colors: ColorTheme;
}

export const AuthWarningModal: React.FC<AuthWarningModalProps> = ({
  visible,
  onClose,
  colors,
}) => {
  const router = useRouter();

  const handleLoginPress = () => {
    onClose();
    router.push("/auth/login");
  };

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.authWarningCard,
            {
              backgroundColor: colors.cardBackground,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons
            name="lock-closed-outline"
            size={44}
            color={colors.notification}
            style={styles.lockIcon}
          />
          <Text style={[styles.authWarningTitle, { color: colors.text }]}>
            เฉพาะสมาชิกเท่านั้น 🔒
          </Text>
          <Text style={[styles.authWarningSub, { color: colors.textMuted }]}>
            กรุณาเข้าสู่ระบบเพื่อใช้งานระบบเมนูโปรดและบันทึกเพิ่มสูตรอาหารส่วนตัวของคุณ
          </Text>

          <View style={styles.authWarningActions}>
            <Pressable
              style={[styles.authWarningBtn, { borderColor: colors.border }]}
              onPress={onClose}
            >
              <Text style={[styles.btnText, { color: colors.text }]}>
                ภายหลัง
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.authWarningBtn,
                { backgroundColor: colors.tint, borderColor: colors.tint },
              ]}
              onPress={handleLoginPress}
            >
              <Text style={[styles.btnText, { color: "#FFF" }]}>
                เข้าสู่ระบบ
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(47, 62, 70, 0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  authWarningCard: {
    width: "85%",
    maxWidth: 320,
    borderWidth: 1.5,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    shadowColor: "#2F3E46",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  lockIcon: {
    marginBottom: 12,
  },
  authWarningTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8,
  },
  authWarningSub: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 20,
    fontWeight: "500",
  },
  authWarningActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  authWarningBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  btnText: {
    fontSize: 13,
    fontWeight: "bold",
  },
});
