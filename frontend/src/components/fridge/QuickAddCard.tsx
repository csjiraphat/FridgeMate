import { ColorTheme } from "@/constants/Colors";
import { useFridge } from "@/store/FridgeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../services/api";
import { findExactIngredient, parseThaiIngredient } from "../../utils/ingredientParser";
import { formatThaiDateOnly, localDateAfterDays } from "@/utils/localDate";

interface QuickAddCardProps {
  onAdd: (data: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiryDate: string;
  }) => Promise<void>;
  colors: ColorTheme;
}

const INGREDIENTS_SUGGESTIONS = [
  { name: "ผักบุ้ง", category: "Vegetables", unit: "กำ", expiryDays: 4 },
  { name: "ผักกาดขาว", category: "Vegetables", unit: "หัว", expiryDays: 6 },
  { name: "ผักชี", category: "Vegetables", unit: "ต้น", expiryDays: 5 },
  { name: "ต้นหอม", category: "Vegetables", unit: "ต้น", expiryDays: 5 },
  { name: "เนื้อหมูบด", category: "Meat", unit: "กรัม", expiryDays: 4 },
  { name: "หมูสามชั้น", category: "Meat", unit: "กรัม", expiryDays: 4 },
  { name: "เนื้อไก่", category: "Meat", unit: "กรัม", expiryDays: 5 },
  { name: "ไข่ไก่", category: "Meat", unit: "ฟอง", expiryDays: 14 },
  { name: "นมสดพาสเจอร์ไรส์", category: "Dairy", unit: "ขวด", expiryDays: 7 },
  { name: "แซลมอน", category: "Seafood", unit: "ชิ้น", expiryDays: 4 },
  { name: "กุ้งสด", category: "Seafood", unit: "ตัว", expiryDays: 3 },
  { name: "แอปเปิ้ล", category: "Fruits", unit: "ลูก", expiryDays: 14 },
  { name: "เนยเค็ม", category: "Dairy", unit: "ก้อน", expiryDays: 30 },
  { name: "เต้าหู้หลอด", category: "Dairy", unit: "หลอด", expiryDays: 7 },
  { name: "แครอท", category: "Vegetables", unit: "หัว", expiryDays: 10 },
];

const CATEGORY_LABELS: Record<
  string,
  { label: string; icon: string; color: string }
> = {
  Dairy: { label: "นม/เนย", icon: "egg-outline", color: "#C6A880" },
  Meat: { label: "เนื้อสัตว์", icon: "git-commit-outline", color: "#E07A5F" },
  Seafood: { label: "อาหารทะเล", icon: "boat-outline", color: "#A1C6C9" },
  Fruits: { label: "ผลไม้", icon: "nutrition-outline", color: "#F2CC8F" },
  Vegetables: { label: "ผักสด", icon: "leaf-outline", color: "#81B29A" },
  Frozen: { label: "แช่แข็ง", icon: "snow-outline", color: "#617C7E" },
  Pantry: { label: "ของแห้ง", icon: "archive-outline", color: "#D4A373" },
};

export const QuickAddCard: React.FC<QuickAddCardProps> = ({
  onAdd,
  colors,
}) => {
  const { sharedDictionary } = useFridge();
  const [quickName, setQuickName] = useState("");
  const [quickQty, setQuickQty] = useState("1");
  const [quickUnit, setQuickUnit] = useState("ชิ้น");
  const [expiryDaysPreset, setExpiryDaysPreset] = useState(5);
  const [category, setCategory] = useState("Pantry");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saving = useRef(false);
  const expiryDate = localDateAfterDays(expiryDaysPreset);
  const expiryLabel = formatThaiDateOnly(expiryDate);

  // Locks to prevent typing updates from overwriting manual overrides
  const [isCategoryOverridden, setIsCategoryOverridden] = useState(false);
  const [isUnitOverridden, setIsUnitOverridden] = useState(false);
  const [isExpiryOverridden, setIsExpiryOverridden] = useState(false);

  const [showCategorySelector, setShowCategorySelector] = useState(false);

  // AI classification states
  const [isClassifying, setIsClassifying] = useState(false);
  const [classifierSource, setClassifierSource] = useState<
    "local" | "gemini" | "fallback"
  >("local");

  const apiCallTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const classificationVersion = useRef(0);

  const cancelClassification = useCallback(() => {
    clearTimeout(apiCallTimeoutRef.current);
    apiCallTimeoutRef.current = undefined;
    classificationVersion.current += 1;
  }, []);

  useEffect(() => cancelClassification, [cancelClassification]);

  const suggestions = useMemo(() => {
    if (!quickName.trim()) return [];
    return INGREDIENTS_SUGGESTIONS.filter(
      (s) => s.name.includes(quickName) && s.name !== quickName,
    ).slice(0, 4);
  }, [quickName]);

  const handleNameChange = (text: string) => {
    cancelClassification();
    const version = classificationVersion.current;
    setQuickName(text);
    setIsClassifying(false);

    if (!text.trim()) {
      setIsCategoryOverridden(false);
      setIsUnitOverridden(false);
      setIsExpiryOverridden(false);
      setCategory("Pantry");
      setQuickUnit("ชิ้น");
      setExpiryDaysPreset(5);
      setShowCategorySelector(false);
      setClassifierSource("local");
      return;
    }

    // Full names in the built-in dictionary take priority over learned results.
    const cleanedText = text.trim().toLowerCase();
    const exactMatch = findExactIngredient(cleanedText);
    const knownItem = exactMatch ?? sharedDictionary[cleanedText];
    if (knownItem) {
      if (!isCategoryOverridden) {
        setCategory(knownItem.category);
      }
      if (!isUnitOverridden) {
        setQuickUnit(knownItem.unit);
      }
      if (!isExpiryOverridden) {
        setExpiryDaysPreset(knownItem.expiryDays);
      }
      setClassifierSource(exactMatch ? "local" : "gemini");
      return;
    }

    // 2. Run local parser immediately for 0-latency prediction
    const parsed = parseThaiIngredient(text);
    const suggestionMatch = INGREDIENTS_SUGGESTIONS.find(
      (s) => text.includes(s.name) || s.name.includes(text),
    );

    if (!isCategoryOverridden) {
      setCategory(suggestionMatch ? suggestionMatch.category : parsed.category);
    }
    if (!isUnitOverridden) {
      setQuickUnit(suggestionMatch ? suggestionMatch.unit : parsed.unit);
    }
    if (!isExpiryOverridden) {
      setExpiryDaysPreset(
        suggestionMatch ? suggestionMatch.expiryDays : parsed.expiryDays,
      );
    }
    setClassifierSource("local");

    // 3. Debounce and call the classification API if fields are not fully overridden
    if (isCategoryOverridden && isUnitOverridden && isExpiryOverridden) {
      return;
    }

    apiCallTimeoutRef.current = setTimeout(async () => {
      apiCallTimeoutRef.current = undefined;
      setIsClassifying(true);
      try {
        const result = await api.classifyIngredient(text);
        if (version !== classificationVersion.current) return;

        if (!isCategoryOverridden) {
          setCategory(result.category);
        }
        if (!isUnitOverridden) {
          setQuickUnit(result.unit);
        }
        if (!isExpiryOverridden) {
          setExpiryDaysPreset(result.expiryDays);
        }

        setClassifierSource(
          result.source.startsWith("gemini") ? "gemini" : "fallback",
        );
      } catch (err) {
        if (version === classificationVersion.current) {
          console.warn("[Classifier API Error]", err);
        }
      } finally {
        if (version === classificationVersion.current) {
          setIsClassifying(false);
        }
      }
    }, 600);
  };

  const handleSelectSuggestion = (
    suggestion: (typeof INGREDIENTS_SUGGESTIONS)[0],
  ) => {
    cancelClassification();
    setIsClassifying(false);
    setQuickName(suggestion.name);
    setCategory(suggestion.category);
    setQuickUnit(suggestion.unit);
    setExpiryDaysPreset(suggestion.expiryDays);

    setIsCategoryOverridden(true);
    setIsUnitOverridden(true);
    setIsExpiryOverridden(true);
    setClassifierSource("local");
  };

  const handleUnitChange = (text: string) => {
    setQuickUnit(text);
    setIsUnitOverridden(true);
  };

  const handleSubmit = async () => {
    if (!quickName.trim() || saving.current) return;
    if (!expiryLabel) {
      setSaveError("กรอกจำนวนวันที่เก็บได้ให้ถูกต้อง");
      return;
    }
    saving.current = true;
    setIsSaving(true);
    setSaveError("");
    try {
      await onAdd({
        name: quickName,
        category,
        quantity: parseFloat(quickQty) || 1,
        unit: quickUnit,
        expiryDate,
      });

      // Reset
      cancelClassification();
      setQuickName("");
      setQuickQty("1");
      setQuickUnit("ชิ้น");
      setExpiryDaysPreset(5);
      setCategory("Pantry");
      setIsCategoryOverridden(false);
      setIsUnitOverridden(false);
      setIsExpiryOverridden(false);
      setShowCategorySelector(false);
      setClassifierSource("local");
      setIsClassifying(false);
    } catch {
      setSaveError("เพิ่มวัตถุดิบไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  return (
    <View
      style={[
        styles.quickAddCard,
        { backgroundColor: colors.cardBackground, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        เพิ่มของด่วน (จากตลาดสด)
      </Text>

      <View style={styles.quickAddRow}>
        <TextInput
          style={[
            styles.quickInput,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
          placeholder="เช่น บักหุ่ง, จิ้นส้ม, หมูยอ"
          placeholderTextColor={colors.textMuted}
          value={quickName}
          onChangeText={handleNameChange}
        />

        <TextInput
          style={[
            styles.qtyInput,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
          placeholder="1"
          keyboardType="numeric"
          value={quickQty}
          onChangeText={setQuickQty}
        />

        <TextInput
          style={[
            styles.unitInput,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
          placeholder="ชิ้น/กิโล"
          value={quickUnit}
          onChangeText={handleUnitChange}
        />
      </View>

      {/* Smart Analysis Preview */}
      {quickName.trim().length > 0 && (
        <View style={styles.smartBadgeRow}>
          <Text style={[styles.smartBadgeLabel, { color: colors.textMuted }]}>
            วิเคราะห์:
          </Text>

          <Pressable
            style={[
              styles.smartPill,
              {
                backgroundColor: CATEGORY_LABELS[category]?.color + "18",
                borderColor: showCategorySelector ? colors.tint : colors.border,
              },
            ]}
            onPress={() => setShowCategorySelector(!showCategorySelector)}
          >
            <Ionicons
              name={CATEGORY_LABELS[category]?.icon as any}
              size={13}
              color={CATEGORY_LABELS[category]?.color}
            />
            <Text style={[styles.smartPillText, { color: colors.text }]}>
              {CATEGORY_LABELS[category]?.label}
            </Text>
            <Ionicons
              name={showCategorySelector ? "chevron-up" : "chevron-down"}
              size={11}
              color={colors.textMuted}
              style={{ marginLeft: 2 }}
            />
          </Pressable>

          {/* AI / Local Source Badge */}
          <View
            style={[
              styles.sourceBadge,
              {
                backgroundColor: isClassifying
                  ? "#F2CC8F10"
                  : classifierSource === "gemini"
                    ? "#81B29A12"
                    : colors.border + "30",
              },
            ]}
          >
            <Ionicons
              name={
                isClassifying
                  ? "sync-outline"
                  : classifierSource === "gemini"
                    ? "bulb-outline"
                    : "code-working-outline"
              }
              size={10}
              color={
                isClassifying
                  ? "#C6A880"
                  : classifierSource === "gemini"
                    ? "#81B29A"
                    : colors.textMuted
              }
              style={
                isClassifying ? { transform: [{ rotate: "45deg" }] } : undefined
              }
            />
            <Text
              style={[
                styles.sourceText,
                {
                  color: isClassifying
                    ? "#C6A880"
                    : classifierSource === "gemini"
                      ? "#81B29A"
                      : colors.textMuted,
                },
              ]}
            >
              {isClassifying
                ? "กำลังวิเคราะห์..."
                : classifierSource === "gemini"
                  ? "วิเคราะห์โดย AI 🧠"
                  : "วิเคราะห์เบื้องต้น ⚙️"}
            </Text>
          </View>

          {isCategoryOverridden && (
            <Pressable
              onPress={() => {
                setIsCategoryOverridden(false);
                const parsed = parseThaiIngredient(quickName);
                setCategory(parsed.category);
              }}
              style={styles.resetOverrideBtn}
            >
              <Ionicons name="refresh-outline" size={12} color={colors.tint} />
              <Text style={{ fontSize: 10, color: colors.tint }}>คืนค่า</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Inline Category Override Selector */}
      {showCategorySelector && (
        <View
          style={[
            styles.inlineCategorySelector,
            { borderColor: colors.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.inlineCategoryList}
          >
            {Object.entries(CATEGORY_LABELS).map(([key, value]) => {
              const isSelected = category === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setCategory(key);
                    setIsCategoryOverridden(true);
                    setShowCategorySelector(false);
                  }}
                  style={[
                    styles.inlineCatChip,
                    {
                      backgroundColor: isSelected
                        ? colors.tint
                        : colors.background,
                      borderColor: isSelected ? colors.tint : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={value.icon as any}
                    size={12}
                    color={isSelected ? colors.onTint : colors.text}
                  />
                  <Text
                    style={[
                      styles.inlineCatText,
                      { color: isSelected ? colors.onTint : colors.text },
                    ]}
                  >
                    {value.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Smart Suggestions */}
      {suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <Text style={[styles.suggestionLabel, { color: colors.textMuted }]}>
            คุณหมายถึง:{" "}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.suggestionsList}
          >
            {suggestions.map((s) => (
              <Pressable
                key={s.name}
                style={[
                  styles.suggestionPill,
                  { backgroundColor: colors.border },
                ]}
                onPress={() => handleSelectSuggestion(s)}
              >
                <Text
                  style={[styles.suggestionPillText, { color: colors.text }]}
                >
                  +{s.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Expiry Adjustment */}
      <View style={styles.presetsContainer}>
        <View style={styles.expiryControls}>
          <Text style={[styles.presetLabel, { color: colors.textMuted }]}>
            เก็บได้อีก:{" "}
          </Text>

          <View
            style={[
              styles.adjusterContainer,
              { borderColor: colors.border, backgroundColor: colors.background },
            ]}
          >
            <Pressable
              style={styles.adjustBtn}
              onPress={() => {
                const val = Math.max(0, expiryDaysPreset - 1);
                setExpiryDaysPreset(val);
                setIsExpiryOverridden(true);
              }}
            >
              <Ionicons name="remove" size={14} color={colors.text} />
            </Pressable>

            <TextInput
              style={[styles.adjustInput, { color: colors.text }]}
              keyboardType="numeric"
              value={String(expiryDaysPreset)}
              onChangeText={(val) => {
                const num = parseInt(val) || 0;
                setExpiryDaysPreset(Math.max(0, num));
                setIsExpiryOverridden(true);
              }}
            />
            <Text style={[styles.adjustUnit, { color: colors.text }]}>วัน</Text>

            <Pressable
              style={styles.adjustBtn}
              onPress={() => {
                setExpiryDaysPreset(expiryDaysPreset + 1);
                setIsExpiryOverridden(true);
              }}
            >
              <Ionicons name="add" size={14} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !quickName.trim() || isSaving }}
          style={[
            styles.quickAddBtn,
            { backgroundColor: quickName.trim() && !isSaving ? colors.tint : colors.border },
          ]}
          onPress={handleSubmit}
          disabled={!quickName.trim() || isSaving}
        >
          <Ionicons name="add-circle" size={18} color={quickName.trim() && !isSaving ? colors.onTint : colors.text} />
          <Text style={[styles.quickAddBtnText, { color: quickName.trim() && !isSaving ? colors.onTint : colors.text }]}>
            {isSaving ? "กำลังเพิ่ม" : "เพิ่ม"}
          </Text>
        </Pressable>
      </View>
      {!!expiryLabel && (
        <Text style={[styles.expiryDateLabel, { color: colors.textMuted }]}>
          วันหมดอายุโดยประมาณ {expiryLabel}
        </Text>
      )}
      {!!saveError && <Text accessibilityRole="alert" style={{ color: colors.notificationText }}>{saveError}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  quickAddCard: {
    marginHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#2F3E46",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  quickAddRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  quickInput: {
    flex: 2,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  qtyInput: {
    flex: 0.5,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    textAlign: "center",
    fontSize: 13,
  },
  unitInput: {
    flex: 0.8,
    minWidth: 0,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    textAlign: "center",
    fontSize: 13,
  },
  smartBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  smartBadgeLabel: {
    fontSize: 11,
    fontWeight: "bold",
  },
  smartPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  smartPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  sourceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sourceText: {
    fontSize: 9,
    fontWeight: "bold",
  },
  resetOverrideBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inlineCategorySelector: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 6,
    marginBottom: 10,
    height: 44,
    justifyContent: "center",
  },
  inlineCategoryList: {
    gap: 6,
  },
  inlineCatChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  inlineCatText: {
    fontSize: 10,
    fontWeight: "bold",
  },
  suggestionsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginBottom: 10,
  },
  suggestionLabel: {
    fontSize: 11,
    fontWeight: "bold",
  },
  suggestionsList: {
    gap: 6,
  },
  suggestionPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  suggestionPillText: {
    fontSize: 11,
    fontWeight: "500",
  },
  presetsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  expiryControls: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: "bold",
  },
  adjusterContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    height: 36,
    paddingHorizontal: 4,
  },
  adjustBtn: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  adjustInput: {
    width: 32,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "bold",
    padding: 0,
  },
  adjustUnit: {
    fontSize: 11,
    fontWeight: "bold",
    marginRight: 4,
  },
  expiryDateLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 8,
  },
  quickAddBtn: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickAddBtnText: {
    fontSize: 12,
    fontWeight: "bold",
  },
});
