import { Colors } from "@/constants/Colors";
import { api, Recipe } from "@/services/api";
import { useFridge } from "@/store/FridgeStore";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";

// Modular Components
import { AuthWarningModal } from "@/components/common/AuthWarningModal";
import { SearchBar } from "@/components/common/SearchBar";
import { AddRecipeModal } from "@/components/fridge/AddRecipeModal";
import { QuickRecipeSection } from "@/components/fridge/QuickRecipeSection";
import { RecipeCard } from "@/components/fridge/RecipeCard";
import { RecipeDetailsModal } from "@/components/fridge/RecipeDetailsModal";

const recipeSections = [
  { id: "recommend", label: "เมนูแนะนำ" },
  { id: "favorite", label: "เมนูโปรด" },
  { id: "quick", label: "เมนูด่วนกู้ชีพ" },
] as const;

export default function RecipesScreen() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const {
    recipes,
    isLoading,
    toggleFavorite,
    addCustomRecipe,
    updateCustomRecipe,
    deleteRecipe,
    toggleRecipeActive,
    user,
  } = useFridge();
  const colorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = Colors[colorScheme];
  const showQuickRecipes = user?.role !== "admin" && section === "quick";

  // Navigation state inside recipes screen
  const activeSubTab = user?.role !== "admin" && section === "favorite" ? "favorite" : "recommend";
  const [searchQuery, setSearchQuery] = useState("");
  const [originFilter, setOriginFilter] = useState<
    "all" | "personal" | "system"
  >("all");
  const [disabledRecipes, setDisabledRecipes] = useState<Recipe[]>([]);
  const [isDisabledLoading, setIsDisabledLoading] = useState(false);
  const [disabledLoadError, setDisabledLoadError] = useState<string | null>(
    null,
  );

  // Modal display states
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [recipeToEdit, setRecipeToEdit] = useState<Recipe | null>(null);

  const loadDisabledRecipes = useCallback(async () => {
    if (!user || user.role !== "admin") return;
    setIsDisabledLoading(true);
    setDisabledLoadError(null);
    try {
      const disabled = await api.adminGetDisabledRecipes();
      setDisabledRecipes(disabled);
    } catch (error: any) {
      setDisabledLoadError(
        error?.message || "โหลดรายการสูตรที่ปิดใช้งานไม่สำเร็จ",
      );
    } finally {
      setIsDisabledLoading(false);
    }
  }, [user]);

  const handleSaveRecipe = async (data: any) => {
    if (data.recipeId) {
      await updateCustomRecipe(data.recipeId, {
        title: data.title,
        prepTime: data.prepTime,
        difficulty: data.difficulty,
        instructions: data.instructions,
        ingredients: data.ingredients,
        imageUri: data.imageUri,
        deleteImage: data.deleteImage,
      });
    } else {
      await addCustomRecipe({
        title: data.title,
        prepTime: data.prepTime,
        difficulty: data.difficulty,
        instructions: data.instructions,
        ingredients: data.ingredients,
        imageUri: data.imageUri,
      });
    }
  };

  // Filtered recipes
  const displayRecipes = useMemo(() => {
    let filtered =
      user?.role === "admin" && originFilter === "personal"
        ? disabledRecipes
        : recipes;

    // For admins, keep disabled global recipes in their own filter.
    if (user?.role === "admin") {
      if (originFilter === "personal") {
        filtered = filtered.filter((r) => !r.is_active);
      } else {
        filtered = filtered.filter((r) => r.is_active);
        if (originFilter === "system") {
          filtered = filtered.filter((r) => r.is_global);
        }
      }
    } else if (originFilter === "personal") {
      filtered = filtered.filter((r) => !r.is_global);
    } else if (originFilter === "system") {
      filtered = filtered.filter((r) => r.is_global);
    }

    if (activeSubTab === "favorite") {
      filtered = filtered.filter((r) => r.is_favorite);
    }

    if (searchQuery.trim().length > 0) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((r) => {
        const titleMatch = r.title.toLowerCase().includes(query);
        const ingredientMatch =
          r.ingredients?.some((ing) =>
            ing.name.toLowerCase().includes(query),
          ) ?? false;
        return titleMatch || ingredientMatch;
      });
    }

    return filtered;
  }, [
    recipes,
    disabledRecipes,
    activeSubTab,
    searchQuery,
    originFilter,
    user?.role,
  ]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {user?.role !== "admin" && (
        <View style={[styles.subTabContainer, { borderBottomColor: colors.border }]}>
          {recipeSections.map(({ id, label }) => {
            const selected = id === (showQuickRecipes ? "quick" : activeSubTab);
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => router.setParams({ section: id })}
                style={[
                  styles.subTabButton,
                  selected && [styles.activeSubTab, { borderBottomColor: colors.tint }],
                ]}
              >
                <Text style={[styles.subTabText, { color: selected ? colors.text : colors.textMuted }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {showQuickRecipes ? (
        <QuickRecipeSection
          key={user?.id ?? "guest"}
          colors={colors}
          onSelectRecipe={setSelectedRecipe}
          onAuthRequired={() => setAuthModalVisible(true)}
        />
      ) : (
        <>
          {/* Search Bar Component */}
          <View style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 2 }}>
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              colors={colors}
              placeholder="ค้นหาสูตรอาหาร..."
            />
          </View>

          {/* Recipe Origin Filter Chips */}
          <View style={styles.originFilterRow}>
            {(["all", "personal", "system"] as const).map((opt) => {
              const label =
                opt === "all"
                  ? "ทั้งหมด"
                  : opt === "personal"
                    ? user?.role === "admin"
                      ? "ปิดใช้งาน"
                      : "สูตรของฉัน"
                    : "สูตรจากระบบ";
              const isActive = originFilter === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => {
                    setOriginFilter(opt);
                    if (user?.role === "admin" && opt === "personal") {
                      void loadDisabledRecipes();
                    }
                  }}
                  style={[
                    styles.originChip,
                    { borderColor: colors.border },
                    isActive && [
                      styles.originChipActive,
                      { backgroundColor: colors.tint },
                    ],
                  ]}
                >
                  <Text
                    style={[
                      styles.originChipText,
                      { color: isActive ? "#FFF" : colors.text },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.listContainer}>
            {isLoading ||
            (user?.role === "admin" &&
              originFilter === "personal" &&
              isDisabledLoading) ? (
              <ActivityIndicator
                size="large"
                color={colors.tint}
                style={{ marginTop: 40 }}
              />
            ) : displayRecipes.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={{ fontSize: 48, marginBottom: 12 }}>🍳</Text>
                <Text style={[styles.emptyText, { color: colors.text }]}>
                  {disabledLoadError &&
                  user?.role === "admin" &&
                  originFilter === "personal"
                    ? "โหลดรายการสูตรอาหารไม่สำเร็จ"
                    : activeSubTab === "favorite"
                      ? "ไม่มีรายการเมนูโปรด"
                      : "ไม่พบรายการสูตรอาหาร"}
                </Text>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 13,
                    marginTop: 4,
                    textAlign: "center",
                  }}
                >
                  {disabledLoadError &&
                  user?.role === "admin" &&
                  originFilter === "personal"
                    ? disabledLoadError
                    : activeSubTab === "favorite"
                      ? "กดรูปหัวใจบนการ์ดเมนูเพื่อบันทึกรายการโปรดของคุณ"
                      : user?.role === "admin" && originFilter === "personal"
                        ? "ยังไม่มีสูตรอาหารที่ปิดใช้งาน"
                        : "ลองเพิ่มวัตถุดิบในตู้เย็นมากขึ้นเพื่อให้สูตรแสดงผล"}
                </Text>
              </View>
            ) : (
              <View style={styles.recipesList}>
                {displayRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    user={user}
                    onToggleFavorite={toggleFavorite}
                    onAuthRequired={() => setAuthModalVisible(true)}
                    onPress={() => setSelectedRecipe(recipe)}
                    colors={colors}
                    onEdit={(rec) => {
                      setRecipeToEdit(rec);
                      setAddModalVisible(true);
                    }}
                    onDelete={async (id) => {
                      Alert.alert(
                        "ยืนยันการลบสูตรอาหาร",
                        "คุณแน่ใจหรือไม่ที่จะลบสูตรอาหารนี้ออกจากระบบ?",
                        [
                          { text: "ยกเลิก", style: "cancel" },
                          {
                            text: "ลบ",
                            style: "destructive",
                            onPress: async () => {
                              await deleteRecipe(id);
                              await loadDisabledRecipes();
                            },
                          },
                        ],
                      );
                    }}
                    onToggleActive={async (id, currentActive) => {
                      await toggleRecipeActive(id, !currentActive);
                      await loadDisabledRecipes();
                    }}
                  />
                ))}
              </View>
            )}
          </ScrollView>

          {/* Floating Add Recipe Button */}
          <Pressable
            style={[styles.fabBtn, { backgroundColor: colors.text }]}
            onPress={() => {
              if (user) {
                setRecipeToEdit(null);
                setAddModalVisible(true);
              } else {
                setAuthModalVisible(true);
              }
            }}
          >
            <Ionicons
              name={user?.role === "admin" ? "globe-outline" : "add"}
              size={20}
              color="#FFF"
            />
            <Text style={styles.fabBtnText}>
              {user?.role === "admin" ? "สร้างสูตรอาหารส่วนกลาง" : "เพิ่มสูตรอาหาร"}
            </Text>
          </Pressable>
        </>
      )}

      {/* Recipe Details Modal */}
      <RecipeDetailsModal
        recipe={selectedRecipe}
        onClose={() => setSelectedRecipe(null)}
        colors={colors}
      />

      {/* Add Custom Recipe Modal */}
      <AddRecipeModal
        visible={addModalVisible}
        onClose={() => {
          setAddModalVisible(false);
          setRecipeToEdit(null);
        }}
        onSave={handleSaveRecipe}
        colors={colors}
        isAdmin={user?.role === "admin"}
        recipeToEdit={recipeToEdit}
      />

      {/* Auth Warning Modal */}
      <AuthWarningModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
        colors={colors}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  subTabContainer: {
    flexDirection: "row",
    height: 48,
    borderBottomWidth: 1.5,
  },
  subTabButton: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  activeSubTab: {
    borderBottomWidth: 3,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: "bold",
  },
  listContainer: {
    padding: 20,
    paddingBottom: 100, // Safe padding for FAB
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  recipesList: {
    gap: 14,
  },
  fabBtn: {
    position: "absolute",
    bottom: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  fabBtnText: {
    color: "#FFF",
    fontSize: 13,
    fontWeight: "bold",
  },
  originFilterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  originChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  originChipActive: {
    borderColor: "transparent",
  },
  originChipText: {
    fontSize: 11,
    fontWeight: "bold",
  },
});
