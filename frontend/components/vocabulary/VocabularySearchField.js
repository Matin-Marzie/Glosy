import React from 'react';
import {
  View,
  StyleSheet,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PRIMARY_COLOR, DARK_COLORS } from '@/constants/App';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';

export default function VocabularySearchField({ search, onSearchChange, onFilterPress, editable, isFilterActive }) {
  const isDark = useColorScheme() === 'dark';

  return (
    <View style={[styles.searchContainer, isDark && { backgroundColor: DARK_COLORS.background, borderBottomColor: DARK_COLORS.border }]}>
      <TextInput
        style={[styles.searchInput, isDark && { backgroundColor: DARK_COLORS.surface, color: DARK_COLORS.text }]}
        placeholder="Search dictionary..."
        placeholderTextColor={isDark ? DARK_COLORS.textMuted : undefined}
        value={search}
        onChangeText={onSearchChange}
        editable={editable}
      />

      {/* Filter Button */}
      <TouchableOpacity
        style={[styles.filterButton, isDark && { backgroundColor: DARK_COLORS.surface, borderBottomColor: DARK_COLORS.border }]}
        onPress={onFilterPress}
        accessibilityRole="button"
        accessibilityLabel={isFilterActive ? 'Sort and filter, active' : 'Sort and filter'}
      >
        {/* Filled in while the list isn't in its default order or is filtered */}
        <Ionicons name={isFilterActive ? 'options' : 'options-outline'} size={26} color={PRIMARY_COLOR} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  searchContainer: {
    display: 'flex',
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    height: 50,
    backgroundColor: '#f2f2f2',
    paddingHorizontal: 10,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
  },
  filterButton: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: '#f0f0f0',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
});
