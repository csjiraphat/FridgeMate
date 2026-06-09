import React from 'react';
import { StyleSheet, View, Text, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ColorTheme } from '@/constants/Colors';

interface CustomAlertModalProps {
  visible: boolean;
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  iconBg?: string;
  confirmText?: string;
  cancelText?: string;
  confirmColor?: string;
  onConfirm?: () => void;
  onClose: () => void;
  colors: ColorTheme;
}

export const CustomAlertModal: React.FC<CustomAlertModalProps> = ({
  visible,
  title,
  message,
  icon = 'information-circle-outline',
  iconColor,
  iconBg,
  confirmText = 'ตกลง',
  cancelText = 'ยกเลิก',
  confirmColor,
  onConfirm,
  onClose,
  colors,
}) => {
  const resolvedIconColor = iconColor || colors.tint;
  const resolvedIconBg = iconBg || `${resolvedIconColor}15`;
  const resolvedConfirmColor = confirmColor || colors.tint;

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          {/* Circular Icon Wrapper */}
          <View style={[styles.iconWrapper, { backgroundColor: resolvedIconBg }]}>
            <Ionicons name={icon} size={36} color={resolvedIconColor} />
          </View>

          {/* Title & Description */}
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>

          {/* Action Buttons */}
          <View style={styles.actions}>
            {onConfirm && (
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.btn,
                  { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }
                ]}
              >
                <Text style={[styles.btnText, { color: colors.text }]}>{cancelText}</Text>
              </Pressable>
            )}

            <Pressable
              onPress={onConfirm ? onConfirm : onClose}
              style={({ pressed }) => [
                styles.btn,
                { 
                  backgroundColor: resolvedConfirmColor, 
                  borderColor: resolvedConfirmColor,
                  opacity: pressed ? 0.85 : 1,
                  flex: onConfirm ? 1 : 0,
                  width: onConfirm ? undefined : '60%',
                }
              ]}
            >
              <Text style={[styles.btnText, { color: '#FFF' }]}>{confirmText}</Text>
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
    backgroundColor: 'rgba(47, 62, 70, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '85%',
    maxWidth: 320,
    borderWidth: 1.5,
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 4,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#2F3E46',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 18,
    elevation: 10,
  },
  iconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: '500',
    paddingHorizontal: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    justifyContent: 'center',
  },
  btn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
});
