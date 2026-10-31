import { Colors } from "@/constants/Colors";
import { Recipe } from "@/services/api";
import { useFridge } from "@/store/FridgeStore";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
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
import { RecipeCard } from "@/components/fridge/RecipeCard";
import { RecipeDetailsModal } from "@/components/fridge/RecipeDetailsModal";

export default function RecipesScreen() {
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

  // Navigation state inside recipes screen
  const [activeSubTab, setActiveSubTab] = useState<"recommend" | "favorite">(
    "recommend",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [originFilter, setOriginFilter] = useState<
    "all" | "personal" | "system"
  >("all");

  // Modal display states
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [recipeToEdit, setRecipeToEdit] = useState<Recipe | null>(null);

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
    let filtered = recipes;

    // Filter by recipe origin
    if (originFilter === "personal") {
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
  }, [recipes, activeSubTab, searchQuery, originFilter]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Sub tabs selector */}
      {user?.role !== "admin" && (
        <View
          style={[styles.subTabContainer, { borderBottomColor: colors.border }]}
        >
          <Pressable
            style={[
              styles.subTabButton,
              activeSubTab === "recommend" && [
                styles.activeSubTab,
                { borderBottomColor: colors.tint },
              ],
            ]}
            onPress={() => setActiveSubTab("recommend")}
          >
            <Text
              style={[
                styles.subTabText,
                {
                  color:
                    activeSubTab === "recommend"
                      ? colors.text
                      : colors.textMuted,
                },
              ]}
            >
              เมนูแนะนำตามตู้เย็น
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.subTabButton,
              activeSubTab === "favorite" && [
                styles.activeSubTab,
                { borderBottomColor: colors.tint },
              ],
            ]}
            onPress={() => setActiveSubTab("favorite")}
          >
            <Text
              style={[
                styles.subTabText,
                {
                  color:
                    activeSubTab === "favorite"
                      ? colors.text
                      : colors.textMuted,
                },
              ]}
            >
              เมนูโปรดของคุณ ⭐
            </Text>
          </Pressable>
        </View>
      )}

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
                ? "สูตรของฉัน"
                : "สูตรจากระบบ";
          const isActive = originFilter === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => setOriginFilter(opt)}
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
        {isLoading ? (
          <ActivityIndicator
            size="large"
            color={colors.tint}
            style={{ marginTop: 40 }}
          />
        ) : displayRecipes.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={{ fontSize: 48, marginBottom: 12 }}>🍳</Text>
            <Text style={[styles.emptyText, { color: colors.text }]}>
              {activeSubTab === "favorite"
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
              {activeSubTab === "favorite"
                ? "กดรูปหัวใจบนการ์ดเมนูเพื่อบันทึกรายการโปรดของคุณ"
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
                        onPress: () => deleteRecipe(id),
                      },
                    ],
                  );
                }}
                onToggleActive={async (id, currentActive) => {
                  await toggleRecipeActive(id, !currentActive);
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
          {user?.role === "admin" ? "สร้างสูตรอาหารส่วนกลาง" : "แชร์สูตรอาหาร"}
        </Text>
      </Pressable>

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
