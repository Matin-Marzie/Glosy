import React, { forwardRef, useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, BackHandler } from 'react-native';
import { BottomSheetBackdrop, BottomSheetBackdropProps, BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColorScheme } from '@/components/useColorScheme';
import TouchableOpacity from '@/components/TouchableOpacity';
import { DARK_COLORS, PRIMARY_COLOR } from '@/constants/App';
import { PROFICIENCY_LEVELS } from '@/constants/Vocabulary';
import { DEFAULT_WORD_SORTS, WORD_SORT_OPTIONS, isDefaultSorts, type SortDirection, type SortField, type WordSorts } from '@/utils/sortWords';

// The user's own words, the dictionary's words they haven't added, or both
type WordSource = 'mine' | 'new' | 'all';

export interface WordFilters {
    source: WordSource;
    /** The ticked levels, the only ones shown */
    levels: readonly string[];
    /** All applied together, see sortWords */
    sorts: WordSorts;
}

export const DEFAULT_WORD_FILTERS: WordFilters = {
    source: 'mine',
    levels: PROFICIENCY_LEVELS,
    sorts: DEFAULT_WORD_SORTS,
};

export const isDefaultFilters = ({ source, levels, sorts }: WordFilters) =>
    source === 'mine' && levels.length === PROFICIENCY_LEVELS.length && isDefaultSorts(sorts);

// How long after the last tap the list is updated
const APPLY_DELAY_MS = 500;

const SOURCE_OPTIONS: { value: WordSource; label: string }[] = [
    { value: 'mine', label: 'My words' },
    { value: 'new', label: 'New words' },
    { value: 'all', label: 'All' },
];

interface FilterBottomSheetModalProps {
    /** What the list has now */
    appliedFilters: WordFilters;
    onApply: (filters: WordFilters) => void;
    onSheetChange?: (index: number) => void;
}

// Source, levels and sort order of the words on the home screen. Changes apply by
// themselves, so there's no button to confirm them.
//
// Updating the list is heavy and blocks the JS thread, so the choices are kept
// here, where a tap only redraws the sheet, and the list gets them once the
// user pauses. The taps made meanwhile are still handled in order: each one
// changes the latest choices (setFilters with a function), not the drawn ones.
const FilterBottomSheetModal = forwardRef<BottomSheetModal, FilterBottomSheetModalProps>(
    ({ appliedFilters, onApply, onSheetChange }, ref) => {
        const isDark = useColorScheme() === 'dark';
        const [isOpen, setIsOpen] = useState(false);
        const [filters, setFilters] = useState(appliedFilters);
        const { source, levels, sorts } = filters;
        const isChanged = !isDefaultFilters(filters);

        useEffect(() => {
            if (filters === appliedFilters) return;
            const timer = setTimeout(() => onApply(filters), APPLY_DELAY_MS);
            return () => clearTimeout(timer);
        }, [filters, appliedFilters, onApply]);

        const uncheckedColor = isDark ? DARK_COLORS.textMuted : '#9ca3af';

        const renderBackdrop = useCallback(
            (props: BottomSheetBackdropProps) => (
                <BottomSheetBackdrop
                    {...props}
                    disappearsOnIndex={-1}
                    appearsOnIndex={0}
                    pressBehavior="close"
                    opacity={0.5}
                />
            ),
            [],
        );

        const handleSheetChanges = useCallback((index: number) => {
            setIsOpen(index >= 0);
            onSheetChange?.(index);
        }, [onSheetChange]);

        // Close on the Android hardware/gesture back button instead of
        // navigating away while the sheet is open.
        useEffect(() => {
            if (!isOpen) return;
            const sub = BackHandler.addEventListener('hardwareBackPress', () => {
                if (ref && 'current' in ref) {
                    ref.current?.dismiss();
                }
                return true;
            });
            return () => sub.remove();
        }, [isOpen, ref]);

        // Tapping the selected direction again turns that sort off, except for
        // the time, which always applies
        const toggleSort = (field: SortField, direction: SortDirection) => {
            setFilters((prev) => {
                const isOff = field !== 'time' && prev.sorts[field] === direction;
                return { ...prev, sorts: { ...prev.sorts, [field]: isOff ? undefined : direction } };
            });
        };

        const toggleLevel = (level: string) => {
            setFilters((prev) => ({
                ...prev,
                levels: PROFICIENCY_LEVELS.filter((l) => prev.levels.includes(l) !== (l === level)),
            }));
        };

        return (
            // No snapPoints: the sheet is as tall as its content
            <BottomSheetModal
                ref={ref}
                enablePanDownToClose
                onChange={handleSheetChanges}
                backdropComponent={renderBackdrop}
                backgroundStyle={isDark ? { backgroundColor: DARK_COLORS.surface } : undefined}
                handleIndicatorStyle={isDark ? { backgroundColor: DARK_COLORS.border } : undefined}
            >
                <BottomSheetView style={styles.contentContainer}>
                    <SafeAreaView edges={['bottom']}>
                        <View style={styles.header}>
                            <Text style={[styles.sectionTitle, isDark && { color: DARK_COLORS.text }]}>Show</Text>
                            {isChanged && (
                                <TouchableOpacity onPress={() => setFilters(DEFAULT_WORD_FILTERS)} hitSlop={12} accessibilityRole="button">
                                    <Text style={styles.resetText}>Reset</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        <View style={styles.sortRow}>
                            {SOURCE_OPTIONS.map((option) => {
                                const isSelected = source === option.value;
                                return (
                                    <TouchableOpacity
                                        key={option.value}
                                        style={[styles.direction, styles.source, isDark && { borderColor: DARK_COLORS.border }, isSelected && styles.directionSelected]}
                                        onPress={() => setFilters((prev) => ({ ...prev, source: option.value }))}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isSelected }}
                                    >
                                        <Text style={[styles.directionText, isDark && { color: DARK_COLORS.text }, isSelected && styles.directionTextSelected]}>
                                            {option.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={[styles.divider, isDark && { backgroundColor: DARK_COLORS.border }]} />

                        <Text style={[styles.sectionTitle, isDark && { color: DARK_COLORS.text }]}>Levels</Text>
                        <View style={styles.levels}>
                            {PROFICIENCY_LEVELS.map((level) => {
                                const isChecked = levels.includes(level);
                                return (
                                    <TouchableOpacity
                                        key={level}
                                        style={styles.level}
                                        onPress={() => toggleLevel(level)}
                                        accessibilityRole="checkbox"
                                        accessibilityState={{ checked: isChecked }}
                                        accessibilityLabel={`Level ${level}`}
                                    >
                                        <Text style={[styles.optionText, isDark && { color: DARK_COLORS.text }]}>{level}</Text>
                                        <Ionicons
                                            name={isChecked ? 'checkbox' : 'square-outline'}
                                            size={26}
                                            color={isChecked ? PRIMARY_COLOR : uncheckedColor}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={[styles.divider, isDark && { backgroundColor: DARK_COLORS.border }]} />

                        <Text style={[styles.sectionTitle, isDark && { color: DARK_COLORS.text }]}>Sort by</Text>
                        {WORD_SORT_OPTIONS.map(({ field, label, directions }) => (
                            <View key={field} style={styles.sortRow}>
                                <Text style={[styles.optionText, styles.sortLabel, isDark && { color: DARK_COLORS.text }]}>{label}</Text>
                                {directions.map((direction) => {
                                    const isSelected = sorts[field] === direction.value;
                                    return (
                                        <TouchableOpacity
                                            key={direction.value}
                                            style={[styles.direction, isDark && { borderColor: DARK_COLORS.border }, isSelected && styles.directionSelected]}
                                            onPress={() => toggleSort(field, direction.value)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: isSelected }}
                                            accessibilityLabel={`${label}, ${direction.label}`}
                                        >
                                            <Text style={[styles.directionText, isDark && { color: DARK_COLORS.text }, isSelected && styles.directionTextSelected]}>
                                                {direction.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        ))}
                    </SafeAreaView>
                </BottomSheetView>
            </BottomSheetModal>
        );
    }
);

FilterBottomSheetModal.displayName = 'FilterBottomSheetModal';

export default FilterBottomSheetModal;

const styles = StyleSheet.create({
    contentContainer: {
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 16,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 4,
        color: '#333',
    },
    resetText: {
        fontSize: 15,
        fontWeight: '600',
        color: PRIMARY_COLOR,
    },
    optionText: {
        fontSize: 16,
        color: '#333',
    },
    sortRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 48,
    },
    sortLabel: {
        flex: 1,
    },
    // Same width for all, so the buttons line up in two columns
    direction: {
        width: 88,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#d1d5db',
    },
    // The three share the whole row
    source: {
        flex: 1,
    },
    directionSelected: {
        backgroundColor: PRIMARY_COLOR,
        borderColor: PRIMARY_COLOR,
    },
    directionText: {
        fontSize: 14,
        color: '#333',
    },
    directionTextSelected: {
        color: '#fff',
        fontWeight: '600',
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: '#e0e0e0',
        marginVertical: 12,
    },
    levels: {
        flexDirection: 'row',
    },
    // One column per level: its name, and the box below it
    level: {
        flex: 1,
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
    },
});
