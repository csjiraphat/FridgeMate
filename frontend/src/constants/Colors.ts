/**
 * Custom organic, warm minimalist color palette for FridgeMate
 * Configured from user-supplied tokens:
 * Bg: #F9F6F0 (Cream Background)
 * T: #2F3E46 (Charcoal Slate / Primary Text)
 * T: #8FADB0 (Muted Sage Green / Secondary / Border)
 * Ac: #C6A880 (Warm Tan-Gold / Active card / Accent)
 * Al: #E07A5F (Terracotta Coral / Expiry Alert)
 */

export const Colors = {
  light: {
    text: '#2F3E46',            // Charcoal Slate
    textMuted: '#8FADB0',       // Muted Sage
    background: '#F9F6F0',      // Cream ivory
    tint: '#C6A880',            // Warm Tan-Gold
    tabIconDefault: '#8FADB0',  // Muted Sage
    tabIconSelected: '#C6A880', // Active Tan-Gold
    cardBackground: '#FFFFFF',  // Clean white for contrast
    border: '#EBE7DF',          // Soft warm border matching cream
    notification: '#E07A5F',    // Terracotta Expiry
    
    // Status indicators styled within the warm earthy theme
    status: {
      fresh: '#8FADB0',        // Sage Green (Good)
      expiringSoon: '#C6A880', // Golden Sand (3 days or less)
      expired: '#E07A5F',      // Terracotta (Expired)
      frozen: '#A1C6C9',       // Cool slate blue
      pantry: '#D4A373',       // Soft wood brown
    }
  },
  // Harmonized Dark mode matching the light theme elements
  dark: {
    text: '#F4EFE6',            // Warm off-white
    textMuted: '#8FADB0',       // Muted Sage
    background: '#2F3E46',      // Dark slate charcoal
    tint: '#C6A880',            // Warm Tan-Gold
    tabIconDefault: '#617C7E',  // Darker slate sage
    tabIconSelected: '#C6A880', // Active Tan-Gold
    cardBackground: '#394B53',  // Slate blue-gray cards
    border: '#455A63',          // Muted slate border
    notification: '#E07A5F',    // Terracotta Expiry
    
    status: {
      fresh: '#8FADB0',
      expiringSoon: '#C6A880',
      expired: '#E07A5F',
      frozen: '#A1C6C9',
      pantry: '#D4A373',
    }
  },
};
export type ColorTheme = typeof Colors.light;
