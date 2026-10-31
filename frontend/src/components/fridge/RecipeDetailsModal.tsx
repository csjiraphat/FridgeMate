import { ColorTheme } from "@/constants/Colors";
import { Recipe } from "@/services/api";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface RecipeDetailsModalProps {
  recipe: Recipe | null;
  onClose: () => void;
  colors: ColorTheme;
}

export const RecipeDetailsModal: React.FC<RecipeDetailsModalProps> = ({
  recipe,
  onClose,
  colors,
}) => {
  if (!recipe) return null;

  const normalize = (value: string) =>
    value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

  const uniqueIngredients = (recipe.ingredients ?? []).filter(
    (ingredient, index, list) => {
      const key = `${normalize(ingredient.name)}|${normalize(ingredient.amount)}`;

      return (
        list.findIndex(
          (item) => `${normalize(item.name)}|${normalize(item.amount)}` === key,
        ) === index
      );
    },
  );

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={recipe !== null}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.detailModalContainer,
            { backgroundColor: colors.background },
          ]}
        >
          {recipe.image_url ? (
            <View style={styles.coverImageContainer}>
              <Image
                source={{ uri: recipe.image_url }}
                style={styles.coverImage}
                contentFit="cover"
              />
              <Pressable style={styles.modalCloseOverlayBtn} onPress={onClose}>
                <Ionicons name="close" size={22} color="#FFF" />
              </Pressable>
            </View>
          ) : null}

          {/* Header card */}
          <View
            style={[
              styles.detailModalHeader,
              { borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.detailModalTitle, { color: colors.text }]}>
              {recipe.title}
            </Text>

            <View style={styles.detailMetaRow}>
              <Text
                style={[styles.detailMetaText, { color: colors.textMuted }]}
              >
                ⏱️ {recipe.prep_time}
              </Text>
              <Text
                style={[styles.detailMetaText, { color: colors.textMuted }]}
              >
                🔥 ระดับ: {recipe.difficulty}
              </Text>
              <Text
                style={[styles.detailMetaText, { color: colors.textMuted }]}
              >
                {recipe.is_global ? "🌐 เมนูทั่วไป" : "🍳 สูตรของคุณ"}
              </Text>
            </View>

            {!recipe.image_url && (
              <Pressable style={styles.modalCloseBtn} onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            )}
          </View>

          <ScrollView style={styles.scrollContainer}>
            {/* Ingredients section */}
            <Text style={[styles.modalSectionTitle, { color: colors.text }]}>
              วัตถุดิบที่ต้องใช้
            </Text>
            <View style={styles.ingredientListContainer}>
              {uniqueIngredients.map((ing, idx) => {
                const isMatched = recipe.matchedIngredients?.includes(ing.name);

                return (
                  <View
                    key={idx}
                    style={[
                      styles.ingredientDetailRow,
                      {
                        backgroundColor: isMatched
                          ? colors.status.fresh + "10"
                          : colors.notification + "10",
                        borderColor: isMatched
                          ? colors.status.fresh + "20"
                          : colors.notification + "20",
                      },
                    ]}
                  >
                    <Ionicons
                      name={isMatched ? "checkmark-circle" : "cart-outline"}
                      size={18}
                      color={
                        isMatched ? colors.status.fresh : colors.notification
                      }
                    />
                    <Text
                      style={[
                        styles.ingredientName,
                        {
                          color: colors.text,
                          textDecorationLine: isMatched
                            ? "line-through"
                            : "none",
                          opacity: isMatched ? 0.7 : 1,
                        },
                      ]}
                    >
                      {ing.name}
                    </Text>
                    <Text
                      style={[
                        styles.ingredientAmount,
                        { color: colors.textMuted },
                      ]}
                    >
                      {ing.amount}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Steps Section */}
            <Text
              style={[
                styles.modalSectionTitle,
                { color: colors.text, marginTop: 24 },
              ]}
            >
              ขั้นตอนการปรุง
            </Text>
            <View style={styles.stepsContainer}>
              {recipe.instructions.map((step, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.stepRow,
                    {
                      backgroundColor: colors.cardBackground,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.stepNumberCircle,
                      { backgroundColor: colors.tint },
                    ]}
                  >
                    <Text style={styles.stepNumberText}>{idx + 1}</Text>
                  </View>
                  <Text
                    style={[styles.stepInstructionText, { color: colors.text }]}
                  >
                    {step}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(47, 62, 70, 0.4)",
    justifyContent: "flex-end",
  },
  detailModalContainer: {
    height: "85%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  detailModalHeader: {
    padding: 20,
    borderBottomWidth: 1.5,
    position: "relative",
  },
  detailModalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    maxWidth: "85%",
  },
  detailMetaRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 6,
  },
  detailMetaText: {
    fontSize: 11,
    fontWeight: "600",
  },
  modalCloseBtn: {
    position: "absolute",
    top: 20,
    right: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(47, 62, 70, 0.05)",
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContainer: {
    padding: 18,
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 10,
  },
  ingredientListContainer: {
    gap: 8,
  },
  ingredientDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  ingredientName: {
    fontSize: 13,
    fontWeight: "bold",
    flex: 1,
  },
  ingredientAmount: {
    fontSize: 12,
    fontWeight: "500",
  },
  stepsContainer: {
    gap: 12,
    marginBottom: 40,
  },
  stepRow: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderWidth: 1.5,
    borderRadius: 16,
  },
  stepNumberCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  stepNumberText: {
    color: "#FFF",
    fontSize: 11,
    fontWeight: "bold",
  },
  stepInstructionText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  coverImageContainer: {
    width: "100%",
    height: 220,
    position: "relative",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  modalCloseOverlayBtn: {
    position: "absolute",
    top: 20,
    right: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
});
